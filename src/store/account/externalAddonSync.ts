import { type Account } from '@/types/account'
import { type Connection } from '@/types/connection'
import { getStremioAuthKey, getStremioConnection, getCachedAuthKey, getEncryptionKey, getAccountById, persistAccounts, sanitizeAddonManifest, isAuthError } from '@/store/accountStore'
import { getAddons } from '@/api/addons'
import { fetchConnectionToken, hashRejectedToken, isNuvioJwtAuthError } from '@/api/connection'
import { nuvioDriverFor } from '@/lib/drivers/factory'
import type { AddonDescriptor } from '@/types/addon'
import { normalizeAddonUrl } from '@/lib/utils'
import { addTombstones, reconcileTombstones, restoreAddonDeletions } from '@/lib/addon-tombstones'
import { determineSourceOfTruth, mergeWithReAnchoring, type SoT } from '@/lib/external-addon-merge'
import { setExternalBaseline } from '@/lib/external-baseline'
import { setPendingPush, setPendingResurrectedCount } from '@/lib/sync/pending-push'
import { syncManager } from '@/lib/sync/syncManager'
import { fetchAddonManifest } from '@/api/addons'
import { getEffectiveManifest } from '@/lib/addon-utils'
import type { AccountStore } from '@/store/accountStore'
import { useAuthStore } from '@/store/authStore'

type StoreRef = { getState: () => AccountStore; setState: (partial: Partial<AccountStore> | ((state: AccountStore) => Partial<AccountStore>)) => void }

async function getStore(): Promise<StoreRef> {
    const { useAccountStore } = await import('@/store/accountStore')
    return useAccountStore
}

export { determineSourceOfTruth, type SoT }

/** A native Stremio login (own sealed authKey) - not a hydra-outbound push target. */
function isNativeStremioLogin(c: Connection): boolean {
    return c.platform === 'stremio' && (c.connectionType == null || c.connectionType === 'native')
}

/** The Stremio login the SoT is read from, if the SoT is Stremio at all. */
function sotStremioLoginId(account: Account, sot: SoT): string | undefined {
    if (sot.type === 'connection' && isNativeStremioLogin(sot.conn)) return sot.conn.id
    if (sot.type === 'stremio-native' || sot.conn.platform === 'stremio') return getStremioConnection(account)?.id
    return undefined
}

export async function fetchSoTAddons(account: Account, sot: SoT, forceRefresh: boolean): Promise<AddonDescriptor[]> {
    if (sot.type === 'stremio-native' || (sot.type === 'connection' && sot.conn.platform === 'stremio')) {
        // A specific Stremio login as SoT must be read with ITS OWN sealed key; falling
        // back to the canonical key would silently read a different Stremio account.
        const authKey = sot.type === 'connection' && isNativeStremioLogin(sot.conn)
            ? sot.conn.credentials?.authKey
            : getStremioAuthKey(account)
        if (!authKey) throw new Error('No Stremio auth key')
        const decryptedKey = await getCachedAuthKey(authKey, getEncryptionKey())
        return getAddons(decryptedKey, account.id, forceRefresh)
    } else {
        const conn = sot.conn
        if (conn.platform === 'nuvio') {
            const { getCachedNuvioToken, setCachedNuvioToken, invalidateNuvioToken } = await import('@/lib/nuvio-token-cache')
            // The connection's own Nuvio instance: a token vended for the default one cannot read it.
            const baseUrl = conn.credentials?.baseUrl
            // Cached tokens are scoped to the account and the Nuvio instance they were vended for.
            const scope = { accountId: account.id, baseUrl }
            let token = getCachedNuvioToken(conn.id, scope)
            if (!token) {
                token = await fetchConnectionToken(account.id, conn.id, 'nuvio', baseUrl)
                setCachedNuvioToken(conn.id, token, scope)
            }
            const profileId = conn.credentials?.profileIndex || conn.credentials?.profileId
            const driver = nuvioDriverFor(conn)
            let rawAddons: Record<string, unknown>[]
            try {
                rawAddons = await driver.readAddons(token.accessToken, profileId) as Record<string, unknown>[]
            } catch (readError) {
                // A cached bearer can be revoked before it expires: invalidate it and retry the
                // read once (a JWT-type 401 asks the server to revalidate that exact token).
                if (!isAuthError(readError)) throw readError
                const forcedHash = isNuvioJwtAuthError(readError) ? await hashRejectedToken(token.accessToken) : undefined
                invalidateNuvioToken(conn.id)
                const { invalidateNuvioProfileCache } = await import('@/lib/nuvio-profile-cache')
                invalidateNuvioProfileCache()
                token = await fetchConnectionToken(account.id, conn.id, 'nuvio', baseUrl, forcedHash ? { rejectedTokenHash: forcedHash } : undefined)
                setCachedNuvioToken(conn.id, token, scope)
                rawAddons = await driver.readAddons(token.accessToken, profileId) as Record<string, unknown>[]
            }
            return rawAddons.map(r => ({
                transportUrl: String(r.url || ''),
                manifest: sanitizeAddonManifest({ name: String(r.name || '') } as any, String(r.url || '')),
                flags: { enabled: r.enabled !== false }
            })) as AddonDescriptor[]
        }
        throw new Error(`Unsupported SoT platform: ${(conn as Connection).platform}`)
    }
}

