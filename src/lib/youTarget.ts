import type { YouPageId } from '../app/you/pages'

/** Which page the You tab should open on next, set by the menu on Today. Read once. */
let pending: YouPageId | null = null
export const setYouTarget = (page: YouPageId | null) => { pending = page }
export const hasYouTarget = () => pending !== null
export const takeYouTarget = (): YouPageId | null => { const p = pending; pending = null; return p }
