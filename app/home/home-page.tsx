'use client';

// THE PUBLIC HOME (rebuilt 2026-12-27 to the "Play free bingo" mockup) -- the page at
// /, for logged-out visitors. A signed-in visitor never sees it: app/page.tsx
// redirects them to their role's landing first. The site header (site-header.tsx)
// and its menu are not drawn here and are unchanged.
//
// EVERY GAME AND NAME ON THIS PAGE COMES FROM THE API. A section with nothing real to
// show says so, or is hidden; nothing is made up. The one static block is the sample
// card (sample-card.tsx), built from real library squares and labelled as a sample.
// Copy rules: never say squares fill in live, never mention prizes.
//
// THE SECTIONS, IN ORDER, AND WHAT EACH READS (all through home-data.ts):
//   Hero + sample card   the bingo read below, for the headline and the button
//   Find your school     GET /school-lookup (school-finder.tsx)
//   Bingo games          GET /events?bingo=open
//   More to play today   GET /arena/open-today
//   Just happened        GET /arena/square-bingo/feed?hours=24 (deployed); hidden
//                        when there are no winners, as before the rebuild
//   Scores               GET /events, today ET, minus the games the bingo list shows
//   Footer               static links, unchanged
// The first three new reads are NOT DEPLOYED YET (API spec approved 2026-12-27, built
// after the picks fix). Until they are: the bingo list, More to play today and Find
// your school are hidden, the headline is the generic one, and "Get my free card"
// goes to sign-up. On localhost, ?mock=<scenario> shows every state (home-mock.ts).
//
// WHERE THE BUTTONS GO: the same helper as the Play page (play/play-links.ts). A bingo
// button goes to that game's card screen, through /join?next=... when logged out (the
// join page offers "Sign in" with the same next while sign-up is closed). The hero's
// button, before any bingo game is known, goes to /join.
//
// Colours: the --sf-* tokens and .sf-page (look.tsx), plus the .pubhome section in
// globals.css. Blaze is the one accent; Spark (--sf-live) means LIVE only.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BingoFeedItem, EventListItem, etTime, OpenToday, SQUARE_BINGO_PATTERN_LABELS, startLabel, teamLabel } from '../api';
import { useAuth } from '../auth-context';
import { SchoolFinder } from './school-finder';
import { SampleCard } from './sample-card';
import { BingoDay, bingoWhen, dayWord, homeSource, pickBingoDay, scoresList } from './home-data';
import { bingoCardHref, gamePath, playHref } from '../play/play-links';

const BINGO_CARDS = 6;
const SCORE_ROWS = 12;
const FEED_HOURS = 24;
const FEED_ITEMS = 8;

type Load<T> = { state: 'loading' } | { state: 'error' } | { state: 'missing' } | { state: 'ok'; value: T };

function logDev(what: string, err: unknown) {
  if (process.env.NODE_ENV !== 'production') console.error(`home: ${what}`, err);
}

function useHomeData(now: Date) {
  const [bingo, setBingo] = useState<Load<BingoDay | null>>({ state: 'loading' });
  const [open, setOpen] = useState<Load<OpenToday>>({ state: 'loading' });
  const [today, setToday] = useState<Load<EventListItem[]>>({ state: 'loading' });
  useEffect(() => {
    let live = true;
    homeSource().then((src) => {
      src.bingoGames(now)
        .then((r) => { if (live) setBingo(r.kind === 'missing' ? { state: 'missing' } : { state: 'ok', value: pickBingoDay(r.items, now) }); })
        .catch((err) => { logDev('bingo games failed to load', err); if (live) setBingo({ state: 'error' }); });
      src.openToday()
        .then((r) => { if (live) setOpen(r.kind === 'missing' ? { state: 'missing' } : { state: 'ok', value: r.open }); })
        .catch((err) => { logDev('open today failed to load', err); if (live) setOpen({ state: 'error' }); });
      src.todayGames(now)
        .then((items) => { if (live) setToday({ state: 'ok', value: items }); })
        .catch((err) => { logDev('today\'s games failed to load', err); if (live) setToday({ state: 'error' }); });
    });
    return () => { live = false; };
  }, [now]);
  return { bingo, open, today };
}

function possessive(word: string): string {
  return word === 'Today' || word === 'Tonight' ? `${word.toLowerCase()}’s` : `${word}’s`;
}

