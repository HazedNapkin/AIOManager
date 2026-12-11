import { ActivityItem } from '@/types/activity'
import {
    ReplayData,
    RankedTitle,
    GenreStat,
    MonthStat,
    Milestone,
    HourlyDistribution,
    DailyDistribution,
    YearOverYearDelta,
    PersonStat,
    FranchiseStat,
    DecadeStat,
    WatchingEra,
    RatingProfile,
    FormatSplit,
    BiggestDayStat,
    BiggestDayEntry,
    ReplayBookends,
} from '@/types/ReplayTypes'
import type { SlimCinemeta } from './cinemeta-slim-store.ts'
import { getCinemetaPosterUrl } from '@/lib/cinemeta-utils'
import { cumulativeWatchKey } from '@/lib/activity-utils'
import { isDatedWatchTimestamp, isPlausibleWatchMs } from './watch-time.ts'
import { partitionReplayHistory } from './replay-history.ts'
import { buildRuntimeIndex, computeWatchHours, hoursRowFromItem, msToHours, type RuntimeIndex } from '@/lib/watch-hours'
import { format } from 'date-fns'
import { localDayKeyOf, localMonthKey } from './local-date-keys.ts'
import { getGenreColor } from './genre-colors.ts'
import { getFranchiseColor, matchFranchise } from './franchises.ts'

/**
 * Hours per row from the shared helper, so Replay agrees with Metrics and Activity. Credit is
 * computed over every row given, then `sumOver` totals just a period, so a year never re-seeds
 * a cumulative counter.
 */
function watchTimeByRow(items: ActivityItem[], runtimes: RuntimeIndex, canonical?: ReadonlyMap<string, string | undefined>) {
    const result = computeWatchHours(items.map(item => hoursRowFromItem(item, cumulativeWatchKey(item, canonical))), runtimes)
    const times = new Map<ActivityItem, number>()
    const estimates = new Map<ActivityItem, number>()
    items.forEach((item, index) => {
        times.set(item, result.rowMs[index])
        estimates.set(item, result.rowEstimatedMs[index])
    })
    const sumOver = (rows: ActivityItem[]) => {
        let totalMs = 0
        let estimatedMs = 0
        for (const row of rows) {
            totalMs += times.get(row) ?? 0
            estimatedMs += estimates.get(row) ?? 0
        }
        return { totalMs, estimatedMs }
    }
    return { times, sumOver }
}

const localDayKey = (timestamp: Date | string | number) => localDayKeyOf(new Date(timestamp))

function localDayNumber(key: string): number {
    const [y, m, d] = key.split('-').map(Number)
    return Math.round(new Date(y, m - 1, d).getTime() / 86400000)
}

function longestRun(dayKeys: string[]): number {
    let longest = 0
    let current = 0
    let last: number | null = null
    for (const key of dayKeys) {
        const day = localDayNumber(key)
        current = last !== null && day - last === 1 ? current + 1 : 1
        longest = Math.max(longest, current)
        last = day
    }
    return longest
}

export type ReplayDataWithEstimate = ReplayData & { estimatedHours: number }

