import { useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ReplayData, PersonStat } from '@/types/ReplayTypes'
import { Poster } from '@/components/common/Poster'
import { usePersonPhotos } from '@/hooks/usePersonPhotos'

interface ReplayCastAndCrewProps {
    data: ReplayData
}

type SortMode = 'titles' | 'hours'

function getInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean)
    if (parts.length === 0) return '?'
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function PersonAvatar({
    name,
    photoUrl,
    accent,
    size,
}: {
    name: string
    photoUrl?: string | null
    accent: string
    size: 'lg' | 'sm'
}) {
    const [failed, setFailed] = useState(false)
    const showImage = !!photoUrl && !failed
    const dims = size === 'lg' ? 'w-16 h-16 rounded-2xl text-lg' : 'w-9 h-9 rounded-full text-xs'

    return (
        <div
            className={`${dims} shrink-0 overflow-hidden flex items-center justify-center font-bold select-none`}
            style={{
                background: `linear-gradient(135deg, ${accent}33, rgba(255,255,255,0.06))`,
                border: size === 'lg' ? `1.5px solid ${accent}66` : '1px solid rgba(255,255,255,0.14)',
                boxShadow: size === 'lg' ? `0 8px 24px ${accent}30` : 'none',
                color: 'white',
            }}
        >
            {showImage ? (
                <img
                    src={photoUrl}
                    alt={name}
                    loading="lazy"
                    onError={() => setFailed(true)}
                    className="w-full h-full object-cover object-top"
                />
            ) : (
                <span>{getInitials(name)}</span>
            )}
        </div>
    )
}

