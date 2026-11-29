import type { AddonDescriptor } from '@/types/addon'

// The last addon list confirmed against an externally managed account's source of truth
// (read from it, or pushed to it). A push that carries no explicit edit of its own is
// applied as a patch from this baseline onto a fresh source read, so it never reverts a
// change made on the source since. In memory only: the first sync of a session seeds it.
const baselines = new Map<string, AddonDescriptor[]>()

export function getExternalBaseline(accountId: string): AddonDescriptor[] | undefined {
    return baselines.get(accountId)
}

export function setExternalBaseline(accountId: string, addons: AddonDescriptor[]): void {
    baselines.set(accountId, addons.map(a => ({ ...a })))
}

export function clearExternalBaseline(accountId?: string): void {
    if (accountId) baselines.delete(accountId)
    else baselines.clear()
}
