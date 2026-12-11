import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate'
import type {
    GenreStat,
    ReplayData,
    RankedTitle,
    Milestone,
    PersonStat,
    FranchiseStat,
    DecadeStat,
    WatchingEra,
    RatingProfile,
    FormatSplit,
    BiggestDayStat,
    ReplayBookends,
} from '@/types/ReplayTypes'

export const SHARE_CODEC_VERSION = 8
export const SHARE_FRAGMENT_SEGMENT = 'v8'

export const MILESTONE_TEMPLATES: ReadonlyArray<Omit<Milestone, 'value' | 'unlocked'>> = [
    { id: 'titles-50', icon: '🎬', title: 'Cineplex Pass', description: 'Watched 50 unique titles', threshold: 50 },
    { id: 'titles-100', icon: '🏅', title: 'Century Club', description: 'Watched 100 unique titles', threshold: 100 },
    { id: 'titles-250', icon: '🏆', title: 'Quarter Thousand', description: 'Watched 250 unique titles', threshold: 250 },
    { id: 'titles-500', icon: '👑', title: 'Half Millennium', description: 'Watched 500 unique titles', threshold: 500 },
    { id: 'hours-100', icon: '⏱️', title: 'Centurion', description: 'Streamed 100+ hours', threshold: 100 },
    { id: 'hours-500', icon: '🔥', title: 'Dedicated Viewer', description: 'Streamed 500+ hours', threshold: 500 },
    { id: 'hours-1000', icon: '💎', title: 'Legendary Status', description: 'Streamed 1,000+ hours', threshold: 1000 },
    { id: 'streak-7', icon: '📅', title: 'Week Warrior', description: 'Binge streak of 7+ days', threshold: 7 },
    { id: 'streak-14', icon: '🎯', title: 'Fortnight Force', description: 'Binge streak of 14+ days', threshold: 14 },
    { id: 'streak-30', icon: '⚡', title: 'Monthly Marathon', description: 'Binge streak of 30+ days', threshold: 30 },
    { id: 'genres-5', icon: '🔍', title: 'Genre Explorer', description: 'Watched across 5+ categories', threshold: 5 },
    { id: 'discoveries-25', icon: '🔍', title: 'Trailblazer', description: 'Discovered 25+ new titles', threshold: 25 },
]

// v6 was positional over this list minus genres-5; v6 encoders always emitted all 12.
const V5_TEMPLATES = MILESTONE_TEMPLATES.filter(t => t.id !== 'genres-5')

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const HEX_COLOR = /^#[0-9a-f]{3,8}$/i

const ttDigits = (id: string | undefined): string | null => id?.match(/^tt(\d+)$/)?.[1] ?? null
const metahubPoster = (digits: string) => `https://live.metahub.space/poster/small/tt${digits}/img`

function toBase64Url(bytes: Uint8Array): string {
    let binary = ''
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
}

function fromBase64Url(token: string): Uint8Array {
    const bin = atob(token.replace(/-/g, '+').replace(/_/g, '/'))
    return Uint8Array.from(bin, c => c.charCodeAt(0))
}

