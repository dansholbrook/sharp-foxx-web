// ============================================================================
// THIS TAB'S IN-APP TRAIL: the pages behind this one, as the browser's history has them.
// Kept by NavHistory, read by BackLink (both back-link.tsx); the login flow uses it too.
//
// It must match the real history or a back button lies. A router.replace() swaps the
// current entry instead of adding one, and a pathname change looks the same either way --
// so whoever replaces one PAGE with another says so first with markReplace().
// In memory only: a full reload starts the trail again.
// ============================================================================

let trail: string[] = [];
let popPending = false;
let replacePending = false;
const listeners = new Set<() => void>();

export const subscribeTrail = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const canGoBackNow = () => trail.length > 1;
export const markPop = () => { popPending = true; };
export const markReplace = () => { replacePending = true; };
// Logging out: what is behind belongs to the last person.
export const clearTrail = () => { trail = []; listeners.forEach((l) => l()); };

export function arriveAt(pathname: string): void {
  const n = trail.length;
  if (popPending && n >= 2 && trail[n - 2] === pathname) trail = trail.slice(0, -1);    // a back step
  else if (trail[n - 1] !== pathname) {
    trail = replacePending && !popPending ? [...trail.slice(0, -1), pathname]           // swapped in place
      : [...trail, pathname];                                                           // a link, or a forward step
  }
  popPending = false;
  replacePending = false;
  listeners.forEach((l) => l());
}

// Leaving /login, /join or the first-password page for `dest`. When the page behind IS the
// destination ("Join free to play" on a game), step back to it; otherwise take this entry's
// place. Either way the login page is not left behind for a back button to land on.
export function leaveEntryPage(router: { back(): void; replace(href: string): void }, dest: string): void {
  if (trail[trail.length - 2] === dest.split(/[?#]/)[0]) { router.back(); return; }
  markReplace();
  router.replace(dest);
}
