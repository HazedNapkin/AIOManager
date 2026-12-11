import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { GenreStat, ReplayData } from '@/types/ReplayTypes'

interface ReplayGenresProps {
    data: ReplayData
}

type SortMode = 'titles' | 'hours'

export function ReplayGenres({ data }: ReplayGenresProps) {
    const reduceMotion = useReducedMotion()
    const [mode, setMode] = useState<SortMode>('titles')
    // Older share links carry no by-hours ranking; fall back to the titles ranking there.
    const hasHours = (data.topGenresByHours?.length ?? 0) > 0
    const activeMode: SortMode = hasHours ? mode : 'titles'
    const genres = (activeMode === 'hours' ? data.topGenresByHours : data.topGenres) || []
    if (genres.length === 0) return null

    const valueOf = (g: GenreStat) => (activeMode === 'hours' ? g.hours ?? 0 : g.count)
    const titlesLabel = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'title' : 'titles'}`
    const hoursLabel = (h: number | undefined) => `${Math.round(h ?? 0).toLocaleString()}h`
    const primaryLabel = (g: GenreStat) => (activeMode === 'hours' ? hoursLabel(g.hours) : titlesLabel(g.count))
    const detailLabel = (g: GenreStat) => {
        if (activeMode === 'hours') return `${hoursLabel(g.hours)} · ${titlesLabel(g.count)}`
        return g.hours !== undefined ? `${titlesLabel(g.count)} · ${hoursLabel(g.hours)}` : titlesLabel(g.count)
    }

    const topGenre = genres[0]
    const displayGenres = genres.slice(0, 8)
    const spectrumGenres = genres.slice(0, 6)
    const spectrumTotal = spectrumGenres.reduce((sum, g) => sum + valueOf(g), 0) || 1
    const maxCount = Math.max(valueOf(topGenre), 1)
    const totalGenres = data.totalGenres || genres.length
    const runnersUp = genres.slice(1, 3)

    return (
        <section className="min-h-screen w-full flex flex-col items-center justify-center py-24 px-6 relative">
            <div className="container max-w-5xl">
                <motion.div
                    initial={reduceMotion ? false : { opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-100px' }}
                    className="mb-16 text-center"
                >
                    <h2 className="text-5xl md:text-7xl font-bold text-white tracking-[-0.04em] leading-tight">Genre DNA</h2>
                    <p className="text-white/70 font-bold mt-2 uppercase text-sm">
                        {totalGenres} {totalGenres === 1 ? 'genre' : 'genres'} explored · led by {topGenre.genre}
                    </p>

                    {hasHours && (
                        <div className="mt-6 inline-flex items-center gap-1 p-1 rounded-full bg-white/5 border border-white/10">
                            {([
                                { id: 'titles', label: 'By Titles' },
                                { id: 'hours', label: 'By Hours' },
                            ] as const).map(opt => {
                                const active = mode === opt.id
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => setMode(opt.id)}
                                        className="px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider transition-all"
                                        style={{
                                            background: active ? 'white' : 'transparent',
                                            color: active ? 'black' : 'rgba(255,255,255,0.6)',
                                        }}
                                    >
                                        {opt.label}
                                    </button>
                                )
                            })}
                        </div>
                    )}
                </motion.div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                    {/* Left: Signature Genre Spotlight + Spectrum */}
                    <motion.div
                        initial={reduceMotion ? false : { opacity: 0, y: 30 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.8 }}
                        className="md:col-span-5 relative overflow-hidden flex flex-col justify-between"
                        style={{
                            borderRadius: '32px',
                            padding: '32px',
                            background: 'linear-gradient(160deg, rgba(15,15,30,0.9), rgba(10,10,20,0.95))',
                            border: '1px solid rgba(255,255,255,0.08)',
                            boxShadow: '0 12px 48px rgba(0,0,0,0.4)',
                        }}
                    >
                        <div
                            className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full opacity-20 blur-3xl"
                            style={{ background: topGenre.color }}
                        />

                        <div className="relative z-10">
                            <div
                                style={{
                                    fontFamily: '"Inter", monospace',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    letterSpacing: '0.25em',
                                    textTransform: 'uppercase',
                                    color: topGenre.color,
                                    marginBottom: '12px',
                                }}
                            >
                                Signature Genre
                            </div>

                            <div
                                style={{
                                    fontFamily: '"Inter", sans-serif',
                                    fontSize: 'clamp(32px, 4.5vw, 48px)',
                                    fontWeight: 700,
                                    color: 'white',
                                    letterSpacing: '-0.04em',
                                    lineHeight: 1.05,
                                    marginBottom: '10px',
                                }}
                            >
                                {topGenre.genre}
                            </div>

                            <div className="flex items-baseline gap-3 mb-6">
                                <span
                                    style={{
                                        fontFamily: '"Inter", sans-serif',
                                        fontSize: '36px',
                                        fontWeight: 700,
                                        color: topGenre.color,
                                        lineHeight: 1,
                                        letterSpacing: '-0.03em',
                                    }}
                                >
                                    {topGenre.percentage}%
                                </span>
                                <span
                                    style={{
                                        fontFamily: '"Inter", monospace',
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        color: 'rgba(255,255,255,0.6)',
                                        letterSpacing: '0.1em',
                                        textTransform: 'uppercase',
                                    }}
                                >
                                    {activeMode === 'hours' ? 'of watch time' : 'of titles'} · {primaryLabel(topGenre)}
                                </span>
                            </div>

                            {runnersUp.length > 0 && (
                                <div className="grid grid-cols-2 gap-3 mb-6">
                                    {runnersUp.map((g, idx) => (
                                        <div
                                            key={g.genre}
                                            className="p-3.5 rounded-2xl"
                                            style={{
                                                background: 'rgba(255,255,255,0.03)',
                                                border: '1px solid rgba(255,255,255,0.06)',
                                            }}
                                        >
                                            <div className="flex items-center gap-1.5 mb-1">
                                                <span
                                                    className="w-2 h-2 rounded-full shrink-0"
                                                    style={{ background: g.color }}
                                                />
                                                <span
                                                    style={{
                                                        fontFamily: '"Inter", monospace',
                                                        fontSize: '10px',
                                                        fontWeight: 700,
                                                        letterSpacing: '0.15em',
                                                        textTransform: 'uppercase',
                                                        color: 'rgba(255,255,255,0.5)',
                                                    }}
                                                >
                                                    #{idx + 2}
                                                </span>
                                            </div>
                                            <div
                                                className="truncate"
                                                style={{
                                                    fontFamily: '"Inter", sans-serif',
                                                    fontSize: '14px',
                                                    fontWeight: 700,
                                                    color: 'white',
                                                }}
                                            >
                                                {g.genre}
                                            </div>
                                            <div
                                                style={{
                                                    fontFamily: '"Inter", monospace',
                                                    fontSize: '11px',
                                                    fontWeight: 600,
                                                    color: 'rgba(255,255,255,0.55)',
                                                    marginTop: '2px',
                                                }}
                                            >
                                                {g.percentage}% · {primaryLabel(g)}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Genre Spectrum Bar */}
                        <div className="relative z-10 pt-4 border-t border-white/10">
                            <div
                                className="flex items-center justify-between mb-2.5"
                                style={{
                                    fontFamily: '"Inter", monospace',
                                    fontSize: '10px',
                                    fontWeight: 700,
                                    letterSpacing: '0.2em',
                                    textTransform: 'uppercase',
                                    color: 'rgba(255,255,255,0.55)',
                                }}
                            >
                                <span>Genre Spectrum</span>
                                <span>{totalGenres} Total</span>
                            </div>
                            <div className="flex gap-[2px] h-3 rounded-full overflow-hidden bg-white/5">
                                {spectrumGenres.map((g, i) => {
                                    const share = (valueOf(g) / spectrumTotal) * 100
                                    return (
                                        <motion.div
                                            key={g.genre}
                                            initial={reduceMotion ? false : { width: 0 }}
                                            whileInView={{ width: `${Math.max(share, 4)}%` }}
                                            viewport={{ once: true }}
                                            transition={{ duration: 0.9, delay: i * 0.05, ease: [0.23, 1, 0.32, 1] }}
                                            title={`${g.genre}: ${g.percentage}%`}
                                            className="h-full first:rounded-l-full last:rounded-r-full"
                                            style={{ background: g.color }}
                                        />
                                    )
                                })}
                            </div>
                        </div>
                    </motion.div>

                    {/* Right: Ranked Top Genres Breakdown */}
                    <motion.div
                        initial={reduceMotion ? false : { opacity: 0, y: 30 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.8, delay: 0.1 }}
                        className="md:col-span-7 relative overflow-hidden"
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
                            Top Genres Breakdown
                        </div>

                        <div className="space-y-3.5">
                            {displayGenres.map((g, i) => {
                                const isTop = i === 0
                                const barWidth = Math.max(6, Math.round((valueOf(g) / maxCount) * 100))
                                return (
                                    <motion.div
                                        key={g.genre}
                                        initial={reduceMotion ? false : { opacity: 0, x: -20 }}
                                        whileInView={{ opacity: 1, x: 0 }}
                                        viewport={{ once: true }}
                                        transition={{ delay: i * 0.05 }}
                                        className="space-y-1.5"
                                    >
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <span
                                                    style={{
                                                        fontFamily: '"Inter", monospace',
                                                        fontSize: '11px',
                                                        fontWeight: 700,
                                                        color: isTop ? g.color : 'rgba(255,255,255,0.4)',
                                                        width: '20px',
                                                    }}
                                                >
                                                    #{i + 1}
                                                </span>
                                                <span
                                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                                    style={{
                                                        background: g.color,
                                                        boxShadow: isTop ? `0 0 10px ${g.color}` : 'none',
                                                    }}
                                                />
                                                <span
                                                    className="truncate"
                                                    style={{
                                                        fontFamily: '"Inter", sans-serif',
                                                        fontSize: '14px',
                                                        fontWeight: 700,
                                                        color: isTop ? 'white' : 'rgba(255,255,255,0.85)',
                                                    }}
                                                >
                                                    {g.genre}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2.5 shrink-0">
                                                <span
                                                    style={{
                                                        fontFamily: '"Inter", monospace',
                                                        fontSize: '11px',
                                                        fontWeight: 600,
                                                        color: 'rgba(255,255,255,0.45)',
                                                    }}
                                                >
                                                    {detailLabel(g)}
                                                </span>
                                                <span
                                                    style={{
                                                        fontFamily: '"Inter", monospace',
                                                        fontSize: '12px',
                                                        fontWeight: 700,
                                                        color: isTop ? 'white' : 'rgba(255,255,255,0.75)',
                                                        minWidth: '36px',
                                                        textAlign: 'right',
                                                    }}
                                                >
                                                    {g.percentage}%
                                                </span>
                                            </div>
                                        </div>

                                        <div className="h-2.5 bg-white/5 rounded-full overflow-hidden">
                                            <motion.div
                                                initial={reduceMotion ? false : { width: 0 }}
                                                whileInView={{ width: `${barWidth}%` }}
                                                viewport={{ once: true }}
                                                transition={{ duration: 0.9, delay: i * 0.05, ease: [0.23, 1, 0.32, 1] }}
                                                className="h-full rounded-full"
                                                style={{
                                                    background: g.color,
                                                    opacity: isTop ? 1 : 0.8,
                                                    boxShadow: isTop ? `0 0 12px ${g.color}66` : 'none',
                                                }}
                                            />
                                        </div>
                                    </motion.div>
                                )
                            })}
                        </div>
                    </motion.div>
                </div>
            </div>
        </section>
    )
}
