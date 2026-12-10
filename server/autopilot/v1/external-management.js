import { autopilotDb as db } from '../write-tripwire.js'

// An account whose addons are managed outside AIOManager (the client's "external addon
// management") is flagged on each of its rules. For those accounts every Autopilot
// connection write rebuilds its list from the platform's live collection inside the write
// slot, so a rule's stored snapshot can never put back an addon that was removed or
// replaced on the platform since the snapshot was taken.
export async function isExternallyManagedAccount(accountId, syncUser, query = db) {
    if (!accountId) return false
    try {
        const ownerSql = syncUser ? ' AND owner_sync_user = $2' : ''
        const params = syncUser ? [accountId, syncUser] : [accountId]
        const row = await query.get(`SELECT 1 AS managed FROM autopilot_rules WHERE account_id = $1 AND external_addon_management = 1${ownerSql} LIMIT 1`, params)
        return !!row
    } catch {
        return false
    }
}

// Key of the per-account flag the engine records from each rule row it processes.
export const externalFlagKey = (accountId, syncUser) => `${accountId}\0${syncUser ?? ''}`

// Wraps the (tripwire-guarded) reconciler: enforceAccount calls for an externally managed
// account carry liveBase. Every other method passes through untouched. `knownFlags` holds
// the flag read from the rule rows the cycle already loaded, so a write needs no extra
// query; an account the engine has not seen yet falls back to `lookup`.
export function withExternalManagement(reconciler, lookup = isExternallyManagedAccount, knownFlags = null) {
    if (!reconciler) return reconciler
    return new Proxy(reconciler, {
        get(obj, prop) {
            const value = Reflect.get(obj, prop)
            if (prop !== 'enforceAccount' || typeof value !== 'function') return value
            return async (accountId, connections, canonical, opts = {}) => {
                const owner = (connections || []).find(c => c?.syncUser)?.syncUser ?? null
                const known = knownFlags?.get(externalFlagKey(accountId, owner))
                const liveBase = opts?.liveBase === true || (known !== undefined ? known : await lookup(accountId, owner))
                return value(accountId, connections, canonical, liveBase ? { ...(opts || {}), liveBase: true } : opts)
            }
        },
    })
}
