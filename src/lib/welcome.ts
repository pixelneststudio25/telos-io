/** Send a first-time browser visitor to the landing page. Not the installed app, and not a link that asks for something. */
export function wantsWelcome(at: { pathname: string; search: string; hash: string }, installed: boolean): boolean {
  return !installed && at.pathname === '/' && !at.search && !at.hash
}
