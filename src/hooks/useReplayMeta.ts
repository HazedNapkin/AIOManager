import { useEffect, useMemo, useRef, useState } from 'react'
import type { ActivityItem } from '@/types/activity'
import type { SlimCinemeta } from '@/lib/cinemeta-slim-store'
import { fetchCinemetaEnrichedResult } from '@/lib/cinemeta-cache'

const REPLAY_META_BATCH_SIZE = 50

export interface ReplayMetaState {
    metaById: ReadonlyMap<string, SlimCinemeta>
    enriching: boolean
}

/**
 * Progressively enriches Replay titles with cast, directors, release year, IMDb rating,
 * and genres from the upgraded SlimCinemeta store / batched Cinemeta endpoint.
 * Prioritizes most-played titles first so top stats settle quickly without blocking render.
 */
export function useReplayMeta(items: ReadonlyArray<ActivityItem>): ReplayMetaState {
    const [metaById, setMetaById] = useState<Map<string, SlimCinemeta>>(() => new Map())
    const [enriching, setEnriching] = useState(false)
    const attemptedRef = useRef(new Set<string>())

    const targets = useMemo(() => {
        const counts = new Map<string, { count: number; type?: string }>()
        for (const item of items) {
            const id = item.itemId
            if (!id || !id.startsWith('tt')) continue
            const prev = counts.get(id)
            if (prev) prev.count++
            else counts.set(id, { count: 1, type: item.type })
        }
        return Array.from(counts.entries())
            .sort((a, b) => b[1].count - a[1].count)
            .map(([id, info]) => ({ id, type: info.type }))
    }, [items])

    useEffect(() => {
        const pending = targets.filter(t => !attemptedRef.current.has(t.id))
        if (pending.length === 0) return

        let cancelled = false
        setEnriching(true)

        ;(async () => {
            for (let i = 0; i < pending.length; i += REPLAY_META_BATCH_SIZE) {
                if (cancelled) return
                const batch = pending.slice(i, i + REPLAY_META_BATCH_SIZE)
                const updates = new Map<string, SlimCinemeta>()
                await Promise.all(batch.map(async ({ id, type }) => {
                    const { slim, transient, skipped } = await fetchCinemetaEnrichedResult(id, type)
                    if (!transient && !skipped) {
                        attemptedRef.current.add(id)
                    }
                    if (slim) updates.set(id, slim)
                }))
                if (cancelled) return
                if (updates.size > 0) {
                    setMetaById(prev => {
                        const next = new Map(prev)
                        for (const [id, value] of updates) next.set(id, value)
                        return next
                    })
                }
            }
            if (!cancelled) setEnriching(false)
        })()

        return () => {
            cancelled = true
        }
    }, [targets])

    return { metaById, enriching }
}