const phantomDebounceCache = new Map<string, { missingUrls: string[], timestamp: number }>()

// An empty source read is treated as a transient failure and retried: quickly for two
// minutes, then every minute, for at most half an hour. One retry is pending per account
// at a time, and each runs as a normal scheduled sync so it holds the account's sync lock.
const EMPTY_RETRY_FAST_MS = 120_000
const EMPTY_RETRY_MAX_MS = 30 * 60_000
const emptyReadRetries = new Map<string, { timer?: ReturnType<typeof setTimeout>; startedAt: number }>()

function scheduleEmptyReadRetry(id: string): void {
    const prev = emptyReadRetries.get(id)
    if (prev?.timer) return
    const startedAt = prev?.startedAt ?? Date.now()
    const elapsed = Date.now() - startedAt
    if (elapsed > EMPTY_RETRY_MAX_MS) {
        emptyReadRetries.delete(id)
        console.warn('[ExternalAddonSync] Source still empty after 30 minutes; retrying on the next regular sync.')
        return
    }
    const delay = elapsed < EMPTY_RETRY_FAST_MS ? 10_000 : 60_000
    console.warn(`[ExternalAddonSync] Source returned an empty list. Safeguard triggered, aborting sync. Next try in ${delay / 1000}s.`)
    const timer = setTimeout(() => {
        emptyReadRetries.set(id, { startedAt })
        import('./accountSync').then(m => m.scheduleSyncAccount(id)).catch(e => console.error(e))
    }, delay)
    emptyReadRetries.set(id, { timer, startedAt })
}

function clearEmptyReadRetry(id: string): void {
    const entry = emptyReadRetries.get(id)
    if (entry?.timer) clearTimeout(entry.timer)
    emptyReadRetries.delete(id)
}

// A successful source read marks the source connection active in the connection status
// store, which the Connections screens read (the account record alone is not enough).
async function recordSourceRead(accountId: string, sot: SoT): Promise<void> {
    if (sot.type !== 'connection' || sot.conn.enabled === false) return
    const { useConnectionStore } = await import('@/store/connectionStore')
    const { planConnectionStatusBatch } = await import('@/lib/connection-status-batch')
    const plan = planConnectionStatusBatch(
        useConnectionStore.getState().connectionStates[accountId],
        [{ connectionId: sot.conn.id, status: 'active', error: null, remote: true }],
        Date.now(),
    )
    if (!plan.changed) return
    useConnectionStore.setState(s => ({
        connectionStates: {
            ...s.connectionStates,
            [accountId]: { ...(s.connectionStates[accountId] || {}), ...plan.entries },
        },
    }))
}

