import { type Account } from '@/types/account'
import { determineSourceOfTruth, fetchSoTAddons } from './externalAddonSync'
import { normalizeAddonUrl } from '@/lib/utils'
import { patchOntoSource } from '@/lib/external-addon-merge'
import { getExternalBaseline, setExternalBaseline } from '@/lib/external-baseline'
import type { AddonDescriptor } from '@/types/addon'
import { triggerSync } from '@/lib/sync-trigger'
import { fingerprintAddonList } from '@/lib/addon-fingerprint'

/**
 * The list to push for an AIOManager edit (`previous` -> `intended`) on an externally
 * managed account: the edit applied onto a fresh read of the source of truth, so a change
 * made on the source since AIOManager last saw it (an auto-updater swapping an addon
 * version, a toggle in the platform's own app) is never reverted by the push.
 * Returns null when the source cannot be read; the caller decides the fallback.
 */
export async function planExternalPush(account: Account, previous: AddonDescriptor[], intended: AddonDescriptor[]): Promise<AddonDescriptor[] | null> {
    const sot = determineSourceOfTruth(account)
    if (!sot) return null
    let sotAddons: AddonDescriptor[]
    try {
        sotAddons = await fetchSoTAddons(account, sot, true)
    } catch (e) {
        console.warn('[ExternalAddonSync] Source read before push failed', e)
        return null
    }
    // An empty read is indistinguishable from a failed one; never patch onto nothing.
    if (sotAddons.length === 0) return null
    const protectedUrls = new Set((account.protectedAddons || []).map(normalizeAddonUrl))
    return patchOntoSource(previous, intended, sotAddons, protectedUrls)
}

/** Adopt a planned list into the hub when it differs from what the edit stored there. */
async function adoptPlanned(accountId: string, stored: AddonDescriptor[], planned: AddonDescriptor[]): Promise<void> {
    if (fingerprintAddonList(stored) === fingerprintAddonList(planned)) return
    const { useAccountStore, persistAccounts } = await import('@/store/accountStore')
    const state = useAccountStore.getState()
    const current = state.accounts.find(a => a.id === accountId)
    // Only replace the list the edit stored; a newer edit that landed meanwhile wins.
    if (!current || fingerprintAddonList(current.addons) !== fingerprintAddonList(stored)) return
    const updated: Account = {
        ...current,
        addons: planned,
        profiles: current.activeProfileId && current.profiles
            ? current.profiles.map(p => p.id === current.activeProfileId ? { ...p, addons: structuredClone(planned) } : p)
            : current.profiles,
    }
    const accounts = state.accounts.map(a => (a.id === accountId ? updated : a))
    useAccountStore.setState({ accounts })
    persistAccounts(accounts)
}

/**
 * Push for an externally managed account whose caller has no explicit edit to apply (a
 * deploy, a canonical fold, a re-enabled connection): the change from the last list
 * confirmed against the source to `intended` is applied onto a fresh source read.
 * Returns `intended` unchanged when no baseline exists yet or the source cannot be read.
 */
export async function planExternalPushFromBaseline(account: Account, intended: AddonDescriptor[]): Promise<AddonDescriptor[]> {
    const baseline = getExternalBaseline(account.id)
    if (!baseline) return intended
    const planned = await planExternalPush(account, baseline, intended)
    if (!planned) return intended
    await adoptPlanned(account.id, intended, planned)
    return planned
}

export async function backgroundSyncExternal(
    accountId: string,
    account: Account,
    updatedAddons: AddonDescriptor[],
    options?: { allowCollectionShrink?: boolean },
    _trigger = 'unknown',
    _isAutopilot = false
) {
    // Fetch-patch-push for every edit: the edit (account.addons -> updatedAddons) is applied
    // onto the live source list instead of pushing the hub's possibly stale copy.
    const planned = await planExternalPush(account, account.addons, updatedAddons)
    if (planned) {
        await adoptPlanned(accountId, updatedAddons, planned)
        updatedAddons = planned
    } else {
        console.warn('[ExternalFailoverPush] Source read failed, pushing the local edit as is')
    }

    // Push updatedAddons to ALL connections (including SoT)
    const promises: Promise<void>[] = []

    const { pushToConnections } = await import('./accountAddonOps')
    promises.push(
        pushToConnections(accountId, { addons: updatedAddons, allowCollectionShrink: options?.allowCollectionShrink, externalPlanned: true })
            .catch(err => console.error('[ExternalFailoverPush] Failed to push to connections:', err))
    )

    // Stremio: every enabled login bound to the account, each with its own sealed key
    // (pushToConnections above deliberately excludes native Stremio logins).
    promises.push(
        (async () => {
            const { pushAddonsToStremioConnections } = await import('@/lib/account-compat')
            const result = await pushAddonsToStremioConnections(account, updatedAddons, {
                previousCollection: account.addons,
                allowCollectionShrink: options?.allowCollectionShrink,
            })
            for (const failure of result.failed) {
                console.error(`[ExternalFailoverPush] Push to Stremio login ${failure.connectionId} failed:`, failure.error)
            }
        })().catch(err => console.error('[ExternalFailoverPush] Failed to push to Stremio:', err))
    )

    await Promise.all(promises)
    if (planned) setExternalBaseline(accountId, updatedAddons)

    triggerSync()
}
