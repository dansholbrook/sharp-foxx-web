'use client';

// ============================================================================
// THE ONE HEADER. Rendered ONCE in app/layout.tsx, outside every page's <main>.
//
// ----------------------------------------------------------------------------
// WHAT THIS FIXES (RESOLVER_TICKETS.md W1), AND WHAT IT DOES NOT.
//
// Every page used to render its own copy of `.header-row` INSIDE `<main>`, and
// `main` is the content column each page caps for its own content: 760px for
// the apply/join forms, 1200px for the feed shell, uncapped for the bleed
// pages. So the amount of room the GLOBAL NAVIGATION got was decided by an
// EDITORIAL judgement about that page's content -- narrowing the Trail to suit
// a vertical road silently narrowed the site nav on the Trail.
//
// Those two decisions are now independent. The chrome spans the viewport; only
// the content column is capped.
//
// IT IS NOT A FIX FOR "THE NAV WRAPS". `.nav-links` wraps on purpose and should
// keep wrapping when it genuinely must -- see the ceiling table in W1, which is
// a statement about what the bar costs at its current size and is not repealed
// by this file. What changed is that the wrapping is now a function of the
// VIEWPORT, which is the thing it was always claiming to be about.
//
// ----------------------------------------------------------------------------
// THREE VARIANTS, CHOSEN BY ROUTE AND NOT BY TOKEN.
//
//   ENTRY (/login, /join, /apply) -- wordmark plus one or two links, no AppNav.
//     Route, not token, decides: a signed-in user who opens /join today sees the
//     public header, and that behaviour is preserved rather than re-litigated
//     here. These three shipped as three separate copies (two of them a
//     character-identical `PublicHeader`); they are one function now.
//
//   AUTHENTICATED -- wordmark + <AppNav/>, plus the search field on /feed only.
//
//   BROWSE, SIGNED OUT (/, /games, /games/[id], /teams/[id], /schools/[id],
//     /rankings -- public-paths.ts) -- <PublicBar/>: wordmark linking home, the four
//     public sections, Log in, and Sign up ONLY while sign-up is open
//     (SIGNUP_ENABLED on the API). Under 768px the sections move into a menu.
//     Signed in, the same pages get the AUTHENTICATED header as before.
//
// THE COLOURS ARE THE PAGE'S, NOT THE HEADER'S: gold by default, navy inside
// .sf-page (look.tsx). No variant here knows which. On a navy page ENTRY and
// AUTHENTICATED also take PublicBar's height, inset and link style (globals.css,
// ".header-row" under .sf-page), so signing in changes the links and not the bar.
//
//   NOTHING -- signed out on an authenticated route. Every such page already
//     `return null`s while `!token`, so rendering chrome above a blank page
//     would be a NEW behaviour, not a preserved one.
//
// THE "Signed in as … · role" LINE IS GONE, markup and all. It was copy-pasted
// into 39 files and hidden at every width by a single `display: none` in
// globals.css, whose comment named this component as the real fix and the
// deletion as part of it. That fact lives in the avatar menu, next to the
// initials that carry the same answer at a glance.
// ============================================================================

import { FormEvent, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { isJoinLandingPath, useAuth } from './auth-context';
import { AppNav } from './nav';
import { isBrowsePage, isPublicPage } from './public-paths';
import { isNavCurrent } from './roles';
import { useSignupEnabled } from './signup-status';
import { EntryLink, SignInLink, SignUpLink } from './sign-in-link';
import { WordmarkText } from './wordmark';
import { useNightlyLeaders } from './leaders/leaders-data';

// The ways in. Kept as a set of exact paths rather than a prefix test on purpose:
// `/apply` is public but `/applicants` is a staff queue, and a startsWith would
// hand the applicant review screen a Sign-in link and no navigation. The public
// BROWSE pages are a separate list (public-paths.ts) and a separate header below.
const ENTRY_ROUTES = new Set(['/login', '/join', '/apply']);

// ---- Search: submit navigates to /search with the query in tow.
//
// MOVED HERE FROM feed/page.tsx UNCHANGED. It has to move -- it lived inside
// that page's `.header-row`, and the header is what left. It is deliberately
// still rendered on /feed ALONE: putting a 260px-floor field into the bar on
// every screen would spend on every page the width this refactor just gave
// back to the nav, and "search everywhere" is a product decision nobody has
// made. ----
function SearchBar() {
  const router = useRouter();
  const [q, setQ] = useState('');

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = q.trim();
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search');
  }

  return (
    <form className="feed-search" onSubmit={onSubmit} role="search">
      <svg
        className="feed-search__icon"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
      <input
        className="feed-search__input"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search games, teams, sports…"
        aria-label="Search games, teams, sports"
      />
      <button className="feed-search__btn" type="submit">
        Search
      </button>
    </form>
  );
}

// ---- THE LOGGED-OUT BAR. Play (2026-12-27) replaces Contests and Arena and is open
// to visitors; each game's button on it goes through sign-up and on to the game
// (play/play-links.ts). Games is shown as Scores. ----
// Leaders (2026-12-29) sits between Scores and Rankings, only while Nightly Leaders has a
// board (leaders/leaders-data.ts).
const PUBLIC_NAV = [
  { href: '/play', label: 'Play' },
  { href: '/games', label: 'Scores' },
  { href: '/leaders', label: 'Leaders', needs: 'leaders' as const },
  { href: '/rankings', label: 'Rankings' },
];

