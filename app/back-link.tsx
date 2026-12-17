'use client';

// ============================================================================
// BACK, THE WAY THE PERSON CAME -- or, when they did not come from inside the app,
// a named link somewhere sensible.
//
// router.back() is right when the previous history entry is a page of ours (a box
// score, a team page, wherever). It is wrong when there is none, or when the
// previous entry is ANOTHER SITE: a shared link opened in a tab that had been on a
// search page has window.history.length > 1, and back() would leave the app. So
// history.length is not the test. NavHistory (mounted once, in the root layout)
// keeps this tab's in-app trail instead (nav-trail.ts):
//
//   * an in-app navigation pushes the new path;
//   * a browser back/forward (popstate) pops when it lands on the previous path,
//     and pushes otherwise (a forward step);
//   * a page that REPLACES another (the login redirect) takes its place.
//
// canGoBack = the trail has an entry before this one. In memory only: a full
// reload starts the trail again, so a reloaded page shows the fallback -- a
// working named link, never a back button that might leave the app.
//
// The control is the game page's: class game-back, same place (first in <main>),
// uppercase and letterspaced by the CSS. The label says what it does: "← Back" for
// history, "← Back to <place>" for the fallback.
// ============================================================================

import { useEffect, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { arriveAt, canGoBackNow, markPop, subscribeTrail } from './nav-trail';

export function NavHistory() {
  const pathname = usePathname();
  useEffect(() => {
    window.addEventListener('popstate', markPop);
    return () => window.removeEventListener('popstate', markPop);
  }, []);
  useEffect(() => {
    if (pathname) arriveAt(pathname);
  }, [pathname]);
  return null;
}

// false on the server and on the first client render, so markup never mismatches.
export function useCanGoBack(): boolean {
  return useSyncExternalStore(subscribeTrail, canGoBackNow, () => false);
}

// EVERY PAGE BELOW A SECTION USES THIS, and fallbackHref is always the section the page
// belongs to: a game -> Games, a school -> Schools, an article -> the feed (where Latest
// Articles is; there is no article list), an Arena game -> the Arena.
//
// className: the control's own look where the page has a slot for it (default game-back).
// children: a bare glyph for a header with no room for words; the words become its name.
export function BackLink({ fallbackHref, fallbackLabel, className = 'game-back', children }: {
  fallbackHref: string; fallbackLabel: string; className?: string; children?: ReactNode;
}) {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const words = canGoBack ? 'Back' : `Back to ${fallbackLabel}`;
  const label = children ? words : undefined;
  const body = children ?? `← ${words}`;
  return canGoBack ? (
    <button type="button" className={className} aria-label={label} onClick={() => router.back()}>{body}</button>
  ) : (
    <Link href={fallbackHref} className={className} aria-label={label}>{body}</Link>
  );
}
