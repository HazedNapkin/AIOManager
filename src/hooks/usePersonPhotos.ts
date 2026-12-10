import { useEffect, useMemo, useState } from 'react'
import { searchTmdbPerson } from '@/api/metadata/adapters/tmdb'

const TMDB_PROFILE_BASE = 'https://image.tmdb.org/t/p/w185'
const STORAGE_KEY = 'aio-person-photo-v1'
const MAX_CACHED = 200

const memoryCache = new Map<string, string | null>()
let storageLoaded = false

function ensureLoaded() {
    if (storageLoaded) return
    storageLoaded = true
    try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (!raw) return
        const entries = JSON.parse(raw) as Array<[string, string | null]>
        if (Array.isArray(entries)) {
            for (const [k, v] of entries) {
                if (typeof k === 'string' && (typeof v === 'string' || v === null)) {
                    memoryCache.set(k, v)
                }
            }
        }
    } catch {
        // ignore storage errors
    }
}

function persistCache() {
    try {
        const entries = Array.from(memoryCache.entries()).slice(-MAX_CACHED)
        localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
    } catch {
        // ignore quota errors
    }
}

/**
 * Lazily resolves TMDB portrait URLs for a small list of actor/director names.
 * Returns a map of normalized lowercase name -> image URL (or null if unavailable).
 */
export function usePersonPhotos(names: ReadonlyArray<string>): ReadonlyMap<string, string | null> {
    const keyList = useMemo(() => {
        ensureLoaded()
        const seen = new Set<string>()
        const list: string[] = []
        for (const raw of names) {
            const trimmed = raw.trim()
            if (!trimmed) continue
            const lower = trimmed.toLowerCase()
            if (seen.has(lower)) continue
            seen.add(lower)
            list.push(trimmed)
        }
        return list
    }, [names])

    const [version, setVersion] = useState(0)

    useEffect(() => {
        ensureLoaded()
        const missing = keyList.filter(name => !memoryCache.has(name.toLowerCase()))
        if (missing.length === 0) return

        const controller = new AbortController()
        let cancelled = false

        ;(async () => {
            let changed = false
            await Promise.all(
                missing.map(async name => {
                    const res = await searchTmdbPerson(name, controller.signal)
                    if (cancelled) return
                    const url = res?.profilePath ? `${TMDB_PROFILE_BASE}${res.profilePath}` : null
                    memoryCache.set(name.toLowerCase(), url)
                    changed = true
                })
            )
            if (!cancelled && changed) {
                persistCache()
                setVersion(v => v + 1)
            }
        })()

        return () => {
            cancelled = true
            controller.abort()
        }
    }, [keyList])

    return useMemo(() => {
        // Depend on version so consumers re-read newly resolved URLs.
        void version
        const out = new Map<string, string | null>()
        for (const name of keyList) {
            const lower = name.toLowerCase()
            if (memoryCache.has(lower)) out.set(lower, memoryCache.get(lower) ?? null)
        }
        return out
    }, [keyList, version])
}
