import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { BiggestDayEntry, ReplayData } from '@/types/ReplayTypes'
import { Poster } from '@/components/common/Poster'

interface ReplayMomentsProps {
    data: ReplayData
}

function formatIsoDate(dateKey: string): string {
    const parts = dateKey.split('-').map(Number)
    if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey
    return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    })
}

function formatMinuteOfDay(minuteOfDay: number): string {
    const d = new Date(2000, 0, 1, Math.floor(minuteOfDay / 60), minuteOfDay % 60)
    return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

function formatEntryLength(minutes: number): string {
    if (minutes <= 0) return ''
    if (minutes < 60) return `${minutes}m`
    const h = Math.floor(minutes / 60)
    const m = minutes % 60
    return m > 0 ? `${h}h ${m}m` : `${h}h`
}

function episodeLabel(entry: BiggestDayEntry): string {
    if (entry.season === undefined && entry.episode === undefined) return ''
    const s = entry.season !== undefined ? `S${entry.season}` : ''
    const e = entry.episode !== undefined ? `E${entry.episode}` : ''
    return `${s}${e}`
}

export function ReplayMoments({ data }: ReplayMomentsProps) {
    const reduceMotion = useReducedMotion()
    const { biggestDay, bookends, formatSplit, ratingProfile } = data
    const [dayExpanded, setDayExpanded] = useState(false)
    const dayEntries = biggestDay?.entries ?? []
    const canExpandDay = dayEntries.length > 0
    const toggleDay = () => { if (canExpandDay) setDayExpanded(v => !v) }

    const hasFormat = !!formatSplit && (formatSplit.movieCount > 0 || formatSplit.seriesCount > 0)
    const hasAny = !!biggestDay || !!bookends || hasFormat || !!ratingProfile
    if (!hasAny) return null

    const totalFormatHours = (formatSplit?.movieHours ?? 0) + (formatSplit?.seriesHours ?? 0)
    const totalFormatTitles = (formatSplit?.movieCount ?? 0) + (formatSplit?.seriesCount ?? 0)
    const movieShare = totalFormatHours > 0
        ? Math.round(((formatSplit?.movieHours ?? 0) / totalFormatHours) * 100)
        : totalFormatTitles > 0
            ? Math.round(((formatSplit?.movieCount ?? 0) / totalFormatTitles) * 100)
            : 50
    const seriesShare = 100 - movieShare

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
                        Standout Moments
                    </h2>
                    <p className="text-white/70 font-bold mt-2 uppercase text-sm">
                        Highlights, bookends & your critic score
                    </p>
                </motion.div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Biggest Binge Day */}
                    {biggestDay && (
                        <motion.div
                            layout={!reduceMotion}
                            initial={reduceMotion ? false : { opacity: 0, y: 24 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.7, layout: { duration: 0.35, ease: [0.23, 1, 0.32, 1] } }}
                            className={`relative overflow-hidden flex flex-col justify-between text-left ${dayExpanded ? 'md:col-span-2' : ''} ${canExpandDay ? 'cursor-pointer transition-[border-color] hover:border-pink-400/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-400' : ''}`}
                            {...(canExpandDay ? {
                                role: 'button',
                                tabIndex: 0,
                                'aria-expanded': dayExpanded,
                                'aria-label': dayExpanded ? 'Collapse biggest binge day' : 'Show everything watched on your biggest binge day',
                                onClick: toggleDay,
                                onKeyDown: (e: React.KeyboardEvent) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault()
                                        toggleDay()
                                    }
                                },
                            } : {})}
                            style={{
                                borderRadius: '32px',
                                padding: '32px',
                                background: 'linear-gradient(160deg, rgba(28,16,35,0.92), rgba(10,10,20,0.95))',
                                border: '1px solid rgba(244,114,182,0.18)',
                                boxShadow: '0 12px 48px rgba(0,0,0,0.4)',
                            }}
                        >
                            <div>
                                <div
                                    style={{
                                        fontFamily: '"Inter", monospace',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        letterSpacing: '0.25em',
                                        textTransform: 'uppercase',
                                        color: '#f472b6',
                                        marginBottom: '12px',
                                    }}
                                >
                                    Biggest Binge Day
                                </div>
                                <div
                                    style={{
                                        fontFamily: '"Inter", sans-serif',
                                        fontSize: '30px',
                                        fontWeight: 700,
                                        color: 'white',
                                        letterSpacing: '-0.03em',
                                    }}
                                >
                                    {formatIsoDate(biggestDay.date)}
                                </div>
                                <div
                                    style={{
                                        fontFamily: '"Inter", monospace',
                                        fontSize: '12px',
                                        fontWeight: 700,
                                        color: 'rgba(255,255,255,0.65)',
                                        marginTop: '6px',
                                        marginBottom: '20px',
                                    }}
                                >
                                    {biggestDay.hours}h streamed · {biggestDay.playCount} {biggestDay.playCount === 1 ? 'play' : 'plays'}
                                </div>
                            </div>

                            {biggestDay.titles.length > 0 && (
                                <div className="flex items-center gap-3">
                                    <div className="flex -space-x-3 shrink-0">
                                        {biggestDay.titles.slice(0, 4).map((t, idx) => (
                                            <div
                                                key={t.itemId}
                                                className="w-12 rounded-xl overflow-hidden border-2 border-[#140e1d] shadow-lg bg-white/5"
                                                style={{ zIndex: 4 - idx, aspectRatio: '2/3' }}
                                                title={t.name}
                                            >
                                                <Poster
                                                    src={t.poster}
                                                    itemId={t.itemId}
                                                    itemType={t.type}
                                                    alt={t.name}
                                                    className="w-full h-full object-cover"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                    <div className="min-w-0 text-xs text-white/60 line-clamp-2">
                                        {biggestDay.titles.map(t => t.name).join(' · ')}
                                    </div>
                                </div>
                            )}

                            <AnimatePresence initial={false}>
                                {dayExpanded && (
                                    <motion.ol
                                        key="day-timeline"
                                        initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                                        animate={{ opacity: 1, height: 'auto' }}
                                        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                                        transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
                                        className="mt-6 pt-5 border-t border-white/10 sm:columns-2 gap-x-6 overflow-hidden"
                                    >
                                        {dayEntries.map((entry, idx) => {
                                            const ep = episodeLabel(entry)
                                            const length = formatEntryLength(entry.minutes)
                                            return (
                                                <li key={`${entry.title.itemId}-${idx}`} className="flex items-center gap-3 min-w-0 mb-2.5 break-inside-avoid">
                                                    <span className="w-16 shrink-0 text-[11px] font-bold tabular-nums text-pink-300/80">
                                                        {formatMinuteOfDay(entry.minuteOfDay)}
                                                    </span>
                                                    <div
                                                        className="w-7 shrink-0 rounded-md overflow-hidden bg-white/5"
                                                        style={{ aspectRatio: '2/3' }}
                                                    >
                                                        <Poster
                                                            src={entry.title.poster}
                                                            itemId={entry.title.itemId}
                                                            itemType={entry.title.type}
                                                            alt=""
                                                            className="w-full h-full object-cover"
                                                        />
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <div className="truncate text-sm font-bold text-white">{entry.title.name}</div>
                                                        {(ep || length) && (
                                                            <div className="text-[11px] font-semibold text-white/50">
                                                                {[ep, length].filter(Boolean).join(' · ')}
                                                            </div>
                                                        )}
                                                    </div>
                                                </li>
                                            )
                                        })}
                                    </motion.ol>
                                )}
                            </AnimatePresence>

                            {canExpandDay && (
                                <div className="mt-5 text-[11px] font-bold uppercase tracking-[0.2em] text-pink-300/70">
                                    {dayExpanded ? 'Hide timeline ▴' : `See all ${dayEntries.length} ${dayEntries.length === 1 ? 'watch' : 'watches'} ▾`}
                                </div>
                            )}
                        </motion.div>
                    )}

                    {/* Movies vs Series Duel */}
                    {hasFormat && formatSplit && (
                        <motion.div
                            initial={reduceMotion ? false : { opacity: 0, y: 24 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.7, delay: 0.08 }}
                            className="relative overflow-hidden flex flex-col justify-between"
                            style={{
                                borderRadius: '32px',
                                padding: '32px',
                                background: 'linear-gradient(160deg, rgba(15,15,30,0.9), rgba(10,10,20,0.95))',
                                border: '1px solid rgba(255,255,255,0.08)',
                                boxShadow: '0 12px 48px rgba(0,0,0,0.4)',
                            }}
                        >
                            <div>
                                <div
                                    style={{
                                        fontFamily: '"Inter", monospace',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        letterSpacing: '0.25em',
                                        textTransform: 'uppercase',
                                        color: 'rgba(255,255,255,0.6)',
                                        marginBottom: '12px',
                                    }}
                                >
                                    Movies vs. Series
                                </div>
                                <div
                                    style={{
                                        fontFamily: '"Inter", sans-serif',
                                        fontSize: '28px',
                                        fontWeight: 700,
                                        color: 'white',
                                        letterSpacing: '-0.03em',
                                        marginBottom: '20px',
                                    }}
                                >
                                    {movieShare > 65 ? 'Feature Film Fanatic' : seriesShare > 65 ? 'Series Devotee' : 'Balanced Streamer'}
                                </div>
                            </div>

                            <div className="space-y-4">
                                <div className="flex gap-1 h-5 rounded-full overflow-hidden bg-white/5">
                                    <motion.div
                                        initial={reduceMotion ? false : { width: 0 }}
                                        whileInView={{ width: `${Math.max(movieShare, 4)}%` }}
                                        viewport={{ once: true }}
                                        transition={{ duration: 1, ease: [0.23, 1, 0.32, 1] }}
                                        className="h-full rounded-l-full"
                                        style={{ background: 'linear-gradient(90deg, #f97316, #fb923c)' }}
                                    />
                                    <motion.div
                                        initial={reduceMotion ? false : { width: 0 }}
                                        whileInView={{ width: `${Math.max(seriesShare, 4)}%` }}
                                        viewport={{ once: true }}
                                        transition={{ duration: 1, ease: [0.23, 1, 0.32, 1] }}
                                        className="h-full rounded-r-full"
                                        style={{ background: 'linear-gradient(90deg, #38bdf8, #818cf8)' }}
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-orange-400">
                                            Movies · {movieShare}%
                                        </div>
                                        <div className="text-xl font-bold text-white mt-1 tabular-nums">
                                            {formatSplit.movieHours}h
                                        </div>
                                        <div className="text-xs text-white/50">
                                            {formatSplit.movieCount} {formatSplit.movieCount === 1 ? 'film' : 'films'}
                                        </div>
                                    </div>
                                    <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                                            Series · {seriesShare}%
                                        </div>
                                        <div className="text-xl font-bold text-white mt-1 tabular-nums">
                                            {formatSplit.seriesHours}h
                                        </div>
                                        <div className="text-xs text-white/50">
                                            {formatSplit.seriesCount} {formatSplit.seriesCount === 1 ? 'show' : 'shows'} · {formatSplit.seriesPlays} eps
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    )}

                    {/* How It Started -> How It Ended */}
                    {bookends && (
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
                                How It Started → Ended
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                {[
                                    { tag: 'First Watch', item: bookends.first },
                                    { tag: 'Latest Watch', item: bookends.last },
                                ].map(({ tag, item }) => (
                                    <div
                                        key={tag}
                                        className="rounded-2xl p-3 bg-white/5 border border-white/10 flex flex-col gap-3"
                                    >
                                        <div className="w-full rounded-xl overflow-hidden bg-white/5" style={{ aspectRatio: '2/3' }}>
                                            <Poster
                                                src={item.title.poster}
                                                itemId={item.title.itemId}
                                                itemType={item.title.type}
                                                alt={item.title.name}
                                                className="w-full h-full object-cover"
                                            />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                                                {tag}
                                            </div>
                                            <div className="text-sm font-bold text-white truncate mt-0.5">
                                                {item.title.name}
                                            </div>
                                            <div className="text-[11px] text-white/50 mt-0.5">
                                                {formatIsoDate(item.date)}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </motion.div>
                    )}

                    {/* IMDb Rating Taste Profile */}
                    {ratingProfile && (
                        <motion.div
                            initial={reduceMotion ? false : { opacity: 0, y: 24 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.7, delay: 0.08 }}
                            className="flex flex-col justify-between"
                            style={{
                                borderRadius: '32px',
                                padding: '32px',
                                background: 'linear-gradient(160deg, rgba(24,20,10,0.9), rgba(10,10,20,0.95))',
                                border: '1px solid rgba(234,179,8,0.2)',
                                boxShadow: '0 12px 48px rgba(0,0,0,0.4)',
                            }}
                        >
                            <div>
                                <div
                                    style={{
                                        fontFamily: '"Inter", monospace',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        letterSpacing: '0.25em',
                                        textTransform: 'uppercase',
                                        color: '#facc15',
                                        marginBottom: '12px',
                                    }}
                                >
                                    Rating Taste Profile
                                </div>
                                <div className="flex items-baseline gap-3">
                                    <span
                                        style={{
                                            fontFamily: '"Inter", sans-serif',
                                            fontSize: '52px',
                                            fontWeight: 700,
                                            color: '#facc15',
                                            lineHeight: 1,
                                            letterSpacing: '-0.04em',
                                        }}
                                    >
                                        {ratingProfile.avgRating.toFixed(1)}
                                    </span>
                                    <span className="text-xs font-bold uppercase tracking-wider text-white/60">
                                        / 10 avg IMDb · {ratingProfile.label}
                                    </span>
                                </div>
                                <div className="text-xs text-white/50 mt-2 mb-6">
                                    Across {ratingProfile.ratedCount} rated titles
                                </div>
                            </div>

                            <div className="space-y-3">
                                {ratingProfile.highestRated && (
                                    <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/5 border border-white/10">
                                        <div className="w-9 rounded-lg overflow-hidden shrink-0 bg-white/5" style={{ aspectRatio: '2/3' }}>
                                            <Poster
                                                src={ratingProfile.highestRated.title.poster}
                                                itemId={ratingProfile.highestRated.title.itemId}
                                                itemType={ratingProfile.highestRated.title.type}
                                                alt={ratingProfile.highestRated.title.name}
                                                className="w-full h-full object-cover"
                                            />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                                                Highest Rated Watch
                                            </div>
                                            <div className="text-sm font-bold text-white truncate">
                                                {ratingProfile.highestRated.title.name}
                                            </div>
                                        </div>
                                        <div className="text-sm font-bold tabular-nums text-amber-300 shrink-0">
                                            ★ {ratingProfile.highestRated.rating.toFixed(1)}
                                        </div>
                                    </div>
                                )}

                                {ratingProfile.guiltyPleasure && (
                                    <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/5 border border-white/10">
                                        <div className="w-9 rounded-lg overflow-hidden shrink-0 bg-white/5" style={{ aspectRatio: '2/3' }}>
                                            <Poster
                                                src={ratingProfile.guiltyPleasure.title.poster}
                                                itemId={ratingProfile.guiltyPleasure.title.itemId}
                                                itemType={ratingProfile.guiltyPleasure.title.type}
                                                alt={ratingProfile.guiltyPleasure.title.name}
                                                className="w-full h-full object-cover"
                                            />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="text-[10px] font-bold uppercase tracking-wider text-pink-300">
                                                Guilty Pleasure
                                            </div>
                                            <div className="text-sm font-bold text-white truncate">
                                                {ratingProfile.guiltyPleasure.title.name}
                                            </div>
                                        </div>
                                        <div className="text-sm font-bold tabular-nums text-white/70 shrink-0">
                                            ★ {ratingProfile.guiltyPleasure.rating.toFixed(1)}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    )}
                </div>
            </div>
        </section>
    )
}
