// External addon management: the platform's own app owns the addon order, so a reorder
// made there must survive AIOManager's writes. `followLiveOrder` only reorders `list`
// (its membership is unchanged):
//   - rows the live list carries (by URL, else by manifest id) take the live order
//   - rows it lacks (disabled addons, which platforms never store, and chain members not
//     written yet) stay directly below the row above them in `list`, moving with it;
//     rows with nothing live above them stay first
// An empty live read carries no order, so the list is returned as is.
import { normalizeAddonUrl } from './addon-url.js'

export function followLiveOrder(list, live, normalize = (u) => normalizeAddonUrl(u).toLowerCase()) {
    const rows = Array.isArray(list) ? list : []
    const liveRows = Array.isArray(live) ? live : []
    if (liveRows.length === 0 || rows.length === 0) return rows

    const urlOf = (row) => normalize(row?.transportUrl || row?.url || '')
    const urlRank = new Map()
    const idRank = new Map()
    liveRows.forEach((row, i) => {
        const url = urlOf(row)
        if (url && !urlRank.has(url)) urlRank.set(url, i)
        const id = row?.manifest?.id
        if (id && !idRank.has(id)) idRank.set(id, i)
    })
    const rankOf = (row) => {
        const url = urlOf(row)
        if (url && urlRank.has(url)) return urlRank.get(url)
        const id = row?.manifest?.id
        return id && idRank.has(id) ? idRank.get(id) : undefined
    }

    const leading = []
    const anchors = []
    const usedRanks = new Set()
    let anchor = null
    for (const row of rows) {
        const rank = rankOf(row)
        if (rank !== undefined && !usedRanks.has(rank)) {
            usedRanks.add(rank)
            anchor = { row, rank, below: [] }
            anchors.push(anchor)
            continue
        }
        if (anchor) anchor.below.push(row)
        else leading.push(row)
    }
    anchors.sort((a, b) => a.rank - b.rank)
    return [...leading, ...anchors.flatMap(a => [a.row, ...a.below])]
}