// ---- hero + sample card ---------------------------------------------------------
function Hero({ day, now, signedIn }: { day: BingoDay | null; now: Date; signedIn: boolean }) {
  const first = day?.games[0] ?? null;
  const title = first && day ? `Play free bingo on ${possessive(dayWord(first, day.day, now))} game.` : 'Play free bingo on college basketball.';
  // The next game that has bingo: its card. With none known (loading, missing, failed
  // or empty): /join, which offers "Sign in" too while sign-up is closed.
  const href = first ? bingoCardHref(first.id, signedIn) : signedIn ? '/play' : '/join';
  return (
    <section className="pubhome-hero pubhome-hero--bingo" aria-labelledby="home-hero-title">
      <div className="pubhome-hero-copy">
        <h1 id="home-hero-title" className="pubhome-hero-title">{title}</h1>
        <p className="pubhome-hero-sub">Get your card before tip-off. Watch the game. After the final, see every square you hit.</p>
        <div className="pubhome-hero-ctas">
          <Link href={href} className="pubhome-btn-primary-lg">Get my free card</Link>
        </div>
        <p className="pubhome-hero-fine">Free to play. You must be 18 or older.</p>
      </div>
      <div className="pubhome-hero-card">
        <SampleCard />
      </div>
    </section>
  );
}

// ---- bingo games ------------------------------------------------------------------
function BingoGames({ load, now, signedIn }: { load: Load<BingoDay | null>; now: Date; signedIn: boolean }) {
  if (load.state === 'missing') return null;
  const day = load.state === 'ok' ? load.value : null;
  const first = day?.games[0] ?? null;
  const title = first && day ? `${dayWord(first, day.day, now)}’s bingo games` : 'Bingo games';
  return (
    <section className="pubhome-section" aria-labelledby="home-bingo">
      <div className="pubhome-section-head">
        <h2 id="home-bingo" className="pubhome-section-title">{title}</h2>
        {load.state === 'ok' && <Link href="/games?sport=basketball" className="pubhome-section-link">All basketball games <span aria-hidden="true">→</span></Link>}
      </div>
      {load.state === 'loading' && <p className="pubhome-muted" aria-live="polite">Loading bingo games…</p>}
      {load.state === 'error' && (
        <p className="pubhome-muted">Bingo games couldn&rsquo;t be loaded. <Link href="/games?sport=basketball" className="pubhome-inline-link">Browse basketball games</Link>.</p>
      )}
      {load.state === 'ok' && !day && (
        <p className="pubhome-muted">No bingo games on the schedule this week. <Link href="/games?sport=basketball" className="pubhome-inline-link">Browse basketball games</Link>.</p>
      )}
      {day && (
        <>
          <ul className="pubhome-bingo-grid">
            {day.games.slice(0, BINGO_CARDS).map((e) => {
              const name = `${teamLabel(e.awayInstitution, e.awayTeam) || 'Away team'} ${e.neutralSite ? 'vs' : 'at'} ${teamLabel(e.homeInstitution, e.homeTeam) || 'Home team'}`;
              return (
                <li key={e.id} className="pubhome-bingo-game">
                  <div className="pubhome-bingo-text">
                    <h3 className="pubhome-bingo-name">{name}</h3>
                    <p className="pubhome-bingo-when">{bingoWhen(e, now)}</p>
                  </div>
                  <Link href={bingoCardHref(e.id, signedIn)} className="pubhome-btn-primary" aria-label={`Get my card for ${name}`}>Get my card</Link>
                </li>
              );
            })}
          </ul>
          {day.games.length > BINGO_CARDS && (
            <Link href="/games?sport=basketball" className="pubhome-more-link">
              {day.games.length - BINGO_CARDS} more bingo game{day.games.length - BINGO_CARDS === 1 ? '' : 's'} in all basketball games <span aria-hidden="true">→</span>
            </Link>
          )}
        </>
      )}
    </section>
  );
}

// ---- more to play today -------------------------------------------------------------
// Pick'em and Score Squares go straight to the open contest when open-today names it,
// else to the contests lobby (play/play-links.ts).
const GAMES: ReadonlyArray<{ key: 'pickem' | 'oracle' | 'squares'; name: string; how: string; cta: string }> = [
  { key: 'pickem', name: 'Pick’em', how: 'Pick the winner of every game tonight. A new slate opens each day at noon ET.', cta: 'Make my picks' },
  { key: 'oracle', name: 'Beat the Oracle', how: 'The Oracle picks one game a day. Agree or disagree, and see who was right.', cta: 'See today’s pick' },
  { key: 'squares', name: 'Score Squares', how: 'Claim a square on tonight’s game for 25 points. New fans start with 1,000.', cta: 'Pick my square' },
];

