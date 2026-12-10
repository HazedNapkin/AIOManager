export const GENRE_COLORS: Record<string, string> = {
    Action: '#ef4444',
    'Action & Adventure': '#f97316',
    Adventure: '#f97316',
    Animation: '#eab308',
    Biography: '#14b8a6',
    Comedy: '#22c55e',
    Crime: '#06b6d4',
    Documentary: '#3b82f6',
    Drama: '#8b5cf6',
    Family: '#a855f7',
    Fantasy: '#d946ef',
    'Film-Noir': '#64748b',
    'Game-Show': '#f59e0b',
    History: '#a78bfa',
    Horror: '#dc2626',
    Kids: '#facc15',
    Music: '#ec4899',
    Musical: '#f472b6',
    Mystery: '#7c3aed',
    News: '#38bdf8',
    'Reality-TV': '#fb923c',
    Romance: '#f43f5e',
    'Sci-Fi': '#06b6d4',
    'Sci-Fi & Fantasy': '#38bdf8',
    'Science Fiction': '#06b6d4',
    Short: '#94a3b8',
    Soap: '#e879f9',
    Sport: '#10b981',
    'Talk-Show': '#60a5fa',
    Thriller: '#e11d48',
    'TV Movie': '#94a3b8',
    War: '#b45309',
    'War & Politics': '#b45309',
    Western: '#d97706',
}

const GENRE_COLORS_LOWER: Record<string, string> = Object.fromEntries(
    Object.entries(GENRE_COLORS).map(([k, v]) => [k.toLowerCase(), v])
)

const FALLBACK_PALETTE = [
    '#6366f1',
    '#8b5cf6',
    '#ec4899',
    '#06b6d4',
    '#22c55e',
    '#f97316',
    '#eab308',
    '#3b82f6',
]

export function getGenreColor(genre: string): string {
    const trimmed = genre.trim()
    if (!trimmed) return '#6366f1'
    const direct = GENRE_COLORS[trimmed] ?? GENRE_COLORS_LOWER[trimmed.toLowerCase()]
    if (direct) return direct
    let hash = 0
    for (let i = 0; i < trimmed.length; i++) {
        hash = ((hash << 5) - hash + trimmed.charCodeAt(i)) | 0
    }
    return FALLBACK_PALETTE[Math.abs(hash) % FALLBACK_PALETTE.length]
}
