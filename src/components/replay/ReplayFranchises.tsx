import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ReplayData } from '@/types/ReplayTypes'
import { Poster } from '@/components/common/Poster'

interface ReplayFranchisesProps {
    data: ReplayData
}

function FranchiseLogo({ itemId, name }: { itemId?: string; name: string }) {
    const [hidden, setHidden] = useState(false)
    const tt = itemId?.match(/^tt\d+$/i)?.[0]
    if (!tt || hidden) return null
    return (
        <img
            src={`https://images.metahub.space/logo/medium/${tt}/img`}
            alt={name}
            loading="lazy"
            onError={() => setHidden(true)}
            className="h-9 max-w-[120px] object-contain object-right shrink-0 opacity-90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]"
        />
    )
}

export function ReplayFranchises({ data }: ReplayFranchisesProps) {
    const reduceMotion = useReducedMotion()
    const franchises = data.topFranchises || []
    if (franchises.length === 0) return null

    const top = franchises[0]
    const maxHours = Math.max(...franchises.map(f => f.totalHours), 1)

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
                        Top Universes
                    </h2>
                    <p className="text-white/70 font-bold mt-2 uppercase text-sm">
                        The franchises you kept returning to · led by {top.name}
                    </p>
                </motion.div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {franchises.map((f, i) => {
                        const isLead = i === 0
                        const barWidth = Math.max(10, Math.round((f.totalHours / maxHours) * 100))
                        return (
                            <motion.div
                                key={f.name}
                                initial={reduceMotion ? false : { opacity: 0, y: 24 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true }}
                                transition={{ duration: 0.7, delay: i * 0.08 }}
                                className={`relative overflow-hidden flex flex-col justify-between ${isLead && franchises.length > 2 ? 'md:col-span-2 lg:col-span-1' : ''}`}
                                style={{
                                    borderRadius: '32px',
                                    padding: '28px',
                                    background: 'linear-gradient(160deg, rgba(15,15,30,0.9), rgba(10,10,20,0.95))',
                                    border: isLead ? `1px solid ${f.color}55` : '1px solid rgba(255,255,255,0.08)',
                                    boxShadow: '0 12px 48px rgba(0,0,0,0.4)',
                                }}
                            >
                                <div
                                    className="pointer-events-none absolute -top-16 -right-16 w-44 h-44 rounded-full opacity-20 blur-3xl"
                                    style={{ background: f.color }}
                                />

                                <div className="relative z-10">
                                    <div className="flex items-center justify-between gap-2 mb-4">
                                        <span
                                            style={{
                                                fontFamily: '"Inter", monospace',
                                                fontSize: '11px',
                                                fontWeight: 700,
                                                letterSpacing: '0.2em',
                                                textTransform: 'uppercase',
                                                color: f.color,
                                            }}
                                        >
                                            #{i + 1} Universe
                                        </span>
                                        <span
                                            style={{
                                                fontFamily: '"Inter", monospace',
                                                fontSize: '11px',
                                                fontWeight: 700,
                                                color: 'rgba(255,255,255,0.6)',
                                            }}
                                        >
                                            {f.totalHours}h
                                        </span>
                                    </div>

                                    <div
                                        style={{
                                            fontFamily: '"Inter", sans-serif',
                                            fontSize: '26px',
                                            fontWeight: 700,
                                            color: 'white',
                                            letterSpacing: '-0.03em',
                                            lineHeight: 1.1,
                                            marginBottom: '6px',
                                        }}
                                    >
                                        {f.name}
                                    </div>

                                    <div
                                        style={{
                                            fontFamily: '"Inter", monospace',
                                            fontSize: '11px',
                                            fontWeight: 600,
                                            color: 'rgba(255,255,255,0.55)',
                                            letterSpacing: '0.1em',
                                            textTransform: 'uppercase',
                                            marginBottom: '20px',
                                        }}
                                    >
                                        {f.titleCount} {f.titleCount === 1 ? 'title' : 'titles'} · {f.playCount} {f.playCount === 1 ? 'play' : 'plays'}
                                    </div>

                                    {f.titles.length > 0 && (
                                        <div className="flex items-center justify-between gap-3 mb-5">
                                            <div className="flex -space-x-3 shrink-0">
                                                {f.titles.slice(0, 4).map((t, idx) => (
                                                    <div
                                                        key={t.itemId}
                                                        className="w-12 h-18 rounded-xl overflow-hidden border-2 border-[#0e0e1c] shadow-lg bg-white/5"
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
                                            <FranchiseLogo key={f.titles[0]?.itemId} itemId={f.titles[0]?.itemId} name={f.name} />
                                        </div>
                                    )}
                                </div>

                                <div className="relative z-10 h-2 bg-white/5 rounded-full overflow-hidden">
                                    <motion.div
                                        initial={reduceMotion ? false : { width: 0 }}
                                        whileInView={{ width: `${barWidth}%` }}
                                        viewport={{ once: true }}
                                        transition={{ duration: 0.9, delay: i * 0.06, ease: [0.23, 1, 0.32, 1] }}
                                        className="h-full rounded-full"
                                        style={{ background: f.color }}
                                    />
                                </div>
                            </motion.div>
                        )
                    })}
                </div>
            </div>
        </section>
    )
}