// Only games the API says are open. Hidden while loading, when the read is missing or
// fails (logged in development), and when nothing is open: never a guess.
function MoreToPlay({ load, signedIn }: { load: Load<OpenToday>; signedIn: boolean }) {
  if (load.state !== 'ok') return null;
  const open = GAMES.filter((g) => load.value[g.key]);
  if (open.length === 0) return null;
  return (
    <section className="pubhome-section" aria-labelledby="home-more">
      <div className="pubhome-section-head">
        <h2 id="home-more" className="pubhome-section-title">More to play today</h2>
        <Link href="/play" className="pubhome-section-link">Everything you can play <span aria-hidden="true">→</span></Link>
      </div>
      <ul className="pubhome-play-grid">
        {open.map((g) => {
          const path = gamePath(g.key, load.value);
          return (
            <li key={g.key} className="pubhome-play-item">
              <h3 className="pubhome-play-name">{g.name}</h3>
              <p className="pubhome-play-how">{g.how}</p>
              <Link href={playHref(path, signedIn)} className="pubhome-inline-link pubhome-play-cta">{g.cta}</Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---- just happened -------------------------------------------------------------------
// The Square Bingo winners feed, restored 2026-12-27 as it was before the rebuild.
// Renders NOTHING -- not a heading, not a box, not a gap -- while loading, when the
// endpoint 404s, when the list is empty, and when the read fails (logged in
// development, so a broken feed and a quiet night can still be told apart).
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
    homeSource()
      .then((src) => src.bingoFeed(FEED_HOURS))
      .then((r) => { if (live) setItems(r.kind === 'items' ? r.items : []); })
      .catch((err) => { logDev('square bingo feed failed', err); if (live) setItems([]); });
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

// ---- scores and other games -----------------------------------------------------------
function scoreText(e: EventListItem): string {
  const has = e.homeScore !== null && e.awayScore !== null;
  if (e.status === 'live') return has ? `Live · ${e.awayScore}–${e.homeScore}` : 'Live';
  if (e.status === 'final') return has ? `Final · ${e.awayScore}–${e.homeScore}` : 'Final';
  return startLabel(e.scheduledAt, e.startTimeTba, (iso) => etTime(iso, { zone: true }));
}

function Scores({ today, bingo }: { today: Load<EventListItem[]>; bingo: Load<BingoDay | null> }) {
  // Wait for the bingo list too, so a game never shows in both sections.
  const loading = today.state === 'loading' || bingo.state === 'loading';
  const shown = new Set(bingo.state === 'ok' && bingo.value ? bingo.value.games.slice(0, BINGO_CARDS).map((e) => e.id) : []);
  const rows = !loading && today.state === 'ok' ? scoresList(today.value, shown) : [];
  return (
    <section className="pubhome-section" aria-labelledby="home-scores">
      <div className="pubhome-section-head">
        <h2 id="home-scores" className="pubhome-section-title pubhome-section-title--sm">Scores and other games</h2>
        <Link href="/games" className="pubhome-section-link">All scores <span aria-hidden="true">→</span></Link>
      </div>
      {loading && <p className="pubhome-muted" aria-live="polite">Loading today&rsquo;s games…</p>}
      {!loading && today.state === 'error' && (
        <p className="pubhome-muted">Today&rsquo;s games couldn&rsquo;t be loaded. <Link href="/games" className="pubhome-inline-link">Browse all games</Link>.</p>
      )}
      {!loading && today.state === 'ok' && rows.length === 0 && <p className="pubhome-muted">No other games today.</p>}
      {rows.length > 0 && (
        <ul className="pubhome-score-list">
          {rows.slice(0, SCORE_ROWS).map((e) => (
            <li key={e.id}>
              <Link href={`/games/${e.id}`} className="pubhome-score-row">
                <span className="pubhome-score-name">
                  {teamLabel(e.awayInstitution, e.awayTeam) || 'Away team'} {e.neutralSite ? 'vs' : 'at'} {teamLabel(e.homeInstitution, e.homeTeam) || 'Home team'}
                </span>
                <span className={e.status === 'live' ? 'pubhome-score-when is-live' : 'pubhome-score-when'}>{scoreText(e)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---- footer (unchanged links) ---------------------------------------------------------
function Footer() {
  return (
    <footer className="pubhome-footer">
      <div className="pubhome-footer-inner">
        <Link href="/" className="wordmark pubhome-footer-mark">
          Sharp<span className="wordmark__foxx">Foxx</span>
        </Link>
        <nav className="pubhome-footer-nav" aria-label="Footer">
          <Link href="/games" className="pubhome-footer-link">Scores</Link>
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
  // A signed-in visitor is normally redirected before this page draws (app/page.tsx);
  // the buttons still follow the session, as on the Play page.
  const { token } = useAuth();
  const signedIn = !!token;
  const [now] = useState(() => new Date());
  const { bingo, open, today } = useHomeData(now);
  return (
    <div className="pubhome">
      <main className="pubhome-main">
        <Hero day={bingo.state === 'ok' ? bingo.value : null} now={now} signedIn={signedIn} />
        {/* Renders nothing until the API serves GET /school-lookup. */}
        <SchoolFinder />
        <BingoGames load={bingo} now={now} signedIn={signedIn} />
        <MoreToPlay load={open} signedIn={signedIn} />
        <JustHappened />
        <Scores today={today} bingo={bingo} />
      </main>
      <Footer />
    </div>
  );
}
