'use client';

// THE PUBLIC HOME (2026-12-16) -- the designed page at /, for logged-out visitors.
// A signed-in visitor never sees it: app/page.tsx redirects them first.
//
// EVERY NUMBER AND NAME ON THIS PAGE COMES FROM THE API, and a section that has
// nothing real to show shrinks to what it has, or to nothing. No sample values,
// no placeholders, no invented counts. Specifically NOT here, because no data
// exists for them: rankings next to team names (the NAIA parser strips them),
// "N playing" counts, entry counts, countdowns, records, a game clock, and the
// Square Bingo availability chip (its rule -- cardWindow in the API -- needs a
// league and live-capture state that no public read carries).
//
// THE SECTIONS AND WHAT EACH READS:
//   Top bar        GET /auth/signup-status (via useSignupEnabled) for Sign up
//   Hero           static copy
//   TONIGHT        GET /events (public): today's ET slate, live first
//   OPEN NOW       static cards for contests verified live on 2026-12-16; no reads,
//                  because every contest read needs a session today
//   JUST HAPPENED  GET /arena/square-bingo/feed?hours=24 (public). 404 until the
//                  API ships it: renders NOTHING, no box, no gap
//   Sign-up band   GET /auth/signup-status; hidden entirely when sign-up is off
//   Footer         static links to pages that exist
//
// Colours: one accent (Blaze) and one cyan (Spark) that means LIVE and nothing
// else. Styles: the .pubhome section at the end of globals.css.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BingoFeedItem,
  EventListItem,
  etDateKey,
  etTime,
  etWallClockToIso,
  getBingoFeed,
  getGames,
  SQUARE_BINGO_PATTERN_LABELS,
  startLabel,
  teamLabel,
} from '../api';
import { useSignupEnabled } from '../signup-status';

// How many game cards TONIGHT shows before handing off to /games.
const TONIGHT_CARDS = 12;
const FEED_HOURS = 24;
const FEED_ITEMS = 8;

// ---- top bar ----------------------------------------------------------------
function TopBar({ signupOpen }: { signupOpen: boolean }) {
  return (
    <header className="pubhome-top-bar">
      <div className="pubhome-top-bar-inner">
        <Link href="/" className="pubhome-wordmark" aria-label="SharpFoxx home">
          Sharp<span className="pubhome-wordmark-accent">Foxx</span>
        </Link>
        <nav className="pubhome-nav" aria-label="Main">
          <Link href="/games" className="pubhome-nav-link">Games</Link>
          <Link href="/rankings" className="pubhome-nav-link">Rankings</Link>
        </nav>
        <div className="pubhome-auth-links">
          <Link href="/login" className="pubhome-btn-ghost">Log in</Link>
          {signupOpen && <Link href="/join" className="pubhome-btn-primary">Sign up</Link>}
        </div>
      </div>
    </header>
  );
}

// ---- hero -------------------------------------------------------------------
function Hero({ signupOpen }: { signupOpen: boolean }) {
  return (
    <section className="pubhome-hero" aria-labelledby="home-hero-title">
      <h1 id="home-hero-title" className="pubhome-hero-title">Play along with tonight&rsquo;s games.</h1>
      <p className="pubhome-hero-sub">
        Free bingo, pick&rsquo;em and contests, built on real college box scores.
      </p>
      {signupOpen && (
        <div className="pubhome-hero-ctas">
          <Link href="/join" className="pubhome-btn-primary-lg">Sign up free</Link>
        </div>
      )}
    </section>
  );
}

// ---- TONIGHT ------------------------------------------------------------------
// Today's ET slate, live first then soonest (the API's order). The window opens at
// ET midnight -- or four hours ago, if that is earlier, so a late game still live
// just after midnight stays on the page -- and closes at the end of today ET.
function tonightWindow(now: Date): { dateFrom: string; dateTo: string; today: string } | null {
  const today = etDateKey(now.toISOString());
  const midnight = today ? etWallClockToIso(`${today}T00:00:00`) : null;
  const end = today ? etWallClockToIso(`${today}T23:59:59`) : null;
  if (!today || !midnight || !end) return null;
  const fourHoursAgo = new Date(now.getTime() - 4 * 3600_000).toISOString();
  return { dateFrom: fourHoursAgo < midnight ? fourHoursAgo : midnight, dateTo: end, today };
}

type Load<T> = { state: 'loading' } | { state: 'error' } | { state: 'ok'; value: T };

function useTonight(): Load<EventListItem[]> {
  const [load, setLoad] = useState<Load<EventListItem[]>>({ state: 'loading' });
  useEffect(() => {
    let live = true;
    const now = new Date();
    const win = tonightWindow(now);
    if (!win) { setLoad({ state: 'error' }); return; }
    getGames(null, { status: 'scheduled,live', upcomingOnly: true, dateFrom: win.dateFrom, dateTo: win.dateTo, limit: 100 })
      .then((page) => {
        if (!live) return;
        // upcomingOnly is applied here as well: an API build that does not know it
        // answers with past-kickoff scheduled games, which are not "tonight".
        const items = page.items.filter((e) =>
          e.status === 'live' ||
          (e.status === 'scheduled' && (e.startTimeTba ? etDateKey(e.scheduledAt) === win.today : new Date(e.scheduledAt) > now)));
        setLoad({ state: 'ok', value: items });
      })
      .catch((err) => {
        if (!live) return;
        if (process.env.NODE_ENV !== 'production') console.error('home: tonight\'s games failed to load', err);
        setLoad({ state: 'error' });
      });
    return () => { live = false; };
  }, []);
  return load;
}