// Log in, and back to this page after -- except from home, which a signed-in visitor
// never sees: there the login page's own landing (by role) is the right one.
function LogIn({ pathname, className }: { pathname: string; className: string }) {
  return pathname === '/'
    ? <Link href="/login" className={className}>Log in</Link>
    : <SignInLink className={className}>Log in</SignInLink>;
}

function SignUp({ pathname, className }: { pathname: string; className: string }) {
  return pathname === '/'
    ? <Link href="/join" className={className}>Sign up</Link>
    : <SignUpLink className={className}>Sign up</SignUpLink>;
}

// For app/not-found.tsx. SiteHeader picks by path and cannot know that a path leads
// nowhere, so signed out it renders nothing there; this fills that gap and only that gap.
export function NotFoundHeader() {
  const pathname = usePathname();
  const { token } = useAuth();
  const signupOpen = useSignupEnabled() === true;
  if (token || isPublicPage(pathname)) return null;
  return <PublicBar pathname={pathname} signupOpen={signupOpen} />;
}

function PublicBar({ pathname, signupOpen }: { pathname: string; signupOpen: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  // The same manners as AppNav's sheet: closes on navigation and Escape, and the
  // page behind does not scroll. Focus goes in with it and comes back out.
  useEffect(() => { setMenuOpen(false); }, [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const opener = menuButton.current;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
      opener?.focus();
    };
  }, [menuOpen]);

  const leaders = useNightlyLeaders();
  const links = (className: string) =>
    PUBLIC_NAV.filter((l) => !('needs' in l) || !!leaders).map((l) => (
      <Link
        key={l.href}
        href={l.href}
        className={className}
        aria-current={isNavCurrent(l.href, pathname) ? 'page' : undefined}
        // Tapping the page you are on changes no pathname, so close here too.
        onClick={() => setMenuOpen(false)}
      >
        {l.label}
      </Link>
    ));

  return (
    <header className="site-bar">
      <div className="site-bar__inner">
        <Link href="/" className="wordmark" aria-label="SharpFoxx home"><WordmarkText /></Link>
        <nav className="site-bar__nav" aria-label="Main">{links('site-bar__link')}</nav>
        <div className="site-bar__auth">
          <LogIn pathname={pathname} className="site-bar__link site-bar__login" />
          {signupOpen && <SignUp pathname={pathname} className="site-bar__join" />}
        </div>
        <button
          ref={menuButton}
          type="button"
          className="nav-hamburger site-bar__menu"
          aria-label="Open menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
        >
          <span className="nav-hamburger__bars" aria-hidden="true" />
        </button>
      </div>
      {menuOpen && (
        <div className="nav-sheet" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="nav-sheet__top">
            <span className="wordmark"><WordmarkText /></span>
            <button
              ref={closeButton}
              type="button"
              className="nav-sheet__close"
              aria-label="Close menu"
              onClick={() => setMenuOpen(false)}
            >
              ✕
            </button>
          </div>
          <nav className="nav-sheet__links" aria-label="Main">
            {links('nav-sheet__link')}
            <LogIn pathname={pathname} className="nav-sheet__link" />
            {signupOpen && <SignUp pathname={pathname} className="nav-sheet__link" />}
          </nav>
        </div>
      )}
    </header>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const { token } = useAuth();
  // null (unknown) hides the Join link exactly as false does -- see signup-status.ts.
  const signupOpen = useSignupEnabled() === true;

  // The QR landing page: the wordmark and nothing else. A fan who scanned a sign
  // has one thing to do there, and a Sign-in link would compete with it.
  if (isJoinLandingPath(pathname)) {
    return (
      <div className="header-row">
        <span className="wordmark"><WordmarkText /></span>
      </div>
    );
  }

  if (ENTRY_ROUTES.has(pathname)) {
    // The login page offers the ways IN; /join and /apply, being those ways, offer
    // the way back. Same bar, different errand. "Join free" only while sign-up is
    // open -- /join itself says when it is closed.
    const isLogin = pathname === '/login';
    return (
      <div className="header-row">
        <Link href="/" className="wordmark"><WordmarkText /></Link>
        {isLogin ? (
          <div className="login-header-links">
            {signupOpen && (
              <EntryLink to="join" className="link-btn">
                New here? Join free →
              </EntryLink>
            )}
            <Link href="/apply" className="link-btn">
              Apply to join
            </Link>
          </div>
        ) : (
          <EntryLink to="login" className="link-btn">
            Sign in
          </EntryLink>
        )}
      </div>
    );
  }

  // A logged-out visitor on a public page, the home page included.
  if (!token && isBrowsePage(pathname)) return <PublicBar pathname={pathname} signupOpen={signupOpen} />;

  // No session on a page that needs one: the page itself renders nothing, and a
  // header floating above nothing is worse than no header.
  if (!token) return null;

  // ONE BAR OF CHROME, and on /feed search rides inside it rather than below.
  // At >=768px it sits between the wordmark and the nav -- the reference
  // layout's single row. Below that it wraps to a second line INSIDE the same
  // bar (see .header-row--search in globals.css): the mobile cluster is already
  // at capacity at 390px, which is why the ⚡ chip drops out under 400px, so
  // there is no room to put a field beside it.
  const withSearch = pathname === '/feed';
  return (
    <div className={`header-row${withSearch ? ' header-row--search' : ''}`}>
      {/* Home, where a signed-in fan's games lead (2026-12-29). */}
      <Link href="/" className="wordmark" aria-label="SharpFoxx home"><WordmarkText /></Link>
      {withSearch && <SearchBar />}
      <AppNav />
    </div>
  );
}
