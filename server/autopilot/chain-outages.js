// Process-wide view of the Autopilot rules whose whole chain is disabled for a shared-dependency
// outage (a custom check every chain member depends on is down). The engine's runtime state owns
// the map and registers it here, so writers outside the engine (the provider routes' managed-chain
// overlay) leave such a chain off instead of re-enabling its persisted active member.
let registered = null

export function registerChainOutages(map) {
    registered = map instanceof Map ? map : null
}

// True while the rule's chain is held off ('restoring' means the engine is turning it back on).
export function isChainOutage(ruleId) {
    return registered?.get(ruleId)?.phase === 'off'
}