/** v8 carries no account name, connection id, base URL or non-IMDb item id. */
export function encodeReplayShare(data: ReplayData): string {
    const titlePool: Array<[string | null, string, number]> = []
    const titleIdx = new Map<string, number>()
    const idxOf = (t: RankedTitle | undefined | null) => {
        if (!t || !t.itemId) return -1
        const known = titleIdx.get(t.itemId)
        if (known !== undefined) return known
        const idx = titlePool.length
        titlePool.push([ttDigits(t.itemId), t.name, t.type === 'series' ? 1 : 0])
        titleIdx.set(t.itemId, idx)
        return idx
    }
    const encodePeople = (list: PersonStat[] | undefined) =>
        (list || []).slice(0, 6).map(p => [
            p.name,
            p.titleCount,
            Math.round(p.totalHours * 10) / 10,
            (p.titles || []).slice(0, 3).map(idxOf).filter(i => i !== -1),
        ])
    const yoy = data.yearOverYear
    const v8Extra = [
        encodePeople(data.topActors),
        encodePeople(data.topActorsByHours),
        encodePeople(data.topDirectors),
        encodePeople(data.topDirectorsByHours),
        (data.topFranchises || []).slice(0, 6).map(f => [
            f.name,
            f.titleCount,
            f.playCount,
            Math.round(f.totalHours * 10) / 10,
            f.color,
            (f.titles || []).slice(0, 4).map(idxOf).filter(i => i !== -1),
        ]),
        (data.decadeDistribution || []).map(d => [d.decade, d.titleCount, Math.round(d.percentage)]),
        data.oldestTitle ? [idxOf(data.oldestTitle.title), data.oldestTitle.year] : null,
        data.newestTitle ? [idxOf(data.newestTitle.title), data.newestTitle.year] : null,
        (data.watchingEras || []).map(e => [
            e.label,
            e.months,
            e.topGenre,
            e.genreColor,
            idxOf(e.topTitle),
            Math.round(e.totalHours * 10) / 10,
            e.titleCount,
        ]),
        data.ratingProfile ? [
            data.ratingProfile.avgRating,
            data.ratingProfile.ratedCount,
            data.ratingProfile.label,
            data.ratingProfile.highestRated ? [idxOf(data.ratingProfile.highestRated.title), data.ratingProfile.highestRated.rating] : null,
            data.ratingProfile.guiltyPleasure ? [idxOf(data.ratingProfile.guiltyPleasure.title), data.ratingProfile.guiltyPleasure.rating] : null,
        ] : null,
        data.formatSplit ? [
            data.formatSplit.movieCount,
            data.formatSplit.seriesCount,
            data.formatSplit.moviePlays,
            data.formatSplit.seriesPlays,
            Math.round(data.formatSplit.movieHours * 10) / 10,
            Math.round(data.formatSplit.seriesHours * 10) / 10,
        ] : null,
        data.biggestDay ? [
            data.biggestDay.date,
            Math.round(data.biggestDay.hours * 10) / 10,
            data.biggestDay.playCount,
            (data.biggestDay.titles || []).slice(0, 4).map(idxOf).filter(i => i !== -1),
            (data.biggestDay.entries || []).slice(0, 60).flatMap(e => {
                const idx = idxOf(e.title)
                return idx === -1 ? [] : [[idx, e.minuteOfDay, e.season ?? null, e.episode ?? null, e.minutes]]
            }),
        ] : null,
        data.bookends ? [
            idxOf(data.bookends.first.title),
            data.bookends.first.date,
            idxOf(data.bookends.last.title),
            data.bookends.last.date,
        ] : null,
        (data.topGenresByHours || []).slice(0, 10).map(g => [g.genre, g.count, Math.round(g.percentage), g.color, Math.round((g.hours ?? 0) * 10) / 10]),
    ]
    const payload = [
        SHARE_CODEC_VERSION,
        data.year,
        data.totalTitles,
        Math.round(data.totalHours),
        data.totalGenres,
        data.longestStreak,
        Math.round(data.avgTitlesPerMonth),
        Math.round(data.discoveryPercentage),
        data.totalUniqueDiscoveries,
        data.persona,
        data.personaDescription,
        titlePool,
        data.topTitles.slice(0, 10).map(t => [idxOf(t), Math.round(t.totalHours), t.watchCount]),
        (data.discoveries || []).slice(0, 10).map(idxOf),
        (data.marathonTitles || []).slice(0, 10).map(idxOf),
        (data.hiddenGems || []).slice(0, 10).map(idxOf),
        data.topGenres.slice(0, 10).map(g => [g.genre, g.count, Math.round(g.percentage), g.color, Math.round((g.hours ?? 0) * 10) / 10]),
        (data.heroPosterArt || []).slice(0, 24).map(url => url?.match(/tt(\d+)/)?.[1]).filter(Boolean),
        data.monthlyBreakdown.map(m => [
            m.totalTitles,
            Math.round(m.totalHours),
            (m.top3Titles || []).map(idxOf).filter(idx => idx !== -1),
            m.isHighActivity ? 1 : 0,
        ]),
        data.milestones.map(m => [m.id, m.unlocked ? 1 : 0, Math.round(m.value)]),
        data.hourlyDistribution.map(h => [Math.round(h.percentage), h.count]),
        data.dailyDistribution.map(d => [Math.round(d.percentage), Math.round(d.count), Math.round(d.hours)]),
        yoy ? [
            yoy.prevYear, yoy.currentYear, yoy.titlesDelta, Math.round(yoy.hoursDelta), Math.round(yoy.loyaltyDelta),
            yoy.streakDelta, yoy.prevTitles, Math.round(yoy.prevHours), yoy.currentTitles, Math.round(yoy.currentHours),
        ] : null,
        data.peakHour,
        data.peakDay,
        v8Extra,
    ]
    return toBase64Url(deflateSync(strToU8(JSON.stringify(payload)), { level: 9 }))
}

