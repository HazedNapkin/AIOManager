import { useMemo } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { useInView } from '@/hooks/use-in-view'
import type { GenreBreakdownEntry } from '@/hooks/useMetricsWorker'

interface GenreBreakdownProps {
    genreBreakdown: GenreBreakdownEntry[]
    loading?: boolean
}

export function GenreBreakdown({ genreBreakdown, loading }: GenreBreakdownProps) {
    const { ref, inView } = useInView<HTMLDivElement>()
    const prefersReducedMotion = useReducedMotion()

    const { data, spectrum, spectrumTotal, max } = useMemo(() => {
        const list = (genreBreakdown || []).slice(0, 8)
        const spec = list.slice(0, 6)
        const specTotal = spec.reduce((sum, g) => sum + g.count, 0) || 1
        const maxCount = Math.max(...list.map(d => d.count), 1)
        return { data: list, spectrum: spec, spectrumTotal: specTotal, max: maxCount }
    }, [genreBreakdown])

    if (loading) {
        return <div className="h-[220px] animate-pulse rounded-xl bg-muted/30" />
    }

    if (data.length === 0) {
        return (
            <div className="flex h-[160px] items-center justify-center rounded-2xl border border-dashed border-border/40 bg-background/20 text-sm text-muted-foreground">
                No genre data yet
            </div>
        )
    }

    const topGenre = data[0]

    return (
        <div ref={ref} className="space-y-3">
            {/* Genre spectrum summary bar */}
            <div data-theme-part="panel" className="rounded-2xl border border-border/35 bg-muted/15 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-muted-foreground truncate">
                        Led by <span className="font-bold text-foreground">{topGenre.name}</span>
                    </span>
                    <span className="shrink-0 font-bold tabular-nums text-muted-foreground">
                        {topGenre.percentage}% of plays
                    </span>
                </div>
                <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-muted/50">
                    {spectrum.map((entry, index) => {
                        const share = (entry.count / spectrumTotal) * 100
                        return (
                            <motion.div
                                key={entry.name}
                                title={`${entry.name}: ${entry.percentage}% (${entry.count} ${entry.count === 1 ? 'play' : 'plays'})`}
                                className="h-full first:rounded-l-full last:rounded-r-full"
                                style={{ background: entry.color }}
                                initial={prefersReducedMotion ? false : { width: '0%' }}
                                animate={inView || prefersReducedMotion ? { width: `${Math.max(4, share)}%` } : { width: '0%' }}
                                transition={{ type: 'spring', stiffness: 100, damping: 20, delay: index * 0.04 }}
                            />
                        )
                    })}
                </div>
            </div>

            {/* Ranked genre bars */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {data.map((entry, index) => {
                    const barWidth = Math.max(6, (entry.count / max) * 100)
                    return (
                        <div key={entry.name} data-theme-part="panel" className="rounded-2xl border border-border/35 bg-muted/15 p-3">
                            <div className="mb-2 flex items-center justify-between gap-3">
                                <div className="flex min-w-0 items-center gap-2">
                                    <span className="text-xs font-bold text-muted-foreground/60">#{index + 1}</span>
                                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: entry.color }} />
                                    <span className="truncate text-sm font-semibold">{entry.name}</span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <span className="text-xs font-medium text-muted-foreground tabular-nums">
                                        {entry.hours > 0 ? `${entry.hours}h · ` : ''}{entry.count}
                                    </span>
                                    <span className="text-sm font-bold tabular-nums min-w-[36px] text-right">
                                        {entry.percentage}%
                                    </span>
                                </div>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-muted/50">
                                <motion.div
                                    className="h-full rounded-full"
                                    style={{ background: entry.color }}
                                    initial={prefersReducedMotion ? false : { width: '0%' }}
                                    animate={inView || prefersReducedMotion ? { width: `${barWidth}%` } : { width: '0%' }}
                                    transition={{ type: 'spring', stiffness: 100, damping: 20, delay: index * 0.05 }}
                                />
                            </div>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