function GameCard({ e }: { e: EventListItem }) {
  const isLive = e.status === 'live';
  const home = teamLabel(e.homeInstitution, e.homeTeam);
  const away = teamLabel(e.awayInstitution, e.awayTeam);
  const sep = e.neutralSite ? 'vs' : '@';
  const showScore = isLive && e.homeScore !== null && e.awayScore !== null;
  const when = startLabel(e.scheduledAt, e.startTimeTba, (iso) => etTime(iso, { zone: true }));
  return (
    <li className="pubhome-game-item">
      <Link
        href={`/games/${e.id}`}
        className={isLive ? "pubhome-game-card pubhome-game-card-live" : "pubhome-game-card"}
        aria-label={`${away} ${sep} ${home}, ${isLive ? 'live now' : when}`}
      >
        <div className="pubhome-game-status">
          {isLive ? (
            <span className="pubhome-live-tag"><span className="pubhome-live-dot" aria-hidden="true" />LIVE</span>
          ) : (
            <span className="pubhome-game-time">{when}</span>
          )}
        </div>
        <div className="pubhome-teams">
          <div className="pubhome-team-row">
            <span className="pubhome-team-name">{away || 'Away team'}</span>
            {showScore && <span className="pubhome-score">{e.awayScore}</span>}
          </div>
          <div className="pubhome-team-row">
            <span className="pubhome-team-name"><span className="pubhome-sep" aria-hidden="true">{sep} </span>{home || 'Home team'}</span>
            {showScore && <span className="pubhome-score">{e.homeScore}</span>}
          </div>
        </div>
        {/* hasOpenPicks is real and public (a pick question is open on this game
            right now). No Square Bingo chip: see the header. */}
        {e.hasOpenPicks === true && (
          <div className="pubhome-chips"><span className="pubhome-chip">Pick&rsquo;em open</span></div>
        )}
      </Link>
    </li>
  );
}

function Tonight() {
  const load = useTonight();
  return (
    <section id="tonight" className="pubhome-section" aria-labelledby="home-tonight">
      <div className="pubhome-section-head">
        <h2 id="home-tonight" className="pubhome-section-title">Tonight</h2>
        <Link href="/games" className="pubhome-section-link">All games <span aria-hidden="true">→</span></Link>
      </div>
      {load.state === 'loading' && <p className="pubhome-muted" aria-live="polite">Loading tonight&rsquo;s games…</p>}
      {load.state === 'error' && (
        <p className="pubhome-muted">Tonight&rsquo;s games couldn&rsquo;t be loaded. <Link href="/games" className="pubhome-inline-link">Browse all games</Link>.</p>
      )}
      {load.state === 'ok' && load.value.length === 0 && (
        <p className="pubhome-muted">No games on the schedule tonight. <Link href="/games" className="pubhome-inline-link">Browse all games</Link>.</p>
      )}
      {load.state === 'ok' && load.value.length > 0 && (
        <>
          <ul className="pubhome-game-grid">
            {load.value.slice(0, TONIGHT_CARDS).map((e) => <GameCard key={e.id} e={e} />)}
          </ul>
          <Link href="/games" className="pubhome-more-link">See every game <span aria-hidden="true">→</span></Link>
        </>
      )}
    </section>
  );
}

// ---- OPEN NOW -----------------------------------------------------------------
// One card per contest VERIFIED LIVE against production (read-only) on 2026-12-16.
// Checked: Pick'em (a nightly contest, "Tonight's Pick'em", opened by the API at
// noon ET every day), Survivor (none open: all four ever run are final) and The
// Oracle (no day scheduled since 2026-12-12). Only Pick'em has a card. When a
// contest comes back, add its card here; when public contest reads exist, entry
// counts and deadlines plug into these cards from the API -- never typed in.
interface OpenContest { key: string; name: string; how: string; next: string }
const OPEN_CONTESTS: OpenContest[] = [
  {
    key: 'pickem',
    name: 'Tonight’s Pick’em',
    how: 'Pick the winner of every game on tonight’s slate before it starts. Free to enter, scored in points; a new slate opens every day at noon ET.',
    next: '/contests',
  },
];