function PersonColumn({
    eyebrow,
    accent,
    list,
    photos,
    mode,
    delayOffset,
    reduceMotion,
}: {
    eyebrow: string
    accent: string
    list: PersonStat[]
    photos: ReadonlyMap<string, string | null>
    mode: SortMode
    delayOffset: number
    reduceMotion: boolean | null
}) {
    if (list.length === 0) return null
    const top = list[0]
    const maxVal = Math.max(mode === 'titles' ? top.titleCount : top.totalHours, 1)

    return (
        <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: delayOffset }}
            className="relative overflow-hidden flex flex-col"
            style={{
                borderRadius: '32px',
                padding: '32px',
                background: 'linear-gradient(160deg, rgba(15,15,30,0.9), rgba(10,10,20,0.95))',
                border: '1px solid rgba(255,255,255,0.08)',
                boxShadow: '0 12px 48px rgba(0,0,0,0.4)',
            }}
        >
            <div
                className="pointer-events-none absolute -top-20 -right-20 w-52 h-52 rounded-full opacity-15 blur-3xl"
                style={{ background: accent }}
            />

            <div className="relative z-10 mb-6 flex items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                    <div
                        style={{
                            fontFamily: '"Inter", monospace',
                            fontSize: '11px',
                            fontWeight: 700,
                            letterSpacing: '0.25em',
                            textTransform: 'uppercase',
                            color: accent,
                            marginBottom: '10px',
                        }}
                    >
                        {eyebrow}
                    </div>
                    <div
                        className="truncate"
                        style={{
                            fontFamily: '"Inter", sans-serif',
                            fontSize: 'clamp(24px, 3.2vw, 34px)',
                            fontWeight: 700,
                            color: 'white',
                            letterSpacing: '-0.03em',
                            lineHeight: 1.1,
                        }}
                    >
                        {top.name}
                    </div>
                    <div
                        style={{
                            fontFamily: '"Inter", monospace',
                            fontSize: '11px',
                            fontWeight: 600,
                            color: 'rgba(255,255,255,0.6)',
                            letterSpacing: '0.1em',
                            textTransform: 'uppercase',
                            marginTop: '6px',
                        }}
                    >
                        {top.titleCount} {top.titleCount === 1 ? 'title' : 'titles'} · {top.totalHours}h watched
                    </div>
                </div>
                <PersonAvatar
                    key={`${top.name}:${photos.get(top.name.toLowerCase()) ?? ''}`}
                    name={top.name}
                    photoUrl={photos.get(top.name.toLowerCase())}
                    accent={accent}
                    size="lg"
                />
            </div>

            <div className="relative z-10 space-y-4">
                {list.slice(0, 5).map((person, i) => {
                    const isFirst = i === 0
                    const val = mode === 'titles' ? person.titleCount : person.totalHours
                    const barWidth = Math.max(8, Math.round((val / maxVal) * 100))
                    return (
                        <motion.div
                            key={person.name}
                            initial={reduceMotion ? false : { opacity: 0, x: -16 }}
                            whileInView={{ opacity: 1, x: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: i * 0.05 }}
                            className="space-y-2"
                        >
                            <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <span
                                        style={{
                                            fontFamily: '"Inter", monospace',
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            color: isFirst ? accent : 'rgba(255,255,255,0.4)',
                                            width: '20px',
                                        }}
                                    >
                                        #{i + 1}
                                    </span>
                                    <PersonAvatar
                                        key={`${person.name}:${photos.get(person.name.toLowerCase()) ?? ''}`}
                                        name={person.name}
                                        photoUrl={photos.get(person.name.toLowerCase())}
                                        accent={accent}
                                        size="sm"
                                    />
                                    <span
                                        className="truncate"
                                        style={{
                                            fontFamily: '"Inter", sans-serif',
                                            fontSize: '15px',
                                            fontWeight: 700,
                                            color: isFirst ? 'white' : 'rgba(255,255,255,0.85)',
                                        }}
                                    >
                                        {person.name}
                                    </span>
                                </div>
                                <div
                                    className="shrink-0 tabular-nums"
                                    style={{
                                        fontFamily: '"Inter", monospace',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        color: isFirst ? 'white' : 'rgba(255,255,255,0.65)',
                                    }}
                                >
                                    {mode === 'titles'
                                        ? `${person.titleCount} ${person.titleCount === 1 ? 'title' : 'titles'} · ${person.totalHours}h`
                                        : `${person.totalHours}h · ${person.titleCount} ${person.titleCount === 1 ? 'title' : 'titles'}`}
                                </div>
                            </div>

                            <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                                <motion.div
                                    initial={reduceMotion ? false : { width: 0 }}
                                    whileInView={{ width: `${barWidth}%` }}
                                    viewport={{ once: true }}
                                    transition={{ duration: 0.85, delay: i * 0.05, ease: [0.23, 1, 0.32, 1] }}
                                    className="h-full rounded-full"
                                    style={{
                                        background: isFirst ? accent : `${accent}99`,
                                        boxShadow: isFirst ? `0 0 12px ${accent}66` : 'none',
                                    }}
                                />
                            </div>

                            {person.titles.length > 0 && (
                                <div className="flex items-center gap-2 pt-0.5">
                                    <div className="flex -space-x-1.5 shrink-0">
                                        {person.titles.slice(0, 3).map(t => (
                                            <div
                                                key={t.itemId}
                                                className="w-5 h-7 rounded overflow-hidden border border-white/15 bg-white/5"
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
                                    <span
                                        className="truncate"
                                        style={{
                                            fontFamily: '"Inter", sans-serif',
                                            fontSize: '11px',
                                            color: 'rgba(255,255,255,0.45)',
                                        }}
                                    >
                                        {person.titles.slice(0, 3).map(t => t.name).join(' · ')}
                                    </span>
                                </div>
                            )}
                        </motion.div>
                    )
                })}
            </div>
        </motion.div>
    )
}

export function ReplayCastAndCrew({ data }: ReplayCastAndCrewProps) {
    const reduceMotion = useReducedMotion()
    const [mode, setMode] = useState<SortMode>('titles')

    const actors = useMemo(
        () => (mode === 'titles' ? (data.topActors || []) : (data.topActorsByHours || data.topActors || [])),
        [mode, data.topActors, data.topActorsByHours]
    )
    const directors = useMemo(
        () => (mode === 'titles' ? (data.topDirectors || []) : (data.topDirectorsByHours || data.topDirectors || [])),
        [mode, data.topDirectors, data.topDirectorsByHours]
    )

    const visibleNames = useMemo(
        () => [...actors.slice(0, 5), ...directors.slice(0, 5)].map(p => p.name),
        [actors, directors]
    )
    const photos = usePersonPhotos(visibleNames)

    if (actors.length === 0 && directors.length === 0) return null

    const hasBoth = actors.length > 0 && directors.length > 0

    return (
        <section className="min-h-screen w-full flex flex-col items-center justify-center py-24 px-6 relative">
            <div className="container max-w-5xl">
                <motion.div
                    initial={reduceMotion ? false : { opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-100px' }}
                    className="mb-12 text-center"
                >
                    <h2 className="text-5xl md:text-7xl font-bold text-white tracking-[-0.04em] leading-tight">
                        Cast & Crew
                    </h2>
                    <p className="text-white/70 font-bold mt-2 uppercase text-sm">
                        The faces & filmmakers you spent the most time with
                    </p>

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
                </motion.div>

                <div className={hasBoth ? 'grid grid-cols-1 md:grid-cols-2 gap-6' : 'max-w-2xl mx-auto'}>
                    <PersonColumn
                        eyebrow="Most Watched Actors"
                        accent="#818cf8"
                        list={actors}
                        photos={photos}
                        mode={mode}
                        delayOffset={0}
                        reduceMotion={reduceMotion}
                    />
                    <PersonColumn
                        eyebrow="Most Watched Directors"
                        accent="#f472b6"
                        list={directors}
                        photos={photos}
                        mode={mode}
                        delayOffset={0.1}
                        reduceMotion={reduceMotion}
                    />
                </div>
            </div>
        </section>
    )
}