export function computeReplayData(
    rawHistory: ActivityItem[],
    targetYear: number | string,
    options?: {
        canonicalConnections?: ReadonlyMap<string, string | undefined>
        now?: Date
        metaById?: ReadonlyMap<string, SlimCinemeta>
    }
): ReplayDataWithEstimate {
    const canonical = options?.canonicalConnections
    const metaById = options?.metaById
    // Undated rows keep counter baselines but join no period; date-fns format() throws on them.
    const countsAsPlay = (item: ActivityItem) => !item.marked || !!item.mediaSources?.length
    const { context: history, dated: datedHistory } = partitionReplayHistory(rawHistory.filter(countsAsPlay))
    const isSpecificMonth = typeof targetYear === 'string' && targetYear !== 'all-time' && targetYear.includes('-');

    // Parsing each timestamp once per call removes repeated `new Date` allocations; output is unchanged.
    const parsedDates = new Map<ActivityItem, Date>()
    const toDate = (item: ActivityItem): Date => {
        let d = parsedDates.get(item)
        if (!d) {
            d = new Date(item.timestamp)
            parsedDates.set(item, d)
        }
        return d
    }

    const filteredHistory = targetYear === 'all-time'
        ? history
        : isSpecificMonth
            ? datedHistory.filter(item => localMonthKey(toDate(item)) === targetYear)
            : datedHistory.filter(item => toDate(item).getFullYear() === targetYear)

    const historyBeforeTarget = targetYear === 'all-time'
        ? []
        : isSpecificMonth
            ? (() => {
                const [dy, dm] = (targetYear as string).split('-').map(Number)
                const monthStart = new Date(dy, dm - 1, 1)
                return datedHistory.filter(item => toDate(item) < monthStart)
            })()
            : datedHistory.filter(item => toDate(item).getFullYear() < (targetYear as number))

    // Backfilled episodes (recovered from the watched-bitfield) have a synthetic timestamp, so they
    // count toward titles/episodes/discoveries but are excluded from every time-based stat (monthly
    // breakdown, streaks, hourly/daily distribution, busiest day, YoY hours).
    const timeHistory = filteredHistory.filter(item => !item.backfill && isDatedWatchTimestamp(item.timestamp))
    const hoursHistory = rawHistory.filter(item => countsAsPlay(item) || item.watched > 0)
    const hoursInPeriod = (item: ActivityItem) => targetYear === 'all-time'
        || (isDatedWatchTimestamp(item.timestamp) && (isSpecificMonth
            ? localMonthKey(toDate(item)) === targetYear
            : toDate(item).getFullYear() === targetYear))
    const periodHoursRows = hoursHistory.filter(hoursInPeriod)
    const timedPeriodHoursRows = periodHoursRows.filter(item => !item.backfill && isDatedWatchTimestamp(item.timestamp))
    const runtimes = buildRuntimeIndex(hoursHistory)
    const { times: timeByRow, sumOver } = watchTimeByRow(hoursHistory, runtimes, canonical)
    const { totalMs: periodMs, estimatedMs: periodEstimatedMs } = sumOver(periodHoursRows)

    const titleMap = new Map<string, {
        item: ActivityItem,
        count: number,
        totalHours: number,
        years: Set<number>,
        genres?: string[]
    }>()

    const genreMap = new Map<string, { titles: number; hours: number }>()
    const monthMap = new Map<string, {
        titles: Set<string>,
        hours: number,
        titleCounts: Map<string, { item: ActivityItem, count: number }>
    }>()

    filteredHistory.forEach(item => {
        const hours = (timeByRow.get(item) ?? 0) / 3600000

        const uniqueId = item.itemId;
        const current = titleMap.get(uniqueId) || {
            item,
            count: 0,
            totalHours: 0,
            years: new Set<number>()
        }

        current.count++
        current.totalHours += hours
        const watchYear = toDate(item).getFullYear()
        if (isPlausibleWatchMs(watchYear)) current.years.add(watchYear)
        if (!current.genres?.length && item.genres?.length) current.genres = item.genres
        titleMap.set(uniqueId, current)
    })

    timedPeriodHoursRows.forEach(item => {
        const hours = (timeByRow.get(item) ?? 0) / 3600000
        const uniqueId = item.itemId
        const mKey = localMonthKey(toDate(item))
        const mData = monthMap.get(mKey) || { titles: new Set(), hours: 0, titleCounts: new Map() }
        monthMap.set(mKey, mData)
        mData.hours += hours
        if (!countsAsPlay(item)) return
        mData.titles.add(uniqueId)

        const mTitleData = mData.titleCounts.get(uniqueId) || { item, count: 0 }
        mTitleData.count++
        mData.titleCounts.set(uniqueId, mTitleData)
    })

    const rankedTitles: RankedTitle[] = Array.from(titleMap.entries())
        .map(([_, data]) => ({
            id: data.item.id,
            itemId: data.item.itemId,
            uniqueItemId: data.item.uniqueItemId,
            name: data.item.name,
            type: data.item.type,
            poster: data.item.poster,
            watchCount: data.count,
            totalHours: data.totalHours,
            rank: 0
        }))
        .sort((a, b) => b.totalHours - a.totalHours || b.watchCount - a.watchCount)
        .map((t, i) => ({ ...t, rank: i + 1 }))

    // Genres are tallied per unique title (a show binged for 40 episodes counts once), with
    // each title's watch time credited to every genre it carries for the by-hours view.
    let titlesWithGenres = 0
    let hoursWithGenres = 0
    titleMap.forEach((data, itemId) => {
        const rawGenres = data.genres && data.genres.length > 0 ? data.genres : metaById?.get(itemId)?.genres
        if (!rawGenres || rawGenres.length === 0) return
        const seenGenres = new Set<string>()
        for (const rawGenre of rawGenres) {
            const genre = typeof rawGenre === 'string' ? rawGenre.trim() : ''
            if (!genre || seenGenres.has(genre)) continue
            seenGenres.add(genre)
            const entry = genreMap.get(genre) || { titles: 0, hours: 0 }
            entry.titles++
            entry.hours += data.totalHours
            genreMap.set(genre, entry)
        }
        if (seenGenres.size > 0) {
            titlesWithGenres++
            hoursWithGenres += data.totalHours
        }
    })

    const genreStats: GenreStat[] = Array.from(genreMap.entries())
        .map(([genre, g]) => ({
            genre,
            count: g.titles,
            hours: Math.round(g.hours * 10) / 10,
            percentage: titlesWithGenres > 0 ? Math.min(100, Math.round((g.titles / titlesWithGenres) * 100)) : 0,
            color: getGenreColor(genre)
        }))
    const topGenres: GenreStat[] = [...genreStats]
        .sort((a, b) => b.count - a.count || (b.hours ?? 0) - (a.hours ?? 0) || a.genre.localeCompare(b.genre))
    const topGenresByHours: GenreStat[] = genreStats
        .map(g => ({
            ...g,
            percentage: hoursWithGenres > 0 ? Math.min(100, Math.round(((g.hours ?? 0) / hoursWithGenres) * 100)) : 0,
        }))
        .sort((a, b) => (b.hours ?? 0) - (a.hours ?? 0) || b.count - a.count || a.genre.localeCompare(b.genre))

    const months: MonthStat[] = []
    if (targetYear !== 'all-time' && !isSpecificMonth) {
        const now = options?.now ?? new Date()
        const lastMonth = Number(targetYear) === now.getFullYear() ? now.getMonth() + 1 : 12
        for (let m = 0; m < lastMonth; m++) {
            const mKey = `${targetYear}-${String(m + 1).padStart(2, '0')}`
            const mData = monthMap.get(mKey)
            const d = new Date(targetYear as number, m, 1)

            // Find top titles for THIS month using the precomputed Map instead of O(n^2) loop
            let monthlyTitles: RankedTitle[] = []
            if (mData) {
                monthlyTitles = Array.from(mData.titleCounts.entries())
                    .map(([_, tData]) => ({
                        id: tData.item.id,
                        itemId: tData.item.itemId,
                        uniqueItemId: tData.item.uniqueItemId,
                        name: tData.item.name,
                        type: tData.item.type,
                        poster: tData.item.poster,
                        watchCount: tData.count,
                        totalHours: 0,
                        rank: 0
                    }))
                    .sort((a, b) => b.watchCount - a.watchCount)
                    .slice(0, 3)
            }

            months.push({
                month: format(d, 'MMMM'),
                monthKey: mKey,
                totalTitles: mData?.titles.size || 0,
                totalHours: mData?.hours || 0,
                isHighActivity: false,
                topTitle: monthlyTitles[0],
                top3Titles: monthlyTitles
            })
        }
        const maxHours = Math.max(...months.map(m => m.totalHours))
        months.forEach(m => {
            if (maxHours > 0 && m.totalHours >= maxHours * 0.8) m.isHighActivity = true
        })
    }

    const beforeTargetIds = new Set(historyBeforeTarget.map(item => item.itemId))

    // Discoveries: New items first seen in this period. Keep the full count separate from the
    // display slice -- persona/milestones/stats below need the true total, not the capped 10.
    const allDiscoveries = rankedTitles.filter(t => !beforeTargetIds.has(t.itemId))
    const discoveryCount = allDiscoveries.length
    const discoveries = allDiscoveries.slice(0, 10)

    const marathonTitles = [...rankedTitles]
        .sort((a, b) => b.totalHours - a.totalHours)
        .slice(0, 10)

    const hiddenGems = rankedTitles
        .filter(t => t.rank > 3)
        .sort((a, b) => b.totalHours - a.totalHours)
        .slice(0, 10)

    const longestStreak = longestRun(Array.from(new Set(timeHistory.map(item => localDayKey(toDate(item))))).sort())

    const heroPosterArt = rankedTitles.slice(0, 48).map(t => {
        const tt = t.itemId?.match(/tt\d+/i)?.[0]
        return tt ? getCinemetaPosterUrl(tt) : t.poster
    })

    const calculatePersona = () => {
        const totalHours = msToHours(periodMs)
        const nightOwlHours = timeHistory.filter(h => {
            const hour = toDate(h).getHours()
            return hour >= 0 && hour <= 5
        }).length

        const weekendHours = timeHistory.filter(h => {
            const day = toDate(h).getDay()
            return day === 0 || day === 6
        }).length

        if (nightOwlHours > timeHistory.length * 0.3) {
            return {
                name: 'The Night Owl',
                description: 'Your best streaming starts when the rest of the world is asleep.'
            }
        }
        if (longestStreak > 20) {
            return {
                name: 'The Binger',
                description: 'Once you start, there is no stopping. You live for the "Next Episode" button.'
            }
        }
        if (discoveryCount > 50) {
            return {
                name: 'The Explorer',
                description: 'Always on the hunt for something new. Your curiosity knows no bounds.'
            }
        }
        if (weekendHours > timeHistory.length * 0.4) {
            return {
                name: 'Weekend Warrior',
                description: 'You save your cinematic adventures for the ultimate weekend escape.'
            }
        }
        if (totalHours > 500) {
            return {
                name: 'The Cinephile',
                description: 'Entertainment is your second language. Your dedication is legendary.'
            }
        }
        return {
            name: 'The Casual',
            description: 'You enjoy the best of both worlds, balancing variety with quality time.'
        }
    }

    const persona = calculatePersona()

    const totalHoursComputed = msToHours(periodMs)

    const milestones: Milestone[] = [
        { id: 'titles-50', icon: '🎬', title: 'Cineplex Pass', description: 'Watched 50 unique titles', value: titleMap.size, threshold: 50, unlocked: titleMap.size >= 50 },
        { id: 'titles-100', icon: '🏅', title: 'Century Club', description: 'Watched 100 unique titles', value: titleMap.size, threshold: 100, unlocked: titleMap.size >= 100 },
        { id: 'titles-250', icon: '🏆', title: 'Quarter Thousand', description: 'Watched 250 unique titles', value: titleMap.size, threshold: 250, unlocked: titleMap.size >= 250 },
        { id: 'titles-500', icon: '👑', title: 'Half Millennium', description: 'Watched 500 unique titles', value: titleMap.size, threshold: 500, unlocked: titleMap.size >= 500 },
        { id: 'hours-100', icon: '⏱️', title: 'Centurion', description: 'Streamed 100+ hours', value: totalHoursComputed, threshold: 100, unlocked: totalHoursComputed >= 100 },
        { id: 'hours-500', icon: '🔥', title: 'Dedicated Viewer', description: 'Streamed 500+ hours', value: totalHoursComputed, threshold: 500, unlocked: totalHoursComputed >= 500 },
        { id: 'hours-1000', icon: '💎', title: 'Legendary Status', description: 'Streamed 1,000+ hours', value: totalHoursComputed, threshold: 1000, unlocked: totalHoursComputed >= 1000 },
        { id: 'streak-7', icon: '📅', title: 'Week Warrior', description: 'Binge streak of 7+ days', value: longestStreak, threshold: 7, unlocked: longestStreak >= 7 },
        { id: 'streak-14', icon: '🎯', title: 'Fortnight Force', description: 'Binge streak of 14+ days', value: longestStreak, threshold: 14, unlocked: longestStreak >= 14 },
        { id: 'streak-30', icon: '⚡', title: 'Monthly Marathon', description: 'Binge streak of 30+ days', value: longestStreak, threshold: 30, unlocked: longestStreak >= 30 },
        { id: 'genres-5', icon: '🔍', title: 'Genre Explorer', description: 'Watched across 5+ categories', value: genreMap.size, threshold: 5, unlocked: genreMap.size >= 5 },
        { id: 'discoveries-25', icon: '🔍', title: 'Trailblazer', description: 'Discovered 25+ new titles', value: discoveryCount, threshold: 25, unlocked: discoveryCount >= 25 },
    ]

    const hourCounts = new Array(24).fill(0)
    timeHistory.forEach(item => {
        const hour = toDate(item).getHours()
        hourCounts[hour]++
    })
    const maxHourCount = Math.max(...hourCounts, 1)
    const hourlyDistribution: HourlyDistribution[] = hourCounts.map((count, hour) => ({
        hour,
        count,
        percentage: Math.round((count / maxHourCount) * 100)
    }))
    const peakHour = hourCounts.indexOf(Math.max(...hourCounts))

    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
    const dayCounts = new Array(7).fill(0)
    const dayHours = new Array(7).fill(0)
    timedPeriodHoursRows.forEach(item => {
        const day = toDate(item).getDay()
        if (countsAsPlay(item)) dayCounts[day]++
        dayHours[day] += (timeByRow.get(item) ?? 0) / 3600000
    })
    const maxDayHour = Math.max(...dayHours, 1)
    const dailyDistribution: DailyDistribution[] = dayCounts.map((count, day) => ({
        day,
        dayName: dayNames[day],
        count,
        hours: Math.round(dayHours[day] * 10) / 10,
        percentage: Math.round((dayHours[day] / maxDayHour) * 100)
    }))
    const peakDayIndex = dayHours.indexOf(Math.max(...dayHours))
    const peakDay = dayNames[peakDayIndex]

    let yearOverYear: YearOverYearDelta | null = null
    if (typeof targetYear === 'number') {
        const prevYearNum = targetYear - 1
        const prevYearHistory = datedHistory.filter(item => toDate(item).getFullYear() === prevYearNum)
        const prevHoursRows = hoursHistory.filter(item => toDate(item).getFullYear() === prevYearNum)

        if (prevHoursRows.length > 0) {
            const prevYearTimeHistory = prevYearHistory.filter(i => !i.backfill)
            const prevTitles = new Set(prevYearHistory.map(i => i.itemId)).size
            const prevHours = msToHours(sumOver(prevHoursRows).totalMs)
            const prevSeriesCount = new Set(prevYearHistory.filter(i => i.type === 'series').map(i => i.itemId)).size
            const prevLoyalty = prevTitles > 0 ? Math.round((prevSeriesCount / prevTitles) * 100) : 0

            const currentSeriesCount = Array.from(titleMap.values()).filter(t => t.item.type === 'series').length
            const currentLoyalty = titleMap.size > 0 ? Math.round((currentSeriesCount / titleMap.size) * 100) : 0

            const prevStreak = longestRun(Array.from(new Set(prevYearTimeHistory.map(i => localDayKey(toDate(i))))).sort())

            const pctDelta = (current: number, prev: number) => prev === 0 ? (current > 0 ? 100 : 0) : Math.round(((current - prev) / prev) * 100)

            yearOverYear = {
                prevYear: prevYearNum,
                currentYear: targetYear,
                titlesDelta: pctDelta(titleMap.size, prevTitles),
                hoursDelta: pctDelta(totalHoursComputed, prevHours),
                loyaltyDelta: currentLoyalty - prevLoyalty,
                streakDelta: longestStreak - prevStreak,
                prevTitles,
                prevHours,
                currentTitles: titleMap.size,
                currentHours: totalHoursComputed
            }
        }
    }

    const totalUniqueDiscoveries = discoveryCount
    const discoveryPercentage = titleMap.size > 0 ? Math.round((totalUniqueDiscoveries / titleMap.size) * 100) : 0
    const monthsWithPlays = Array.from(monthMap.values()).filter(month => month.titles.size > 0).length
    const datedHoursHistory = hoursHistory.filter(item => isDatedWatchTimestamp(item.timestamp))

    // --- Extended Wrapped Analytics ---
    const isSeriesKind = (t: string) => t === 'series' || t === 'anime' || t === 'episode'
    const rankedById = new Map(rankedTitles.map(t => [t.itemId, t]))

    // 1. Cast & Crew (actors & directors, deduplicated per unique title)
    const actorAcc = new Map<string, { titleCount: number; totalHours: number; titles: RankedTitle[] }>()
    const directorAcc = new Map<string, { titleCount: number; totalHours: number; titles: RankedTitle[] }>()
    // 2. Franchises
    const franchiseAcc = new Map<string, { titleCount: number; playCount: number; totalHours: number; titles: RankedTitle[] }>()
    // 3. Decades & Oldest/Newest
    const decadeCounts = new Map<number, number>()
    let titlesWithYear = 0
    let oldestTitle: { title: RankedTitle; year: number } | null = null
    let newestTitle: { title: RankedTitle; year: number } | null = null
    // 4. Ratings
    let ratingSum = 0
    let ratedCount = 0
    const ratedTitles: Array<{ title: RankedTitle; rating: number }> = []
    // 5. Format Split
    const formatSplit: FormatSplit = {
        movieCount: 0,
        seriesCount: 0,
        moviePlays: 0,
        seriesPlays: 0,
        movieHours: 0,
        seriesHours: 0,
    }

    for (const title of rankedTitles) {
        if (title.type === 'movie') {
            formatSplit.movieCount++
            formatSplit.moviePlays += title.watchCount
            formatSplit.movieHours += title.totalHours
        } else if (isSeriesKind(title.type)) {
            formatSplit.seriesCount++
            formatSplit.seriesPlays += title.watchCount
            formatSplit.seriesHours += title.totalHours
        }

        const meta = metaById?.get(title.itemId)

        if (meta?.cast?.length) {
            for (const actor of meta.cast) {
                const entry = actorAcc.get(actor)
                if (entry) {
                    entry.titleCount++
                    entry.totalHours += title.totalHours
                    if (entry.titles.length < 4) entry.titles.push(title)
                } else {
                    actorAcc.set(actor, { titleCount: 1, totalHours: title.totalHours, titles: [title] })
                }
            }
        }

        if (meta?.directors?.length) {
            for (const director of meta.directors) {
                const entry = directorAcc.get(director)
                if (entry) {
                    entry.titleCount++
                    entry.totalHours += title.totalHours
                    if (entry.titles.length < 4) entry.titles.push(title)
                } else {
                    directorAcc.set(director, { titleCount: 1, totalHours: title.totalHours, titles: [title] })
                }
            }
        }

        const franchise = matchFranchise(title.name, meta?.collection)
        if (franchise) {
            const entry = franchiseAcc.get(franchise)
            if (entry) {
                entry.titleCount++
                entry.playCount += title.watchCount
                entry.totalHours += title.totalHours
                if (entry.titles.length < 4) entry.titles.push(title)
            } else {
                franchiseAcc.set(franchise, {
                    titleCount: 1,
                    playCount: title.watchCount,
                    totalHours: title.totalHours,
                    titles: [title],
                })
            }
        }

        if (meta?.year && meta.year >= 1880 && meta.year <= 2100) {
            titlesWithYear++
            const decade = Math.floor(meta.year / 10) * 10
            decadeCounts.set(decade, (decadeCounts.get(decade) || 0) + 1)
            if (!oldestTitle || meta.year < oldestTitle.year) oldestTitle = { title, year: meta.year }
            if (!newestTitle || meta.year > newestTitle.year) newestTitle = { title, year: meta.year }
        }

        if (meta?.imdbRating && meta.imdbRating > 0 && meta.imdbRating <= 10) {
            ratingSum += meta.imdbRating
            ratedCount++
            ratedTitles.push({ title, rating: meta.imdbRating })
        }
    }

    formatSplit.movieHours = Math.round(formatSplit.movieHours * 10) / 10
    formatSplit.seriesHours = Math.round(formatSplit.seriesHours * 10) / 10

    const toPersonStats = (map: Map<string, { titleCount: number; totalHours: number; titles: RankedTitle[] }>): PersonStat[] =>
        Array.from(map.entries()).map(([name, d]) => ({
            name,
            titleCount: d.titleCount,
            totalHours: Math.round(d.totalHours * 10) / 10,
            titles: d.titles,
        }))

    const allActors = toPersonStats(actorAcc)
    const topActors = [...allActors]
        .sort((a, b) => b.titleCount - a.titleCount || b.totalHours - a.totalHours || a.name.localeCompare(b.name))
        .slice(0, 6)
    const topActorsByHours = [...allActors]
        .sort((a, b) => b.totalHours - a.totalHours || b.titleCount - a.titleCount || a.name.localeCompare(b.name))
        .slice(0, 6)

    const allDirectors = toPersonStats(directorAcc)
    const topDirectors = [...allDirectors]
        .sort((a, b) => b.titleCount - a.titleCount || b.totalHours - a.totalHours || a.name.localeCompare(b.name))
        .slice(0, 6)
    const topDirectorsByHours = [...allDirectors]
        .sort((a, b) => b.totalHours - a.totalHours || b.titleCount - a.titleCount || a.name.localeCompare(b.name))
        .slice(0, 6)

    const topFranchises: FranchiseStat[] = Array.from(franchiseAcc.entries())
        .map(([name, d]) => ({
            name,
            titleCount: d.titleCount,
            playCount: d.playCount,
            totalHours: Math.round(d.totalHours * 10) / 10,
            color: getFranchiseColor(name),
            titles: d.titles,
        }))
        .sort((a, b) => b.totalHours - a.totalHours || b.titleCount - a.titleCount || b.playCount - a.playCount || a.name.localeCompare(b.name))
        .slice(0, 6)

    const decadeDistribution: DecadeStat[] = Array.from(decadeCounts.entries())
        .map(([decade, titleCount]) => ({
            decade,
            label: `${decade}s`,
            titleCount,
            percentage: titlesWithYear > 0 ? Math.round((titleCount / titlesWithYear) * 100) : 0,
        }))
        .sort((a, b) => a.decade - b.decade)

    let ratingProfile: RatingProfile | null = null
    if (ratedCount >= 3) {
        const avgRating = Math.round((ratingSum / ratedCount) * 10) / 10
        const byRatingDesc = [...ratedTitles].sort((a, b) => b.rating - a.rating || b.title.totalHours - a.title.totalHours)
        const highestRated = byRatingDesc[0]
        const byRatingAsc = [...ratedTitles].sort((a, b) => a.rating - b.rating || b.title.totalHours - a.title.totalHours)
        const lowestCandidate = byRatingAsc.find(r => r.title.itemId !== highestRated?.title.itemId)
        const label = avgRating >= 7.8
            ? 'Prestige Seeker'
            : avgRating >= 7.2
                ? 'Acclaimed Taste'
                : avgRating >= 6.5
                    ? 'Crowd Pleaser'
                    : 'Popcorn Lover'
        ratingProfile = {
            avgRating,
            ratedCount,
            label,
            highestRated,
            guiltyPleasure: lowestCandidate && lowestCandidate.rating < avgRating ? lowestCandidate : undefined,
        }
    }

    // 6. Watching Eras (quarterly seasonal phases for year/all-time views)
    const watchingEras: WatchingEra[] = []
    if (!isSpecificMonth && timeHistory.length > 0) {
        const QUARTERS = [
            { label: 'Q1 Era', months: 'Jan – Mar' },
            { label: 'Q2 Era', months: 'Apr – Jun' },
            { label: 'Q3 Era', months: 'Jul – Sep' },
            { label: 'Q4 Era', months: 'Oct – Dec' },
        ]
        const qBuckets = QUARTERS.map(() => ({
            genres: new Map<string, number>(),
            titles: new Map<string, number>(),
            hours: 0,
        }))
        for (const item of timeHistory) {
            const q = Math.floor(toDate(item).getMonth() / 3)
            const bucket = qBuckets[q]
            if (!bucket) continue
            bucket.hours += (timeByRow.get(item) ?? 0) / 3600000
            bucket.titles.set(item.itemId, (bucket.titles.get(item.itemId) || 0) + 1)
            const genres = item.genres?.length ? item.genres : metaById?.get(item.itemId)?.genres
            if (genres?.length) {
                const seen = new Set<string>()
                for (const g of genres) {
                    const clean = g.trim()
                    if (!clean || seen.has(clean)) continue
                    seen.add(clean)
                    bucket.genres.set(clean, (bucket.genres.get(clean) || 0) + 1)
                }
            }
        }
        const activeQuarters = qBuckets
            .map((b, i) => ({ b, meta: QUARTERS[i] }))
            .filter(({ b }) => b.titles.size > 0)
        if (activeQuarters.length >= 2) {
            for (const { b, meta } of activeQuarters) {
                let topGenre = ''
                let topGenreCount = 0
                for (const [g, c] of b.genres.entries()) {
                    if (c > topGenreCount || (c === topGenreCount && g.localeCompare(topGenre) < 0)) {
                        topGenre = g
                        topGenreCount = c
                    }
                }
                let topTitleId = ''
                let topTitleCount = 0
                for (const [id, c] of b.titles.entries()) {
                    if (c > topTitleCount) {
                        topTitleId = id
                        topTitleCount = c
                    }
                }
                watchingEras.push({
                    label: meta.label,
                    months: meta.months,
                    topGenre: topGenre || 'Mixed',
                    genreColor: topGenre ? getGenreColor(topGenre) : '#818cf8',
                    topTitle: rankedById.get(topTitleId),
                    totalHours: Math.round(b.hours * 10) / 10,
                    titleCount: b.titles.size,
                })
            }
        }
    }

    // 7. Biggest Binge Day
    let biggestDay: BiggestDayStat | null = null
    if (timedPeriodHoursRows.length > 0) {
        type DayEntry = { hours: number; playCount: number; titleIds: Set<string>; plays: ActivityItem[] }
        const dayMap = new Map<string, DayEntry>()
        for (const item of timedPeriodHoursRows) {
            const key = localDayKey(toDate(item))
            const entry = dayMap.get(key) || { hours: 0, playCount: 0, titleIds: new Set<string>(), plays: [] }
            entry.hours += (timeByRow.get(item) ?? 0) / 3600000
            if (countsAsPlay(item)) {
                entry.playCount++
                entry.titleIds.add(item.itemId)
                entry.plays.push(item)
            }
            dayMap.set(key, entry)
        }
        let bestKey = ''
        let best: DayEntry | null = null
        for (const [key, entry] of dayMap.entries()) {
            if (entry.playCount === 0) continue
            if (!best || entry.hours > best.hours || (entry.hours === best.hours && entry.playCount > best.playCount)) {
                bestKey = key
                best = entry
            }
        }
        if (best && bestKey) {
            const titles = Array.from(best.titleIds)
                .map(id => rankedById.get(id))
                .filter((t): t is RankedTitle => !!t)
            const entries: BiggestDayEntry[] = [...best.plays]
                .sort((a, b) => toDate(a).getTime() - toDate(b).getTime())
                .flatMap(item => {
                    const title = rankedById.get(item.itemId)
                    if (!title) return []
                    const d = toDate(item)
                    return [{
                        title,
                        minuteOfDay: d.getHours() * 60 + d.getMinutes(),
                        ...(item.season !== undefined ? { season: item.season } : {}),
                        ...(item.episode !== undefined ? { episode: item.episode } : {}),
                        minutes: Math.round((timeByRow.get(item) ?? 0) / 60000),
                    }]
                })
            biggestDay = {
                date: bestKey,
                hours: Math.round(best.hours * 10) / 10,
                playCount: best.playCount,
                titles,
                entries,
            }
        }
    }

    // 8. First & Last Watch Bookends
    let bookends: ReplayBookends | null = null
    if (timeHistory.length >= 2) {
        let earliest = timeHistory[0]
        let latest = timeHistory[0]
        let earliestMs = toDate(earliest).getTime()
        let latestMs = earliestMs
        for (let i = 1; i < timeHistory.length; i++) {
            const row = timeHistory[i]
            const ms = toDate(row).getTime()
            if (ms < earliestMs) { earliest = row; earliestMs = ms }
            if (ms > latestMs) { latest = row; latestMs = ms }
        }
        const firstTitle = rankedById.get(earliest.itemId)
        const lastTitle = rankedById.get(latest.itemId)
        if (firstTitle && lastTitle && firstTitle.itemId !== lastTitle.itemId) {
            bookends = {
                first: { title: firstTitle, date: localDayKey(toDate(earliest)) },
                last: { title: lastTitle, date: localDayKey(toDate(latest)) },
            }
        }
    }

    return {
        year: targetYear,
        totalTitles: titleMap.size,
        totalHours: totalHoursComputed,
        totalGenres: genreMap.size,
        longestStreak,
        avgTitlesPerMonth: Math.round(titleMap.size / (isSpecificMonth ? 1 : Math.max(1, monthsWithPlays))),
        topTitles: rankedTitles,
        topGenres,
        topGenresByHours,
        monthlyBreakdown: months,
        discoveries,
        marathonTitles,
        hiddenGems,
        availableYears: Array.from(new Set(datedHoursHistory.map(item => toDate(item).getFullYear()))).sort((a, b) => b - a),
        availableMonths: Array.from(new Set(datedHoursHistory.map(item => localMonthKey(toDate(item))))).sort((a, b) => b.localeCompare(a)),
        heroPosterArt,
        persona: persona.name,
        personaDescription: persona.description,
        milestones,
        hourlyDistribution,
        dailyDistribution,
        yearOverYear,
        peakHour,
        peakDay,
        discoveryPercentage,
        totalUniqueDiscoveries,
        estimatedHours: msToHours(periodEstimatedMs),
        topActors,
        topActorsByHours,
        topDirectors,
        topDirectorsByHours,
        topFranchises,
        decadeDistribution,
        oldestTitle,
        newestTitle,
        watchingEras,
        ratingProfile,
        formatSplit,
        biggestDay,
        bookends,
    }
}