export async function syncExternalAddonManagement(id: string, forceRefresh: boolean): Promise<{ changed: boolean, authKeyRefreshed: boolean }> {
    const store = await getStore()
    const account = getAccountById(store.getState().accounts, id)
    if (!account) throw new Error('Account not found')

    const sot = determineSourceOfTruth(account)
    if (!sot) {
        return { changed: false, authKeyRefreshed: false }
    }

    const sotAddons = await fetchSoTAddons(account, sot, forceRefresh)
    
    if (sotAddons.length === 0) {
        scheduleEmptyReadRetry(id)
        return { changed: false, authKeyRefreshed: false }
    }

    const localUrls = new Set(account.addons.map(a => normalizeAddonUrl(a.transportUrl)))
    const sotUrls = new Set(sotAddons.map(a => normalizeAddonUrl(a.transportUrl)))

    const missingUrls = [...localUrls].filter(url => !sotUrls.has(url))
    
    if (missingUrls.length > 0) {
        const cache = phantomDebounceCache.get(id)
        const now = Date.now()
        if (!cache || (now - cache.timestamp > 5000)) {
            phantomDebounceCache.set(id, { missingUrls, timestamp: now })
            await new Promise(r => setTimeout(r, 5000))
            const reFetched = await fetchSoTAddons(account, sot, forceRefresh)
            if (reFetched.length === 0) {
                scheduleEmptyReadRetry(id)
                return { changed: false, authKeyRefreshed: false }
            }
            
            sotAddons.splice(0, sotAddons.length, ...reFetched)
        }
    }
    
    phantomDebounceCache.delete(id)
    clearEmptyReadRetry(id)
    await recordSourceRead(id, sot).catch(e => console.warn('[ExternalAddonSync] Could not record the source connection status', e))

    // A removal AIOManager is still pushing must not be read back in from the source.
    const liveSoT = sotAddons.filter(a => !syncManager.isPendingRemoval(id, a.transportUrl))
    sotAddons.splice(0, sotAddons.length, ...liveSoT)
    
    // Fetch manifests for new addons
    for (let i = 0; i < sotAddons.length; i++) {
        if (!localUrls.has(normalizeAddonUrl(sotAddons[i].transportUrl))) {
            try {
                const { manifest } = await fetchAddonManifest(sotAddons[i].transportUrl, id)
                sotAddons[i].manifest = sanitizeAddonManifest(manifest, sotAddons[i].transportUrl)
                sotAddons[i] = { ...sotAddons[i], manifest: getEffectiveManifest(sotAddons[i]) }
            } catch (e) {
                console.warn('[ExternalAddonSync] Failed to fetch manifest for new addon', e)
            }
        }
    }
    
    const protectedUrls = new Set((account.protectedAddons || []).map(normalizeAddonUrl))
    const finalAddons = mergeWithReAnchoring(account.addons, sotAddons, protectedUrls)
    
    const { fingerprintAddonList } = await import('@/lib/addon-fingerprint')
    const finalFingerprint = fingerprintAddonList(finalAddons)
    const addonsChanged = fingerprintAddonList(account.addons) !== finalFingerprint
    
    const sotFingerprint = fingerprintAddonList(sotAddons)
    const sotUrlsSet = new Set(sotAddons.map(a => normalizeAddonUrl(a.transportUrl)))
    const protectedAddonRestored = finalAddons.some(a => 
        !sotUrlsSet.has(normalizeAddonUrl(a.transportUrl)) && 
        (protectedUrls.has(normalizeAddonUrl(a.transportUrl)) || a.flags?.protected)
    )
    
    // Upstream marks pending pushes and stamps per-connection health on its own sync path;
    // an externally managed account writes on every sync, so nothing is left pending.
    setPendingPush(id, [])
    setPendingResurrectedCount(id, 0)
    const syncNow = Date.now()
    const stampConnections = (acc: Account): Account['connections'] => acc.connections?.map(c =>
        c.enabled && sot.type === 'connection' && c.id === sot.conn.id ? { ...c, lastSync: syncNow, status: 'active' as const, lastError: undefined } : c)

    if (!addonsChanged && !protectedAddonRestored) {
        setExternalBaseline(id, account.addons)
        const stamped = { ...account, connections: stampConnections(account), status: 'active' as const, lastSync: new Date() }
        const accounts = store.getState().accounts.map((acc) => (acc.id === id ? stamped : acc))
        store.setState({ accounts })
        persistAccounts(accounts)
        return { changed: false, authKeyRefreshed: false }
    }

    // An addon the source removed (an auto-updater replacing a version, a removal in the
    // platform's own app) is tombstoned like an AIOManager removal, so another device's
    // copy or the cloud blob cannot bring it back. An addon the source (re)installs lifts
    // its tombstone as an explicit install would, so the reinstall survives cloud merges.
    const finalKeys = new Set(finalAddons.map(a => normalizeAddonUrl(a.transportUrl)))
    const removedBySource = account.addons
        .filter(a => !finalKeys.has(normalizeAddonUrl(a.transportUrl)))
        .map(a => a.transportUrl)
    const restored = restoreAddonDeletions(account.deletedAddons, account.restoredAddons, finalAddons)
    const deletedAddons = reconcileTombstones(
        removedBySource.length > 0 ? addTombstones(restored.deletedAddons, removedBySource, Date.now(), restored.restoredAddons) : restored.deletedAddons,
        finalAddons,
    )

    const updatedAccount: Account = {
        ...account,
        addons: finalAddons,
        deletedAddons,
        restoredAddons: restored.restoredAddons,
        profiles: account.activeProfileId && account.profiles
            ? account.profiles.map(p => p.id === account.activeProfileId ? { ...p, addons: structuredClone(finalAddons) } : p)
            : account.profiles,
        connections: stampConnections(account),
        status: 'active',
        lastSync: new Date()
    }
    
    const accounts = store.getState().accounts.map((acc) => (acc.id === id ? updatedAccount : acc))
    store.setState({ accounts })
    persistAccounts(accounts)
    
    const { useAddonStore } = await import('@/store/addonStore')
    await useAddonStore.getState().syncAccountState(id, getStremioAuthKey(updatedAccount), finalAddons).catch(e => { console.error(e) })

    if (removedBySource.length > 0) {
        const { queueAddonActionDeletes, addonDeleteAcks } = await import('./addonActions')
        const { captureSyncOwnership } = await import('@/store/sync-store-helpers')
        queueAddonActionDeletes(id, addonDeleteAcks(deletedAddons, removedBySource), captureSyncOwnership())
    }
    
    if (!useAuthStore.getState().encryptionKey) return { changed: true, authKeyRefreshed: false }
    
    const needsSoTPush = finalFingerprint !== sotFingerprint || protectedAddonRestored

    // Native Stremio logins are written client-side below (each with its own sealed
    // key), so they are kept out of the server reconciliation to avoid double writes.
    const pushConnections = (updatedAccount.connections || []).filter(c => {
        if (isNativeStremioLogin(c)) return false
        if (!needsSoTPush && sot.type === 'connection' && c.id === sot.conn.id) return false
        return c.enabled
    })
    
    // The shared server push reports per-connection failures (toast) and updates the
    // connection status store, like every other sync path.
    let serverOk = true
    if (pushConnections.length > 0) {
        const { serverReconcile } = await import('./accountAddonOps')
        serverOk = await serverReconcile(id, updatedAccount, pushConnections, { addons: finalAddons })
        if (!serverOk) console.warn('[ExternalAddonSync] Push to other connections failed')
    }
    
    // Fan out to EVERY enabled Stremio login bound to the account. The login the SoT
    // was read from is skipped when it already matches the final list.
    const sotLoginId = sotStremioLoginId(updatedAccount, sot)
    let stremioSoTOk = true
    try {
        const { pushAddonsToStremioConnections } = await import('@/lib/account-compat')
        const result = await pushAddonsToStremioConnections(updatedAccount, finalAddons, {
            previousCollection: account.addons,
            skipConnectionIds: !needsSoTPush && sotLoginId ? [sotLoginId] : [],
        })
        for (const failure of result.failed) {
            console.warn(`[ExternalAddonSync] Push to Stremio login ${failure.connectionId} failed`, failure.error)
        }
        stremioSoTOk = !result.failed.some(f => !sotLoginId || f.connectionId === sotLoginId)
    } catch (e) {
        stremioSoTOk = false
        console.warn('[ExternalAddonSync] Push to Stremio failed', e)
    }

    // The baseline is the list confirmed on the source of truth. It advances when the source
    // already matched the merged list or the write to it landed; a failed write keeps the old
    // baseline so the next push still carries the change. Failures on other targets do not
    // hold it back: the source itself is confirmed, and the next push retries them.
    const sotViaServer = sot.type === 'connection' && !isNativeStremioLogin(sot.conn)
    if (!needsSoTPush || (sotViaServer ? serverOk : stremioSoTOk)) {
        setExternalBaseline(id, finalAddons)
    } else {
        console.warn('[ExternalAddonSync] The source of truth was not updated; keeping the previous baseline.')
    }
    // Autopilot writes from each rule's saved copy of the list: resend it, so the next
    // swap does not put back the order (or rows) from before this sync.
    void store.getState().syncAutopilotRules(id)
    return { changed: true, authKeyRefreshed: false }
}