function OpenNow({ signupOpen }: { signupOpen: boolean }) {
  if (OPEN_CONTESTS.length === 0) return null;
  return (
    <section className="pubhome-section" aria-labelledby="home-open-now">
      <div className="pubhome-section-head">
        <h2 id="home-open-now" className="pubhome-section-title">Open now</h2>
      </div>
      <ul className="pubhome-contest-grid">
        {OPEN_CONTESTS.map((c) => (
          <li key={c.key} className="pubhome-contest-card">
            <h3 className="pubhome-contest-name">{c.name}</h3>
            <p className="pubhome-contest-how">{c.how}</p>
            <div className="pubhome-contest-ctas">
              {signupOpen && <Link href="/join" className="pubhome-btn-primary">Sign up to play</Link>}
              <Link href={`/login?next=${encodeURIComponent(c.next)}`} className={signupOpen ? "pubhome-btn-ghost" : "pubhome-btn-primary"}>
                {signupOpen ? 'Log in' : 'Log in to play'}
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---- JUST HAPPENED -------------------------------------------------------------
// The Square Bingo feed. Renders NOTHING -- not a heading, not a box, not a gap --
// while loading, when the endpoint 404s (not deployed yet: "no activity"), when
// the list is empty, and when the read fails (logged in development, so a broken
// feed and a quiet night can still be told apart).
function relativeTime(iso: string, now: number): string {
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  return `${hours} hr${hours === 1 ? '' : 's'} ago`;
}
function joinWords(xs: string[]): string {
  return xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}
// Pattern names from the app's one label table. A pattern it has no name for is
// dropped, never shown as its wire key; an item with no named pattern is dropped.
function feedSentence(item: BingoFeedItem): string | null {
  const names = item.patterns.map((p) => SQUARE_BINGO_PATTERN_LABELS[p]).filter((n): n is string => !!n);
  if (names.length === 0 || !item.home || !item.away) return null;
  return `A fan at ${item.away} @ ${item.home} hit ${joinWords(names)}.`;
}

function JustHappened() {
  const [items, setItems] = useState<BingoFeedItem[] | null>(null);
  useEffect(() => {
    let live = true;
    getBingoFeed(FEED_HOURS)
      .then((r) => { if (live) setItems(r.kind === 'items' ? r.items : []); })
      .catch((err) => {
        if (process.env.NODE_ENV !== 'production') console.error('home: square bingo feed failed', err);
        if (live) setItems([]);
      });
    return () => { live = false; };
  }, []);
  if (!items) return null;
  const now = Date.now();
  const rows = items
    .map((item) => ({ item, text: feedSentence(item) }))
    .filter((r): r is { item: BingoFeedItem; text: string } => r.text !== null)
    .slice(0, FEED_ITEMS);
  if (rows.length === 0) return null;
  return (
    <section className="pubhome-section" aria-labelledby="home-just-happened">
      <div className="pubhome-section-head">
        <h2 id="home-just-happened" className="pubhome-section-title">Just happened</h2>
      </div>
      <ul className="pubhome-feed-list">
        {rows.map(({ item, text }, i) => (
          <li key={`${item.eventId}-${item.recordedAt}-${i}`} className="pubhome-feed-item">
            <Link href={`/games/${item.eventId}`} className="pubhome-feed-link">
              <span className="pubhome-feed-text">{text}</span>
              <span className="pubhome-feed-meta">
                {item.corrected && (
                  <span className="pubhome-corrected" title="This result changed after a box score correction">Corrected</span>
                )}
                <time dateTime={item.recordedAt}>{relativeTime(item.recordedAt, now)}</time>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---- sign-up band, footer -----------------------------------------------------
function SignupBand({ signupOpen }: { signupOpen: boolean }) {
  if (!signupOpen) return null;
  return (
    <section className="pubhome-band" aria-labelledby="home-signup">
      <h2 id="home-signup" className="pubhome-band-title">It&rsquo;s free, and it takes a minute.</h2>
      <p className="pubhome-band-sub">You must be 18 or older to play.</p>
      <Link href="/join" className="pubhome-btn-primary-lg">Sign up free</Link>
    </section>
  );
}

function Footer() {
  return (
    <footer className="pubhome-footer">
      <div className="pubhome-footer-inner">
        <Link href="/" className="pubhome-wordmark">
          Sharp<span className="pubhome-wordmark-accent">Foxx</span>
        </Link>
        <nav className="pubhome-footer-nav" aria-label="Footer">
          <Link href="/games" className="pubhome-footer-link">Games</Link>
          <Link href="/rankings" className="pubhome-footer-link">Rankings</Link>
          <Link href="/login" className="pubhome-footer-link">Log in</Link>
          <Link href="/terms" className="pubhome-footer-link">Terms</Link>
        </nav>
        <p className="pubhome-footer-note">Scores and stats from each school&rsquo;s official athletics site.</p>
      </div>
    </footer>
  );
}

export function HomePage() {
  // null (unknown) and false both read as closed: no Sign up control until the
  // API says yes (signup-status.ts).
  const signupOpen = useSignupEnabled() === true;
  return (
    <div className="pubhome">
      <TopBar signupOpen={signupOpen} />
      <main className="pubhome-main">
        <Hero signupOpen={signupOpen} />
        <Tonight />
        <OpenNow signupOpen={signupOpen} />
        <JustHappened />
        <SignupBand signupOpen={signupOpen} />
      </main>
      <Footer />
    </div>
  );
}
