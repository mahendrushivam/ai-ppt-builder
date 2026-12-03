/** Cookie that remembers whether the sidebar is collapsed, so the server renders it right (no flash). */
export const SIDEBAR_COOKIE = "sidebar";

export function sidebarCookie(collapsed: boolean): string {
  return `${SIDEBAR_COOKIE}=${collapsed ? "collapsed" : "expanded"}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

export function isCollapsedCookie(value: string | undefined): boolean {
  return value === "collapsed";
}

/** ⌘\ on macOS, Ctrl+\ elsewhere (mock 10). */
export function isSidebarShortcut(event: KeyboardEvent): boolean {
  return event.key === "\\" && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey;
}

/** ⌘K / Ctrl+K opens search. */
export function isSearchShortcut(event: KeyboardEvent): boolean {
  return event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey;
}

/** The search box on All presentations. */
export const PRESENTATION_SEARCH_ID = "presentation-search";

/** Focuses the presentation search if it's on screen. Returns false when the page must be opened first. */
export function focusPresentationSearch(): boolean {
  const input = document.getElementById(PRESENTATION_SEARCH_ID);
  if (!input) return false;
  input.focus();
  return true;
}
