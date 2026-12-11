export interface RankedTitle {
    id: string
    itemId: string
    uniqueItemId: string
    name: string
    type: string
    poster: string
    watchCount: number
    totalHours: number
    rank: number
}

export interface GenreStat {
    genre: string
    count: number // unique titles carrying this genre
    hours?: number // watch time across those titles
    percentage: number
    color: string
}

export interface MonthStat {
    month: string // e.g., "January"
    monthKey: string // e.g., "2026-01"
    topTitle?: RankedTitle
    top3Titles?: RankedTitle[]
    totalTitles: number
    totalHours: number
    isHighActivity: boolean
}

export interface Milestone {
    id: string
    icon: string       // emoji
    title: string
    description: string
    value: number
    threshold: number
    unlocked: boolean
}

export interface HourlyDistribution {
    hour: number      // 0-23
    count: number
    percentage: number
}

export interface DailyDistribution {
    day: number        // 0=Sun, 6=Sat
    dayName: string
    count: number
    hours: number
    percentage: number
}

export interface YearOverYearDelta {
    prevYear: number | string
    currentYear: number | string
    titlesDelta: number        // percentage change
    hoursDelta: number
    loyaltyDelta: number
    streakDelta: number
    prevTitles: number
    prevHours: number
    currentTitles: number
    currentHours: number
}

export interface PersonStat {
    name: string
    titleCount: number
    totalHours: number
    titles: RankedTitle[]
}

export interface FranchiseStat {
    name: string
    titleCount: number
    playCount: number
    totalHours: number
    color: string
    titles: RankedTitle[]
}

export interface DecadeStat {
    decade: number
    label: string
    titleCount: number
    percentage: number
}

export interface WatchingEra {
    label: string
    months: string
    topGenre: string
    genreColor: string
    topTitle?: RankedTitle
    totalHours: number
    titleCount: number
}

export interface RatingProfile {
    avgRating: number
    ratedCount: number
    label: string
    highestRated?: { title: RankedTitle; rating: number }
    guiltyPleasure?: { title: RankedTitle; rating: number }
}

export interface FormatSplit {
    movieCount: number
    seriesCount: number
    moviePlays: number
    seriesPlays: number
    movieHours: number
    seriesHours: number
}

export interface BiggestDayEntry {
    title: RankedTitle
    minuteOfDay: number // local time the watch was logged, minutes after midnight
    season?: number
    episode?: number
    minutes: number // watch time credited to this play
}

export interface BiggestDayStat {
    date: string
    hours: number
    playCount: number
    titles: RankedTitle[]
    entries?: BiggestDayEntry[] // every play that day, in watch order
}

export interface BookendWatch {
    title: RankedTitle
    date: string
}

export interface ReplayBookends {
    first: BookendWatch
    last: BookendWatch
}

export interface ReplayData {
    year: number | string // 'all-time', flat year (2026), or specific month ('2026-01')
    totalTitles: number
    totalHours: number
    totalGenres: number
    longestStreak: number
    avgTitlesPerMonth: number
    topTitles: RankedTitle[]
    topGenres: GenreStat[] // ranked by unique titles
    topGenresByHours?: GenreStat[] // ranked by watch time; percentage is share of hours
    monthlyBreakdown: MonthStat[]
    discoveries: RankedTitle[]
    marathonTitles: RankedTitle[]
    hiddenGems: RankedTitle[]
    availableYears: number[]
    availableMonths: string[] // List of "YYYY-MM" strings in the current history breakdown
    heroPosterArt: string[] // For background mosaic
    persona: string
    personaDescription: string
    // New features
    milestones: Milestone[]
    hourlyDistribution: HourlyDistribution[]
    dailyDistribution: DailyDistribution[]
    yearOverYear: YearOverYearDelta | null
    peakHour: number
    peakDay: string
    discoveryPercentage: number   // % of titles that were brand new
    totalUniqueDiscoveries: number
    // Extended Wrapped stats
    topActors?: PersonStat[]
    topActorsByHours?: PersonStat[]
    topDirectors?: PersonStat[]
    topDirectorsByHours?: PersonStat[]
    topFranchises?: FranchiseStat[]
    decadeDistribution?: DecadeStat[]
    oldestTitle?: { title: RankedTitle; year: number } | null
    newestTitle?: { title: RankedTitle; year: number } | null
    watchingEras?: WatchingEra[]
    ratingProfile?: RatingProfile | null
    formatSplit?: FormatSplit
    biggestDay?: BiggestDayStat | null
    bookends?: ReplayBookends | null
}
