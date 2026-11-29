import type { Account } from '@/types/account'
import type { AddonDescriptor } from '@/types/addon'
import type { Connection } from '@/types/connection'
import { normalizeAddonUrl } from './addon-url.ts'
import { getStremioAuthKey, getStremioConnection } from './account-compat.ts'

// External addon management: the account's addons are managed outside AIOManager (in the
// source-of-truth platform's own app, or by an auto-updater). The platform list is the
// truth; AIOManager mirrors it and only ever pushes its own explicit changes onto it.

export type SoT = { type: 'stremio-native' } | { type: 'connection'; conn: Connection }

// Only these platforms can be read as a source of truth (see fetchSoTAddons).
const readableSource = (c: Connection) => c.enabled && (c.platform === 'nuvio' || c.platform === 'stremio')

export function determineSourceOfTruth(account: Account): SoT | null {
    if (account.sourceOfTruth) {
        if (account.sourceOfTruth === 'stremio-native' && getStremioAuthKey(account)) return { type: 'stremio-native' }
        const conn = account.connections?.find(c => readableSource(c) && c.id === account.sourceOfTruth)
        if (conn) return { type: 'connection', conn }
    }

    const nuvioConn = account.connections?.find(c => c.enabled && c.platform === 'nuvio')
    if (nuvioConn) return { type: 'connection', conn: nuvioConn }

    const stremioConn = getStremioConnection(account)
    if (stremioConn?.enabled) return { type: 'connection', conn: stremioConn }

    if (getStremioAuthKey(account)) return { type: 'stremio-native' }

    const otherConn = account.connections?.find(readableSource)
    if (otherConn) return { type: 'connection', conn: otherConn }

    return null
}

/** True when a read of the account's canonical Stremio login is a read of its source of truth. */
export function stremioReadIsSourceOfTruth(account: Account): boolean {
    const sot = determineSourceOfTruth(account)
    if (!sot) return false
    if (sot.type === 'stremio-native') return true
    if (sot.conn.platform !== 'stremio') return false
    const canonical = getStremioConnection(account)
    return !canonical || canonical.id === sot.conn.id
}

const keyOf = (a: { transportUrl?: string } | undefined) => normalizeAddonUrl(a?.transportUrl || '')

/**
 * Adopt the source-of-truth list: its membership and order win. Local rows the source
 * lacks survive only when they are disabled (the source never carries disabled rows) or
 * protected, anchored after the source row they followed locally. Rows both sides carry
 * keep their local data (manifest, metadata, protection) with the source's flags.
 */
export function mergeWithReAnchoring(localAddons: AddonDescriptor[], sotAddons: AddonDescriptor[], protectedUrls: Set<string>): AddonDescriptor[] {
    const sotKeys = new Set(sotAddons.map(keyOf))
    const anchored = new Map<string, AddonDescriptor[]>()
    let currentAnchor = ''

    for (const a of localAddons) {
        const url = keyOf(a)
        const isProtected = protectedUrls.has(url) || a.flags?.protected
        const isMissingFromSoT = !sotKeys.has(url)
        if (isMissingFromSoT && (a.flags?.enabled === false || isProtected)) {
            const list = anchored.get(currentAnchor) || []
            list.push(a)
            anchored.set(currentAnchor, list)
        } else if (!isMissingFromSoT) {
            currentAnchor = url
        }
    }

    const result: AddonDescriptor[] = []
    const seen = new Set<string>()
    const pushAnchored = (anchor: string) => {
        for (const a of anchored.get(anchor) || []) {
            const k = keyOf(a)
            if (seen.has(k) || sotKeys.has(k)) continue
            seen.add(k)
            result.push(a)
        }
    }

    pushAnchored('')
    for (const sa of sotAddons) {
        const k = keyOf(sa)
        if (seen.has(k)) continue
        seen.add(k)
        const existingLocal = localAddons.find(l => keyOf(l) === k)
        result.push(existingLocal
            ? { ...existingLocal, flags: { ...existingLocal.flags, ...sa.flags, protected: existingLocal.flags?.protected } }
            : sa)
        pushAnchored(k)
    }
    return result
}