export function buildReplayShareUrl(origin: string, data: ReplayData): string {
    return `${origin}/replay/share/${SHARE_FRAGMENT_SEGMENT}#${encodeReplayShare(data)}`
}

/** Fragment links (v7/v8) keep the token out of server logs and referrers; old path tokens still decode. */
export function shareTokenFromLocation(pathToken: string | undefined, hash: string): string | null {
    if (pathToken === SHARE_FRAGMENT_SEGMENT || pathToken === 'v7') return hash.replace(/^#/, '') || null
    return pathToken || null
}

/** Removes the bookmark ?id= from a share page URL; null when there is nothing to strip. */
export function stripShareIdParam(href: string): string | null {
    const url = new URL(href)
    if (!url.searchParams.has('id')) return null
    url.searchParams.delete('id')
    return url.toString()
}

export interface DecodedReplayShare {
    data: ReplayData
    userName?: string
}

type Row = unknown[]

export function decodeReplayShare(token: string): DecodedReplayShare | null {
    try {
        const json = strFromU8(inflateSync(fromBase64Url(token)))
        if (!json) return null
        const payload = JSON.parse(json)
        if (!Array.isArray(payload)) return null
        const version = payload[0]
        if (version === 8 || version === 7) return decodeV7OrV8(payload)
        if (version === 5 || version === 6) return decodeLegacy(payload, version === 6)
        return null
    } catch {
        return null
    }
}

// Legacy pools stored any id with a stripped tt prefix; only real IMDb digits ever reach metahub.
function buildPool(tp: unknown): RankedTitle[] {
    return ((tp || []) as Row[]).map((arr, idx) => {
        const raw = arr[0]
        const digits = typeof raw === 'string' && /^\d+$/.test(raw) ? raw : null
        const id = digits ? `tt${digits}` : `share:${idx}`
        return {
            itemId: id,
            name: String(arr[1] ?? ''),
            type: arr[2] === 1 ? 'series' : 'movie',
            poster: digits ? metahubPoster(digits) : '',
            id,
            uniqueItemId: id,
            watchCount: 0,
            totalHours: 0,
            rank: 0,
        }
    })
}

function decodeGenres(raw: unknown): GenreStat[] {
    return ((Array.isArray(raw) ? raw : []) as Row[]).map(arr => ({
        genre: String(arr[0] ?? ''),
        count: arr[1] as number,
        percentage: arr[2] as number,
        color: typeof arr[3] === 'string' && HEX_COLOR.test(arr[3]) ? arr[3] : '#6366f1',
        ...(typeof arr[4] === 'number' ? { hours: arr[4] } : {}),
    }))
}

function common(pool: RankedTitle[], o: {
    y: unknown; tt: unknown; th: unknown; tg: unknown; ls: unknown; apm: unknown; dp: unknown; tud: unknown; pers: unknown; pd: unknown
    t: unknown; ds: unknown; mt: unknown; hg: unknown; g: unknown; hpa: unknown; mb: unknown; hd: unknown; dd: unknown; yoy: unknown; ph: unknown; pdb: unknown
    full: boolean
}): Omit<ReplayData, 'milestones'> {
    const y = o.y as ReplayData['year']
    const pick = (idx: unknown) => pool[idx as number]
    const yoy = o.yoy as Row | null
    return {
        year: y,
        totalTitles: o.tt as number,
        totalHours: o.th as number,
        totalGenres: o.tg as number,
        longestStreak: o.ls as number,
        avgTitlesPerMonth: o.apm as number,
        topTitles: ((o.t || []) as Row[]).map((arr, i) => {
            const base = pick(arr[0])
            return base ? { ...base, totalHours: arr[1] as number, watchCount: o.full ? arr[2] as number : 0, rank: i + 1 } : null
        }).filter((t): t is RankedTitle => !!t),
        topGenres: decodeGenres(o.g),
        monthlyBreakdown: ((o.mb || []) as Row[]).map((arr, i) => {
            const year = typeof y === 'number' ? y : Number(String(y).split('-')[0]) || new Date().getFullYear()
            const mTitles = ((arr[2] || []) as unknown[]).map((idx, r) => {
                const base = pick(idx)
                return base ? { ...base, rank: r + 1 } : null
            }).filter((t): t is RankedTitle => !!t)
            return {
                month: MONTH_NAMES[i] || 'Unknown',
                monthKey: `${year}-${String(i + 1).padStart(2, '0')}`,
                totalTitles: arr[0] as number,
                totalHours: arr[1] as number,
                topTitle: mTitles[0],
                top3Titles: mTitles,
                isHighActivity: arr[3] === 1,
            }
        }),
        discoveries: ((o.ds || []) as unknown[]).map(pick).filter(Boolean),
        marathonTitles: ((o.mt || []) as unknown[]).map(pick).filter(Boolean),
        hiddenGems: ((o.hg || []) as unknown[]).map(pick).filter(Boolean),
        availableYears: [],
        availableMonths: [],
        heroPosterArt: ((o.hpa || []) as unknown[])
            .filter((id): id is string => typeof id === 'string' && /^\d+$/.test(id))
            .map(metahubPoster),
        persona: (o.pers as string) ?? '',
        personaDescription: (o.pd as string) ?? '',
        hourlyDistribution: ((o.hd || []) as Array<Row | number>).map((item, h) => ({
            hour: h,
            percentage: o.full ? (item as Row)[0] as number : item as number,
            count: o.full ? (item as Row)[1] as number : 0,
        })),
        dailyDistribution: ((o.dd || []) as Array<Row | number>).map((item, d) => ({
            day: d,
            dayName: DAY_NAMES[d],
            percentage: o.full ? (item as Row)[0] as number : item as number,
            count: o.full ? (item as Row)[1] as number : 0,
            hours: o.full ? (item as Row)[2] as number : 0,
        })),
        yearOverYear: yoy ? {
            prevYear: yoy[0] as number,
            currentYear: yoy[1] as number,
            titlesDelta: yoy[2] as number,
            hoursDelta: yoy[3] as number,
            loyaltyDelta: yoy[4] as number,
            streakDelta: yoy[5] as number,
            prevTitles: o.full ? yoy[6] as number : 0,
            prevHours: o.full ? yoy[7] as number : 0,
            currentTitles: o.full ? yoy[8] as number : 0,
            currentHours: o.full ? yoy[9] as number : 0,
        } : null,
        peakHour: (o.ph as number) ?? 0,
        peakDay: (o.pdb as string) ?? '',
        discoveryPercentage: (o.dp as number) ?? 0,
        totalUniqueDiscoveries: (o.tud as number) ?? 0,
    }
}

function decodeV8Extra(pool: RankedTitle[], extra: unknown): Partial<ReplayData> {
    if (!Array.isArray(extra)) return {}
    const pick = (idx: unknown): RankedTitle | undefined =>
        typeof idx === 'number' && idx >= 0 ? pool[idx] : undefined
    const pickList = (raw: unknown): RankedTitle[] =>
        Array.isArray(raw) ? raw.map(pick).filter((t): t is RankedTitle => !!t) : []
    const decodePeople = (raw: unknown): PersonStat[] =>
        Array.isArray(raw)
            ? (raw as Row[]).map(r => ({
                name: String(r[0] ?? ''),
                titleCount: Number(r[1] ?? 0),
                totalHours: Number(r[2] ?? 0),
                titles: pickList(r[3]),
            })).filter(p => p.name)
            : []

    const [
        rawActors,
        rawActorsByHours,
        rawDirectors,
        rawDirectorsByHours,
        rawFranchises,
        rawDecades,
        rawOldest,
        rawNewest,
        rawEras,
        rawRating,
        rawFormat,
        rawBiggestDay,
        rawBookends,
        rawGenresByHours,
    ] = extra

    const topFranchises: FranchiseStat[] = Array.isArray(rawFranchises)
        ? (rawFranchises as Row[]).map(r => ({
            name: String(r[0] ?? ''),
            titleCount: Number(r[1] ?? 0),
            playCount: Number(r[2] ?? 0),
            totalHours: Number(r[3] ?? 0),
            color: typeof r[4] === 'string' && HEX_COLOR.test(r[4]) ? r[4] : '#6366f1',
            titles: pickList(r[5]),
        })).filter(f => f.name)
        : []

    const decadeDistribution: DecadeStat[] = Array.isArray(rawDecades)
        ? (rawDecades as Row[]).map(r => {
            const decade = Number(r[0] ?? 0)
            return {
                decade,
                label: `${decade}s`,
                titleCount: Number(r[1] ?? 0),
                percentage: Number(r[2] ?? 0),
            }
        }).filter(d => d.decade >= 1880)
        : []

    const decodeYearTitle = (raw: unknown): { title: RankedTitle; year: number } | null => {
        if (!Array.isArray(raw)) return null
        const title = pick(raw[0])
        const year = Number(raw[1])
        return title && Number.isFinite(year) ? { title, year } : null
    }

    const watchingEras: WatchingEra[] = Array.isArray(rawEras)
        ? (rawEras as Row[]).map(r => ({
            label: String(r[0] ?? ''),
            months: String(r[1] ?? ''),
            topGenre: String(r[2] ?? 'Mixed'),
            genreColor: typeof r[3] === 'string' && HEX_COLOR.test(r[3]) ? r[3] : '#818cf8',
            topTitle: pick(r[4]),
            totalHours: Number(r[5] ?? 0),
            titleCount: Number(r[6] ?? 0),
        })).filter(e => e.label)
        : []

    let ratingProfile: RatingProfile | null = null
    if (Array.isArray(rawRating)) {
        const hi = Array.isArray(rawRating[3]) ? { title: pick(rawRating[3][0]), rating: Number(rawRating[3][1]) } : null
        const gp = Array.isArray(rawRating[4]) ? { title: pick(rawRating[4][0]), rating: Number(rawRating[4][1]) } : null
        ratingProfile = {
            avgRating: Number(rawRating[0] ?? 0),
            ratedCount: Number(rawRating[1] ?? 0),
            label: String(rawRating[2] ?? ''),
            highestRated: hi?.title && Number.isFinite(hi.rating) ? { title: hi.title, rating: hi.rating } : undefined,
            guiltyPleasure: gp?.title && Number.isFinite(gp.rating) ? { title: gp.title, rating: gp.rating } : undefined,
        }
    }

    const formatSplit: FormatSplit | undefined = Array.isArray(rawFormat)
        ? {
            movieCount: Number(rawFormat[0] ?? 0),
            seriesCount: Number(rawFormat[1] ?? 0),
            moviePlays: Number(rawFormat[2] ?? 0),
            seriesPlays: Number(rawFormat[3] ?? 0),
            movieHours: Number(rawFormat[4] ?? 0),
            seriesHours: Number(rawFormat[5] ?? 0),
        }
        : undefined

    const biggestDay: BiggestDayStat | null = Array.isArray(rawBiggestDay)
        ? {
            date: String(rawBiggestDay[0] ?? ''),
            hours: Number(rawBiggestDay[1] ?? 0),
            playCount: Number(rawBiggestDay[2] ?? 0),
            titles: pickList(rawBiggestDay[3]),
            ...(Array.isArray(rawBiggestDay[4]) && rawBiggestDay[4].length > 0
                ? {
                    entries: (rawBiggestDay[4] as Row[]).flatMap(r => {
                        const title = pick(r[0])
                        if (!title) return []
                        return [{
                            title,
                            minuteOfDay: Number(r[1] ?? 0),
                            ...(typeof r[2] === 'number' ? { season: r[2] } : {}),
                            ...(typeof r[3] === 'number' ? { episode: r[3] } : {}),
                            minutes: Number(r[4] ?? 0),
                        }]
                    }),
                }
                : {}),
        }
        : null

    let bookends: ReplayBookends | null = null
    if (Array.isArray(rawBookends)) {
        const firstTitle = pick(rawBookends[0])
        const lastTitle = pick(rawBookends[2])
        if (firstTitle && lastTitle) {
            bookends = {
                first: { title: firstTitle, date: String(rawBookends[1] ?? '') },
                last: { title: lastTitle, date: String(rawBookends[3] ?? '') },
            }
        }
    }

    return {
        topActors: decodePeople(rawActors),
        topActorsByHours: decodePeople(rawActorsByHours),
        topDirectors: decodePeople(rawDirectors),
        topDirectorsByHours: decodePeople(rawDirectorsByHours),
        ...(Array.isArray(rawGenresByHours) && rawGenresByHours.length > 0
            ? { topGenresByHours: decodeGenres(rawGenresByHours) }
            : {}),
        topFranchises,
        decadeDistribution,
        oldestTitle: decodeYearTitle(rawOldest),
        newestTitle: decodeYearTitle(rawNewest),
        watchingEras,
        ratingProfile,
        formatSplit,
        biggestDay,
        bookends,
    }
}

function decodeV7OrV8(p: Row): DecodedReplayShare {
    const [, y, tt, th, tg, ls, apm, dp, tud, pers, pd, tp, t, ds, mt, hg, g, hpa, mb, m, hd, dd, yoy, ph, pdb, extra] = p
    const pool = buildPool(tp)
    const byId = new Map(((m || []) as Row[]).map(row => [String(row[0]), row]))
    const milestones = MILESTONE_TEMPLATES.map(tmpl => {
        const row = byId.get(tmpl.id)
        return { ...tmpl, unlocked: row?.[1] === 1, value: (row?.[2] as number) ?? 0 }
    })
    const rest = common(pool, { y, tt, th, tg, ls, apm, dp, tud, pers, pd, t, ds, mt, hg, g, hpa, mb, hd, dd, yoy, ph, pdb, full: true })
    const v8Fields = decodeV8Extra(pool, extra)
    return { data: { ...rest, ...v8Fields, milestones } }
}

function decodeLegacy(p: Row, isV6: boolean): DecodedReplayShare {
    const [, y, u, tt, th, tg, ls, apm, dp, tud, pers, pd, tp, t, ds, mt, hg, g, hpa, mb, m, hd, dd, yoy, ph, pdb] = p
    const pool = buildPool(tp)
    const milestones = isV6
        ? MILESTONE_TEMPLATES.map((tmpl, i) => {
            const row = ((m || []) as Row[])[i]
            return { ...tmpl, unlocked: row?.[0] === 1, value: (row?.[1] as number) ?? 0 }
        })
        : V5_TEMPLATES.map(tmpl => ({ ...tmpl, unlocked: ((m || []) as unknown[]).includes(tmpl.id), value: 0 }))
    const rest = common(pool, { y, tt, th, tg, ls, apm, dp, tud, pers, pd, t, ds, mt, hg, g, hpa, mb, hd, dd, yoy, ph, pdb, full: isV6 })
    return { data: { ...rest, milestones }, userName: typeof u === 'string' ? u : undefined }
}
