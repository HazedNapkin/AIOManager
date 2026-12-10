// Shared franchise/universe matcher used by both Metrics and Replay.
// Import-free so workers and node tests can load it directly.

export interface FranchiseDefinition {
    name: string
    color: string
    patterns: RegExp[]
}

const word = (phrase: string) => new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')

export const FRANCHISE_DEFINITIONS: ReadonlyArray<FranchiseDefinition> = [
    {
        name: 'Marvel',
        color: '#ef4444',
        patterns: [
            word('marvel'), word('avengers'), word('iron man'), word('spider-man'), word('spiderman'),
            word('thor'), word('guardians of the galaxy'), word('captain america'), word('black panther'),
            word('doctor strange'), word('ant-man'), word('deadpool'), word('wolverine'), word('x-men'),
            word('loki'), word('wandavision'), word('daredevil'), word('punisher'), word('hawkeye'),
            word('moon knight'), word('she-hulk'), word('venom'), word('shang-chi'), word('eternals'),
            word('black widow'), word('ms. marvel'), word('agatha'), word('mcu'),
        ],
    },
    {
        name: 'Star Wars',
        color: '#eab308',
        patterns: [
            word('star wars'), word('mandalorian'), word('andor'), word('ahsoka'), word('skywalker'),
            word('boba fett'), word('obi-wan'), word('rogue one'), word('clone wars'), word('bad batch'),
            word('acolyte'), word('skeleton crew'),
        ],
    },
    {
        name: 'DC Universe',
        color: '#3b82f6',
        patterns: [
            word('batman'), word('dark knight'), word('superman'), word('justice league'),
            word('the flash'), word('wonder woman'), word('joker'), word('aquaman'), word('suicide squad'),
            word('peacemaker'), word('the penguin'), word('gotham'), word('harley quinn'), word('shazam'),
            word('man of steel'), word('green lantern'), word('supergirl'), word('arrow'),
        ],
    },
    {
        name: 'Star Trek',
        color: '#06b6d4',
        patterns: [
            word('star trek'), word('picard'), word('strange new worlds'), word('deep space nine'),
            word('lower decks'), word('prodigy'),
        ],
    },
    {
        name: 'Game of Thrones',
        color: '#8b5cf6',
        patterns: [
            word('game of thrones'), word('house of the dragon'), word('westeros'),
            word('a knight of the seven kingdoms'),
        ],
    },
    {
        name: 'Wizarding World',
        color: '#a855f7',
        patterns: [
            word('harry potter'), word('fantastic beasts'), word('hogwarts'),
        ],
    },
    {
        name: 'Middle-earth',
        color: '#10b981',
        patterns: [
            word('lord of the rings'), word('the hobbit'), word('rings of power'),
        ],
    },
    {
        name: 'Breaking Bad Universe',
        color: '#22c55e',
        patterns: [
            word('breaking bad'), word('better call saul'), word('el camino'),
        ],
    },
    {
        name: 'The Walking Dead',
        color: '#84cc16',
        patterns: [
            word('walking dead'), word('daryl dixon'), word('dead city'), word('the ones who live'),
        ],
    },
    {
        name: 'James Bond',
        color: '#64748b',
        patterns: [
            word('james bond'), word('007'), word('casino royale'), word('skyfall'),
            word('quantum of solace'), word('spectre'), word('no time to die'), word('goldeneye'),
        ],
    },
    {
        name: 'Mission: Impossible',
        color: '#f97316',
        patterns: [word('mission: impossible'), word('mission impossible')],
    },
    {
        name: 'Jurassic',
        color: '#16a34a',
        patterns: [word('jurassic park'), word('jurassic world')],
    },
    {
        name: 'Fast & Furious',
        color: '#f43f5e',
        patterns: [
            word('fast & furious'), word('fast and furious'), word('fast five'),
            word('fast x'), word('furious 7'), word('hobbs & shaw'), word('tokyo drift'),
        ],
    },
    {
        name: 'John Wick',
        color: '#6366f1',
        patterns: [word('john wick'), word('the continental'), word('ballerina')],
    },
    {
        name: 'Dune',
        color: '#d97706',
        patterns: [word('dune')],
    },
    {
        name: 'Alien & Predator',
        color: '#14b8a6',
        patterns: [
            word('alien'), word('aliens'), word('prometheus'), word('predator'), word('prey'),
        ],
    },
    {
        name: 'The Matrix',
        color: '#22c55e',
        patterns: [word('the matrix'), word('animatrix')],
    },
    {
        name: 'Avatar',
        color: '#0ea5e9',
        patterns: [word('avatar')],
    },
    {
        name: 'Pixar',
        color: '#38bdf8',
        patterns: [
            word('toy story'), word('finding nemo'), word('finding dory'), word('the incredibles'),
            word('incredibles 2'), word('monsters, inc'), word('monsters university'), word('inside out'),
            word('ratatouille'), word('wall-e'), word('coco'), word('cars'),
        ],
    },
    {
        name: 'Studio Ghibli',
        color: '#ec4899',
        patterns: [
            word('spirited away'), word('my neighbor totoro'), word('princess mononoke'),
            word('howl\'s moving castle'), word('kiki\'s delivery service'), word('ponyo'),
            word('castle in the sky'), word('nausicaa'), word('the boy and the heron'),
        ],
    },
    {
        name: 'The Boys',
        color: '#dc2626',
        patterns: [word('the boys'), word('gen v'), word('diabolical')],
    },
    {
        name: 'Stranger Things',
        color: '#e11d48',
        patterns: [word('stranger things')],
    },
    {
        name: 'One Piece',
        color: '#f59e0b',
        patterns: [word('one piece')],
    },
    {
        name: 'Dragon Ball',
        color: '#fb923c',
        patterns: [word('dragon ball')],
    },
    {
        name: 'Naruto',
        color: '#f97316',
        patterns: [word('naruto'), word('boruto')],
    },
    {
        name: 'Attack on Titan',
        color: '#b91c1c',
        patterns: [word('attack on titan'), word('shingeki no kyojin')],
    },
    {
        name: 'Demon Slayer',
        color: '#c026d3',
        patterns: [word('demon slayer'), word('kimetsu no yaiba')],
    },
]

const FRANCHISE_COLOR_MAP = new Map(FRANCHISE_DEFINITIONS.map(f => [f.name, f.color]))

function normalizeCollectionName(collection: string): string {
    return collection.replace(/\s+collection$/i, '').trim()
}

/**
 * Resolves a title to its franchise/universe name if it matches a curated universe
 * or carries a TMDB collection name. Returns null when the title is standalone.
 */
export function matchFranchise(title: string, collection?: string): string | null {
    const cleanTitle = title?.trim()
    if (cleanTitle) {
        for (const franchise of FRANCHISE_DEFINITIONS) {
            if (franchise.patterns.some(pattern => pattern.test(cleanTitle))) {
                return franchise.name
            }
        }
    }
    if (collection?.trim()) {
        const normalized = normalizeCollectionName(collection)
        if (normalized) return normalized
    }
    return null
}

const FALLBACK_FRANCHISE_COLORS = ['#6366f1', '#ec4899', '#06b6d4', '#f97316', '#22c55e', '#a855f7']

export function getFranchiseColor(name: string): string {
    const known = FRANCHISE_COLOR_MAP.get(name)
    if (known) return known
    let hash = 0
    for (let i = 0; i < name.length; i++) {
        hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0
    }
    return FALLBACK_FRANCHISE_COLORS[Math.abs(hash) % FALLBACK_FRANCHISE_COLORS.length]
}
