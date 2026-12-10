import { useEffect, useState, useCallback } from 'react'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { ChevronLeft, ChevronRight } from 'lucide-react'

export interface ReplayStorySlide {
    id: string
    label: string
    content: React.ReactNode
}

interface ReplayStoryDeckProps {
    slides: ReplayStorySlide[]
    onExitStory?: () => void
}

export function ReplayStoryDeck({ slides, onExitStory }: ReplayStoryDeckProps) {
    const reduceMotion = useReducedMotion()
    const [index, setIndex] = useState(0)
    const [direction, setDirection] = useState(1)

    const safeIndex = Math.min(index, Math.max(0, slides.length - 1))
    const current = slides[safeIndex]

    const goTo = useCallback((nextIndex: number) => {
        if (nextIndex < 0 || nextIndex >= slides.length) return
        setDirection(nextIndex >= safeIndex ? 1 : -1)
        setIndex(nextIndex)
    }, [safeIndex, slides.length])

    const goNext = useCallback(() => {
        if (safeIndex < slides.length - 1) goTo(safeIndex + 1)
    }, [safeIndex, slides.length, goTo])

    const goPrev = useCallback(() => {
        if (safeIndex > 0) goTo(safeIndex - 1)
    }, [safeIndex, goTo])

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
            if (e.key === 'ArrowRight' || e.key === 'PageDown') {
                e.preventDefault()
                goNext()
            } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
                e.preventDefault()
                goPrev()
            } else if (e.key === 'Escape' && onExitStory) {
                e.preventDefault()
                onExitStory()
            }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [goNext, goPrev, onExitStory])

    if (!current) return null

    return (
        <div className="relative h-[100dvh] w-full flex flex-col overflow-hidden">
            {/* Top segmented progress bar below fixed header */}
            <div
                className="relative z-40 w-full max-w-4xl mx-auto px-4 sm:px-6 shrink-0"
                style={{
                    paddingTop: 'calc(var(--aiom-safe-top, env(safe-area-inset-top, 0px)) + 4.25rem)',
                }}
            >
                <div className="flex items-center gap-1.5" role="tablist" aria-label="Replay story slides">
                    {slides.map((slide, i) => {
                        const isActive = i === safeIndex
                        const isDone = i < safeIndex
                        return (
                            <button
                                key={slide.id}
                                type="button"
                                role="tab"
                                aria-selected={isActive}
                                aria-label={`Slide ${i + 1}: ${slide.label}`}
                                onClick={() => goTo(i)}
                                className="flex-1 py-2 group focus:outline-none"
                            >
                                <div className="h-1 w-full rounded-full bg-white/15 overflow-hidden transition-colors group-hover:bg-white/25">
                                    <div
                                        className="h-full rounded-full transition-all duration-300"
                                        style={{
                                            width: isDone || isActive ? '100%' : '0%',
                                            background: isActive
                                                ? 'linear-gradient(90deg, #818cf8, #f472b6)'
                                                : 'rgba(255,255,255,0.85)',
                                        }}
                                    />
                                </div>
                            </button>
                        )
                    })}
                </div>
            </div>

            {/* Slide viewport */}
            <div className="relative flex-1 min-h-0 overflow-hidden">
                <AnimatePresence mode="wait" initial={false} custom={direction}>
                    <motion.div
                        key={current.id}
                        custom={direction}
                        initial={reduceMotion ? false : { opacity: 0, x: direction > 0 ? 48 : -48, scale: 0.985 }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={reduceMotion ? undefined : { opacity: 0, x: direction > 0 ? -48 : 48, scale: 0.985 }}
                        transition={{ duration: 0.32, ease: [0.23, 1, 0.32, 1] }}
                        className="h-full w-full overflow-y-auto no-scrollbar pb-24"
                    >
                        {current.content}
                    </motion.div>
                </AnimatePresence>

                {/* Desktop edge nav arrows */}
                <button
                    type="button"
                    aria-label="Previous slide"
                    onClick={goPrev}
                    disabled={safeIndex === 0}
                    className="hidden md:flex fixed left-6 top-1/2 -translate-y-1/2 z-40 w-11 h-11 rounded-full bg-white/8 hover:bg-white/15 border border-white/15 backdrop-blur-md items-center justify-center text-white disabled:opacity-20 disabled:pointer-events-none transition-all"
                >
                    <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                    type="button"
                    aria-label="Next slide"
                    onClick={goNext}
                    disabled={safeIndex === slides.length - 1}
                    className="hidden md:flex fixed right-20 top-1/2 -translate-y-1/2 z-40 w-11 h-11 rounded-full bg-white/8 hover:bg-white/15 border border-white/15 backdrop-blur-md items-center justify-center text-white disabled:opacity-20 disabled:pointer-events-none transition-all"
                >
                    <ChevronRight className="w-5 h-5" />
                </button>
            </div>

            {/* Bottom slide bar */}
            <div
                className="fixed bottom-0 inset-x-0 z-40 flex items-center justify-center pointer-events-none"
                style={{
                    paddingBottom: 'calc(var(--aiom-safe-bottom, env(safe-area-inset-bottom, 0px)) + 1rem)',
                }}
            >
                <div className="pointer-events-auto flex items-center gap-3 px-4 py-2 rounded-full bg-[#121220]/90 border border-white/12 backdrop-blur-xl shadow-2xl">
                    <button
                        type="button"
                        aria-label="Previous slide"
                        onClick={goPrev}
                        disabled={safeIndex === 0}
                        className="p-1 text-white/70 hover:text-white disabled:opacity-25 transition-colors"
                    >
                        <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span
                        className="text-xs font-bold uppercase tracking-wider text-white/85 min-w-[120px] text-center"
                        style={{ fontFamily: '"Inter", monospace' }}
                    >
                        {safeIndex + 1} / {slides.length} · {current.label}
                    </span>
                    <button
                        type="button"
                        aria-label="Next slide"
                        onClick={goNext}
                        disabled={safeIndex === slides.length - 1}
                        className="p-1 text-white/70 hover:text-white disabled:opacity-25 transition-colors"
                    >
                        <ChevronRight className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </div>
    )
}