function sameRow(a: AddonDescriptor | undefined, b: AddonDescriptor | undefined): boolean {
    if (a === b) return true
    if (!a || !b) return false
    return a.transportUrl === b.transportUrl &&
        (a.flags?.enabled !== false) === (b.flags?.enabled !== false) &&
        JSON.stringify(a.metadata ?? null) === JSON.stringify(b.metadata ?? null) &&
        (a.manifest?.version ?? null) === (b.manifest?.version ?? null)
}

/**
 * Apply the change from `previous` to `intended` (an AIOManager edit) onto a fresh read of
 * the source of truth, instead of pushing `intended` wholesale. Anything the source changed
 * since `previous` (an addon an auto-updater replaced, one toggled in the platform's app)
 * survives; only the edit itself is applied:
 *   - removed rows (in previous, not intended) are dropped from the source list
 *   - added rows (in intended, not previous) are inserted after their intended predecessor
 *   - rows the edit changed take the intended row; untouched rows keep the source's state
 *   - a reorder of rows the edit kept is applied to those rows, other rows keep their slots
 * Disabled and protected intended rows the source lacks are re-anchored afterwards.
 */
export function patchOntoSource(previous: AddonDescriptor[], intended: AddonDescriptor[], source: AddonDescriptor[], protectedUrls: Set<string> = new Set()): AddonDescriptor[] {
    const prevMap = new Map<string, AddonDescriptor>()
    for (const a of previous) { const k = keyOf(a); if (k && !prevMap.has(k)) prevMap.set(k, a) }
    const intMap = new Map<string, AddonDescriptor>()
    const intOrder: string[] = []
    for (const a of intended) { const k = keyOf(a); if (k && !intMap.has(k)) { intMap.set(k, a); intOrder.push(k) } }

    const result: AddonDescriptor[] = []
    const seen = new Set<string>()
    for (const s of source) {
        const k = keyOf(s)
        if (!k || seen.has(k)) continue
        const before = prevMap.get(k)
        const after = intMap.get(k)
        if (before && !after) continue // removed by the edit
        seen.add(k)
        if (!after) { result.push(s); continue } // added on the source since previous
        if (!before || !sameRow(before, after)) { result.push(after); continue } // changed by the edit
        result.push({ ...after, flags: { ...(after.flags || {}), enabled: s.flags?.enabled !== false } })
    }

    // Rows the edit added or changed that the source lacks (e.g. a disabled addon the edit
    // re-enabled): insert after the nearest intended predecessor already placed. An
    // unchanged row the source lacks was removed there, and stays removed.
    for (let i = 0; i < intOrder.length; i++) {
        const k = intOrder[i]
        if (seen.has(k)) continue
        const before = prevMap.get(k)
        if (before && sameRow(before, intMap.get(k))) continue
        let at = 0
        for (let j = i - 1; j >= 0; j--) {
            const idx = result.findIndex(r => keyOf(r) === intOrder[j])
            if (idx !== -1) { at = idx + 1; break }
        }
        result.splice(at, 0, intMap.get(k) as AddonDescriptor)
        seen.add(k)
    }

    // A reorder the edit made among rows it kept: re-sort those rows into the intended
    // order inside the slots they occupy; rows only the source has keep their slots.
    const common = intOrder.filter(k => prevMap.has(k))
    const prevOrder = previous.map(keyOf).filter(k => intMap.has(k))
    const reordered = common.length > 1 && common.join('\n') !== [...new Set(prevOrder)].join('\n')
    if (reordered) {
        const rank = new Map(intOrder.map((k, i) => [k, i]))
        const slots: number[] = []
        result.forEach((r, i) => { if (rank.has(keyOf(r))) slots.push(i) })
        const rows = slots.map(i => result[i]).sort((a, b) => (rank.get(keyOf(a)) ?? 0) - (rank.get(keyOf(b)) ?? 0))
        slots.forEach((slot, i) => { result[slot] = rows[i] })
    }

    return mergeWithReAnchoring(intended, result, protectedUrls)
}
