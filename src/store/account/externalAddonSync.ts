import { type Account } from '@/types/account'
import { type Connection } from '@/types/connection'
import { getStremioAuthKey, getStremioConnection, getCachedAuthKey, getEncryptionKey, getAccountById, persistAccounts, sanitizeAddonManifest } from '@/store/accountStore'
import { getAddons } from '@/api/addons'
import { fetchConnectionToken } from '@/api/connection'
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
            const { getCachedNuvioToken, setCachedNuvioToken } = await import('@/lib/nuvio-token-cache')
            let token = getCachedNuvioToken(conn.id)
            if (!token) {
                token = await fetchConnectionToken(account.id, conn.id, 'nuvio')
                setCachedNuvioToken(conn.id, token)
            }
            const profileId = conn.credentials?.profileIndex || conn.credentials?.profileId
            const rawAddons = await nuvioDriverFor(conn).readAddons(token.accessToken, profileId) as Record<string, unknown>[]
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

export async function syncExternalAddonManagement(id: string, forceRefresh: boolean, pollStartTime: number = Date.now()): Promise<{ changed: boolean, authKeyRefreshed: boolean }> {
    const store = await getStore()
    const account = getAccountById(store.getState().accounts, id)
    if (!account) throw new Error('Account not found')

    const sot = determineSourceOfTruth(account)
    if (!sot) {
        return { changed: false, authKeyRefreshed: false }
    }

    const sotAddons = await fetchSoTAddons(account, sot, forceRefresh)
    
    const nowMs = Date.now()
    const elapsed = nowMs - pollStartTime
    const nextPollDelay = elapsed < 120_000 ? 10_000 : 60_000

    if (sotAddons.length === 0) {
        console.warn(`[ExternalAddonSync] SoT returned empty list. Safeguard triggered, aborting sync. Next poll in ${nextPollDelay/1000}s.`)
        setTimeout(() => {
            syncExternalAddonManagement(id, forceRefresh, pollStartTime).catch(e => console.error(e))
        }, nextPollDelay)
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
                console.warn(`[ExternalAddonSync] SoT returned empty list during re-fetch. Safeguard triggered. Next poll in ${nextPollDelay/1000}s.`)
                setTimeout(() => {
                    syncExternalAddonManagement(id, forceRefresh, pollStartTime).catch(e => console.error(e))
                }, nextPollDelay)
                return { changed: false, authKeyRefreshed: false }
            }
            
            sotAddons.splice(0, sotAddons.length, ...reFetched)
        }
    }
    
    phantomDebounceCache.delete(id)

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
    
    const { triggerReconciliation } = await import('@/api/connection')
    if (pushConnections.length > 0) {
        try {
            await triggerReconciliation(id, updatedAccount.primaryConnectionId, pushConnections, finalAddons)
        } catch (e) {
            console.warn('[ExternalAddonSync] Push to other connections failed', e)
        }
    }
    
    // Fan out to EVERY enabled Stremio login bound to the account. The login the SoT
    // was read from is skipped when it already matches the final list.
    const sotLoginId = sotStremioLoginId(updatedAccount, sot)
    try {
        const { pushAddonsToStremioConnections } = await import('@/lib/account-compat')
        const result = await pushAddonsToStremioConnections(updatedAccount, finalAddons, {
            previousCollection: account.addons,
            skipConnectionIds: !needsSoTPush && sotLoginId ? [sotLoginId] : [],
        })
        for (const failure of result.failed) {
            console.warn(`[ExternalAddonSync] Push to Stremio login ${failure.connectionId} failed`, failure.error)
        }
    } catch (e) {
        console.warn('[ExternalAddonSync] Push to Stremio failed', e)
    }
    
    setExternalBaseline(id, finalAddons)
    return { changed: true, authKeyRefreshed: false }
}
