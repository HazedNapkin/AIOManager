import { motion, useReducedMotion } from 'framer-motion'
import { ReplayData } from '@/types/ReplayTypes'
import { Poster } from '@/components/common/Poster'

interface ReplayErasProps {
    data: ReplayData
}

export function ReplayEras({ data }: ReplayErasProps) {
    const reduceMotion = useReducedMotion()
    const decades = data.decadeDistribution || []
    const eras = data.watchingEras || []

    if (decades.length === 0 && eras.length === 0) return null

    const topDecade = decades.length > 0
        ? [...decades].sort((a, b) => b.titleCount - a.titleCount || b.decade - a.decade)[0]
        : null
    const maxDecadeCount = Math.max(...decades.map(d => d.titleCount), 1)

    return (
        <section className="min-h-screen w-full flex flex-col items-center justify-center py-24 px-6 relative">
            <div className="container max-w-5xl">
                <motion.div
                    initial={reduceMotion ? false : { opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-100px' }}
                    className="mb-16 text-center"
                >
                    <h2 className="text-5xl md:text-7xl font-bold text-white tracking-[-0.04em] leading-tight">
                        Your Eras
                    </h2>
                    <p className="text-white/70 font-bold mt-2 uppercase text-sm">
                        {topDecade ? `Your cinema taste lives in the ${topDecade.label}` : 'How your taste evolved across the seasons'}
                    </p>
                </motion.div>

                <div className="space-y-6">
                    {/* Seasonal Watching Eras */}
                    {eras.length > 0 && (
                        <motion.div
                            initial={reduceMotion ? false : { opacity: 0, y: 24 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.7 }}
                            style={{
                                borderRadius: '32px',
                                padding: '32px',
                                background: 'linear-gradient(160deg, rgba(15,15,30,0.9), rgba(10,10,20,0.95))',
                                border: '1px solid rgba(255,255,255,0.08)',
                                boxShadow: '0 12px 48px rgba(0,0,0,0.4)',
                            }}
                        >
                            <div
                                style={{
                                    fontFamily: '"Inter", monospace',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    letterSpacing: '0.25em',
                                    textTransform: 'uppercase',
                                    color: 'rgba(255,255,255,0.6)',
                                    marginBottom: '20px',
                                }}
                            >
                                Seasonal Phases
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                {eras.map((era, i) => (
                                    <motion.div
                                        key={era.label}
                                        initial={reduceMotion ? false : { opacity: 0, y: 16 }}
                                        whileInView={{ opacity: 1, y: 0 }}
                                        viewport={{ once: true }}
                                        transition={{ delay: i * 0.08 }}
                                        className="rounded-2xl p-4 flex flex-col justify-between gap-4 relative overflow-hidden"
                                        style={{
                                            background: 'rgba(255,255,255,0.03)',
                                            border: `1px solid ${era.genreColor}35`,
                                        }}
                                    >
                                        <div>
                                            <div className="flex items-center justify-between gap-2 mb-2">
                                                <span
                                                    style={{
                                                        fontFamily: '"Inter", monospace',
                                                        fontSize: '10px',
                                                        fontWeight: 700,
                                                        letterSpacing: '0.18em',
                                                        textTransform: 'uppercase',
                                                        color: 'rgba(255,255,255,0.5)',
                                                    }}
                                                >
                                                    {era.months}
                                                </span>
                                                <span
                                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                                    style={{ background: era.genreColor }}
                                                />
                                            </div>
                                            <div
                                                style={{
                                                    fontFamily: '"Inter", sans-serif',
                                                    fontSize: '20px',
                                                    fontWeight: 700,
                                                    color: 'white',
                                                    letterSpacing: '-0.02em',
                                                    lineHeight: 1.15,
                                                }}
                                            >
                                                {era.topGenre} Era
                                            </div>
                                            <div
                                                style={{
                                                    fontFamily: '"Inter", monospace',
                                                    fontSize: '11px',
                                                    color: 'rgba(255,255,255,0.55)',
                                                    marginTop: '4px',
                                                }}
                                            >
                                                {era.totalHours}h · {era.titleCount} {era.titleCount === 1 ? 'title' : 'titles'}
                                            </div>
                                        </div>

                                        {era.topTitle && (
                                            <div className="flex items-center gap-2.5 pt-3 border-t border-white/10">
                                                <div className="w-8 h-12 rounded-lg overflow-hidden shrink-0 bg-white/5">
                                                    <Poster
                                                        src={era.topTitle.poster}
                                                        itemId={era.topTitle.itemId}
                                                        itemType={era.topTitle.type}
                                                        alt={era.topTitle.name}
                                                        className="w-full h-full object-cover"
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="text-[10px] font-bold uppercase tracking-wider text-white/40">
                                                        Signature Watch
                                                    </div>
                                                    <div className="text-xs font-bold text-white truncate">
                                                        {era.topTitle.name}
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </motion.div>
                                ))}
                            </div>
                        </motion.div>
                    )}

                    {/* Cinema Decades */}
                    {decades.length > 0 && (
                        <motion.div
                            initial={reduceMotion ? false : { opacity: 0, y: 24 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.7, delay: 0.08 }}
                            style={{
                                borderRadius: '32px',
                                padding: '32px',
                                background: 'linear-gradient(160deg, rgba(15,15,30,0.9), rgba(10,10,20,0.95))',
                                border: '1px solid rgba(255,255,255,0.08)',
                                boxShadow: '0 12px 48px rgba(0,0,0,0.4)',
                            }}
                        >
                            <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
                                <div>
                                    <div
                                        style={{
                                            fontFamily: '"Inter", monospace',
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            letterSpacing: '0.25em',
                                            textTransform: 'uppercase',
                                            color: 'rgba(129,140,248,0.9)',
                                            marginBottom: '8px',
                                        }}
                                    >
                                        Release Decades
                                    </div>
                                    <div
                                        style={{
                                            fontFamily: '"Inter", sans-serif',
                                            fontSize: '28px',
                                            fontWeight: 700,
                                            color: 'white',
                                            letterSpacing: '-0.03em',
                                        }}
                                    >
                                        {topDecade?.label} Favorite
                                    </div>
                                </div>
                                {(data.oldestTitle || data.newestTitle) && (
                                    <div className="flex flex-wrap gap-3">
                                        {data.oldestTitle && (
                                            <div className="px-3.5 py-2 rounded-2xl bg-white/5 border border-white/10">
                                                <div className="text-[10px] font-bold uppercase tracking-wider text-white/45">
                                                    Oldest Watch · {data.oldestTitle.year}
                                                </div>
                                                <div className="text-xs font-bold text-white truncate max-w-[180px]">
                                                    {data.oldestTitle.title.name}
                                                </div>
                                            </div>
                                        )}
                                        {data.newestTitle && data.newestTitle.title.itemId !== data.oldestTitle?.title.itemId && (
                                            <div className="px-3.5 py-2 rounded-2xl bg-white/5 border border-white/10">
                                                <div className="text-[10px] font-bold uppercase tracking-wider text-white/45">
                                                    Newest Release · {data.newestTitle.year}
                                                </div>
                                                <div className="text-xs font-bold text-white truncate max-w-[180px]">
                                                    {data.newestTitle.title.name}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 gap-3 items-end">
                                {decades.map((d, i) => {
                                    const isPeak = topDecade && d.decade === topDecade.decade
                                    const heightPct = Math.max(12, Math.round((d.titleCount / maxDecadeCount) * 100))
                                    return (
                                        <div key={d.decade} className="flex flex-col items-center gap-2">
                                            <span className="text-xs font-bold tabular-nums text-white/75">
                                                {d.percentage}%
                                            </span>
                                            <div className="w-full h-32 rounded-2xl bg-white/5 p-1.5 flex items-end overflow-hidden">
                                                <motion.div
                                                    initial={reduceMotion ? false : { height: 0 }}
                                                    whileInView={{ height: `${heightPct}%` }}
                                                    viewport={{ once: true }}
                                                    transition={{ duration: 0.85, delay: i * 0.05, ease: [0.23, 1, 0.32, 1] }}
                                                    className="w-full rounded-xl"
                                                    style={{
                                                        background: isPeak
                                                            ? 'linear-gradient(to top, #818cf8, #f472b6)'
                                                            : 'rgba(255,255,255,0.16)',
                                                        boxShadow: isPeak ? '0 0 18px rgba(129,140,248,0.45)' : 'none',
                                                    }}
                                                />
                                            </div>
                                            <span
                                                style={{
                                                    fontFamily: '"Inter", monospace',
                                                    fontSize: '11px',
                                                    fontWeight: 700,
                                                    color: isPeak ? 'white' : 'rgba(255,255,255,0.55)',
                                                }}
                                            >
                                                {d.label}
                                            </span>
                                        </div>
                                    )
                                })}
                            </div>
                        </motion.div>
                    )}
                </div>
            </div>
        </section>
    )
}
