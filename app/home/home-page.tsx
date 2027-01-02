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
//   My games             signed in only, first (GET /events/mine)
//   Hero + sample card   the bingo read below, for the headline and the button; under the
//                        button, a new fan's starting points (open-today's newFanPoints)
//   Call Your Shot       2026-12-31: one real shot from today's games (shot/featured.tsx), out of
//                        open-today's `callYourShot`, so no extra read. Hidden when the switch
//                        is off or no game is left today. Not ready yet: an invitation holds
//                        its place and the page asks again
//   Seven ways to play   2026-12-30: every game Play lists, as compact tiles, open first, closed
//                        ones saying when they open (play/six-games.tsx), then one line
//                        naming the coming games and "See every game" (Play). It replaced
//                        "More to play today": the full cards live on Play only.
//   Find your school     GET /school-lookup (school-finder.tsx)
//   Bingo games          GET /events?bingo=open
//   Last night's leaders GET /leaders/nightly (home-leaders.tsx); hidden when off or empty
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

import { StatsNewsList } from '../stats/news-list';
import { Fragment, useEffect, useState } from 'react';
import Link from 'next/link';
import { BingoFeedItem, EventListItem, etTime, OpenToday, SQUARE_BINGO_PATTERN_LABELS, startLabel, teamLabel, ChallengePromo } from '../api';
import { useAuth } from '../auth-context';
import { getMyGames, getWeeklySurvivor, MyGames, WeeklySurvivor } from '../api';
import { GameCardGrid } from '../game-card';
import { MyGamesSections } from '../my-games-sections';
import { MySurvivor } from '../survivor/my-survivor';
import { ChallengeCard } from '../challenge/challenge-card';
import { MyPlayoffBracket, useMyPlayoffBracket } from '../bracket/bracket-promo';
import { useShotRefresh } from '../shot/use-shot-refresh';
import { SchoolFinder } from './school-finder';
import { SampleCard } from './sample-card';
import { BingoDay, bingoDayGames, bingoDayOf, BingoSport, bingoSportOf, bingoWhen, dayWord, homeSource, pickBingoDay, scoresList } from './home-data';
import { startWord } from '../start-words';
import { useTipClock } from '../play/cards-open';
import { bingoCardHref, playHref } from '../play/play-links';
import { SixGrid, sixTiles, waysTitle } from '../play/six-games';
import { comingLine } from '../play/coming-next';
import { FeaturedShot } from '../shot/featured';
import { HomeLeaders } from './home-leaders';

const BINGO_CARDS = 6;
const SCORE_ROWS = 6;
const FEED_HOURS = 24;
const FEED_ITEMS = 8;
const SHOT_RETRY_MS = [1_500, 3_000, 6_000, 12_000];

type Load<T> = { state: 'loading' } | { state: 'error' } | { state: 'missing' } | { state: 'ok'; value: T };

function logDev(what: string, err: unknown) {
  if (process.env.NODE_ENV !== 'production') console.error(`home: ${what}`, err);
}

// pick: which day's bingo games to show. The new home page brings its own rule (pickProFirst).
export function useHomeData(now: Date, token: string | null, pick = pickBingoDay) {
  const [bingo, setBingo] = useState<Load<BingoDay | null>>({ state: 'loading' });
  const [open, setOpen] = useState<Load<OpenToday>>({ state: 'loading' });
  const [today, setToday] = useState<Load<EventListItem[]>>({ state: 'loading' });
  useEffect(() => {
    let live = true;
    homeSource().then((src) => {
      src.bingoGames(now, token)
        .then((r) => { if (live) setBingo(r.kind === 'missing' ? { state: 'missing' } : { state: 'ok', value: pick(r.items, now) }); })
        .catch((err) => { logDev('bingo games failed to load', err); if (live) setBingo({ state: 'error' }); });
      src.openToday()
        .then((r) => { if (live) setOpen(r.kind === 'missing' ? { state: 'missing' } : { state: 'ok', value: r.open }); })
        .catch((err) => { logDev('open today failed to load', err); if (live) setOpen({ state: 'error' }); });
      src.todayGames(now, token)
        .then((items) => { if (live) setToday({ state: 'ok', value: items }); })
        .catch((err) => { logDev('today\'s games failed to load', err); if (live) setToday({ state: 'error' }); });
    });
    return () => { live = false; };
  }, [now, token, pick]);
  // The featured shot wasn't ready (the API just restarted): ask again, four times at most, and take
  // only the shot from the answer, so nothing else on the page moves.
  const pending = open.state === 'ok' && !!open.value.callYourShot?.pending;
  useEffect(() => {
    if (!pending) return;
    let live = true; let timer: ReturnType<typeof setTimeout>;
    const ask = (i: number) => {
      if (i === SHOT_RETRY_MS.length) return;
      timer = setTimeout(async () => {
        const r = await homeSource().then((src) => src.openToday(true)).catch((err) => { logDev('the featured shot failed to load', err); return null; });
        if (!live) return;
        const shot = r?.kind === 'ok' ? r.open.callYourShot : null;
        if (shot && !shot.pending) setOpen((o) => (o.state === 'ok' ? { state: 'ok', value: { ...o.value, callYourShot: shot } } : o));
        else ask(i + 1);
      }, SHOT_RETRY_MS[i]);
    };
    ask(0);
    return () => { live = false; clearTimeout(timer); };
  }, [pending]);
  return { bingo, open, today };
}

function possessive(word: string): string {
  return word === 'Today' || word === 'Tonight' ? `${word.toLowerCase()}’s` : `${word}’s`;
}

// ---- hero + sample card ---------------------------------------------------------
function Hero({ day, now, signedIn, newFanPoints }: { day: BingoDay | null; now: Date; signedIn: boolean; newFanPoints: number | null }) {
  // Signed in, the games carry the fan's chips: the button is for the next game they have
  // no card on. Every game that day already carded: "See my card" for the first of them.
  // Basketball first, then the NFL and NHL games listed beside it.
  const games = bingoDayGames(day);
  const open = games.find((g) => g.chips?.bingo?.state !== 'in') ?? null;
  const held = open ? null : games[0] ?? null;
  const first = open ?? held;
  // Already carded on every game that day: the headline says so instead of offering a card.
  const title = held && day ? `Your card is in for ${possessive(dayWord(held, bingoDayOf(day, held), now))} game.`
    : first && day ? `Play free bingo on ${possessive(dayWord(first, bingoDayOf(day, first), now))} game.` : 'Play free bingo on college basketball.';
  const sub = held ? 'Watch the game. After the final, see every square you hit.'
    : `Get your card before ${startWord(first?.sport)}. Watch the game. After the final, see every square you hit.`;
  // The next game that has bingo: its card. With none known (loading, missing, failed
  // or empty): /join, which offers "Sign in" too while sign-up is closed.
  const href = first ? bingoCardHref(first.id, signedIn) : signedIn ? '/play' : '/join';
  const label = held ? 'See my card' : 'Get my free card';
  // Signed in, name the game the button is for, so it never reads as the one they already hold.
  const forGame = signedIn && first
    ? `${held ? 'Your card for' : 'For'} ${first.gameLabel ? `${first.gameLabel.word}: ` : ''}${teamLabel(first.awayInstitution, first.awayTeam) || 'Away team'} ${first.neutralSite ? 'vs' : 'at'} ${teamLabel(first.homeInstitution, first.homeTeam) || 'Home team'}, ${bingoWhen(first, now)}.`
    : null;
  return (
    <section className="pubhome-hero pubhome-hero--bingo" aria-labelledby="home-hero-title">
      <div className="pubhome-hero-copy">
        <h1 id="home-hero-title" className="pubhome-hero-title">{title}</h1>
        <p className="pubhome-hero-sub">{sub}</p>
        <div className="pubhome-hero-ctas">
          <Link href={href} className={held ? 'pubhome-btn-ghost' : 'pubhome-btn-primary-lg'}>{label}</Link>
        </div>
        {/* The wallet's real starting balance; left out when the API doesn't send it. */}
        {!signedIn && newFanPoints && <p className="pubhome-hero-start">New fans start with {newFanPoints.toLocaleString('en-US')} points.</p>}
        {forGame && <p className="pubhome-hero-fine">{forGame}</p>}
        <p className="pubhome-hero-fine">Free to play. You must be 18 or older.</p>
      </div>
      <div className="pubhome-hero-card">
        <SampleCard />
      </div>
    </section>
  );
}

// ---- bingo games ------------------------------------------------------------------
function BingoGrid({ games, sport, now, signedIn, max = BINGO_CARDS }: { games: EventListItem[]; sport: BingoSport; now: Date; signedIn: boolean; max?: number }) {
  return (
    <>
      <ul className="pubhome-bingo-grid">
        {games.slice(0, max).map((e) => {
          const name = `${e.gameLabel ? `${e.gameLabel.word}: ` : ''}${teamLabel(e.awayInstitution, e.awayTeam) || 'Away team'} ${e.neutralSite ? 'vs' : 'at'} ${teamLabel(e.homeInstitution, e.homeTeam) || 'Home team'}`;
          return (
            <li key={e.id} className="pubhome-bingo-game">
              <div className="pubhome-bingo-text">
                <h3 className="pubhome-bingo-name">{name}</h3>
                <p className="pubhome-bingo-when">{bingoWhen(e, now)}</p>
              </div>
              {e.chips?.bingo?.state === 'in'
                ? <Link href={bingoCardHref(e.id, signedIn)} className="pubhome-btn-ghost" aria-label={`See my card for ${name}`}>See my card</Link>
                : <Link href={bingoCardHref(e.id, signedIn)} className="pubhome-btn-primary" aria-label={`Get my card for ${name}`}>Get my card</Link>}
            </li>
          );
        })}
      </ul>
      {games.length > max && (
        <Link href={`/games?sport=${sport}`} className="pubhome-more-link">
          {games.length - max} more bingo game{games.length - max === 1 ? '' : 's'} in all {sport} games <span aria-hidden="true">→</span>
        </Link>
      )}
    </>
  );
}

// max: how many games a list shows before its "more" link.
export function BingoGames({ load, now, signedIn, max }: { load: Load<BingoDay | null>; now: Date; signedIn: boolean; max?: number }) {
  if (load.state === 'missing') return null;
  const day = load.state === 'ok' ? load.value : null;
  const first = day?.games[0] ?? null;
  const title = first && day ? `${dayWord(first, day.day, now)}’s bingo games` : 'Bingo games';
  const sport = day ? bingoSportOf(day.league) : 'basketball';   // no basketball game this week: the list is the NFL's or NHL's
  return (
    <section className="pubhome-section" aria-labelledby="home-bingo">
      <div className="pubhome-section-head">
        <h2 id="home-bingo" className="pubhome-section-title">{title}</h2>
        {load.state === 'ok' && <Link href={`/games?sport=${sport}`} className="pubhome-section-link">All {sport} games <span aria-hidden="true">→</span></Link>}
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
          <BingoGrid games={day.games} sport={sport} now={now} signedIn={signedIn} max={max} />
          {/* NFL and NHL, under the basketball list and never in place of any of it. */}
          {day.others.map((o) => (
            <Fragment key={o.league}>
              <h3 className="pubhome-bingo-sub">{o.day === day.day ? o.name : `${o.name}, ${dayWord(o.games[0], o.day, now).toLowerCase()}`}</h3>
              <BingoGrid games={o.games} sport={o.sport} now={now} signedIn={signedIn} max={max} />
            </Fragment>
          ))}
        </>
      )}
    </section>
  );
}

// ---- the ways to play (2026-12-30) ----------------------------------------------------
// Every game that runs itself, as compact tiles (play/six-games.tsx). Waits for both reads
// so the order (open first) and the count in the title never jump; a read that fails
// leaves its games out, and with none to show the section is hidden.
function SixWays({ bingo, open, now, signedIn }: { bingo: Load<BingoDay | null>; open: Load<OpenToday>; now: Date; signedIn: boolean }) {
  if (bingo.state === 'loading' || open.state === 'loading') return null;
  const tiles = sixTiles({
    open: open.state === 'ok' ? open.value : null,
    day: bingo.state === 'ok' ? bingo.value : null,
    bingoKnown: bingo.state === 'ok', now, signedIn,
  });
  if (tiles.length === 0) return null;
  // With weekly Survivor on it is a tile, so it is not "next".
  const on = open.state === 'ok' ? open.value : null;
  const next = comingLine(3, [...(on?.survivor ? ['survivor' as const] : []), ...(on?.survivor && on.clashWeek ? ['clash' as const] : []), ...(on?.playoffBracket ? ['brackets' as const] : [])]);
  return (
    <section className="pubhome-section six-ways" aria-labelledby="home-ways">
      <h2 id="home-ways" className="pubhome-section-title">{waysTitle(tiles.length)}</h2>
      <SixGrid tiles={tiles} />
      <div className="six-next">
        <p className="six-next-line">{next}</p>
        <Link href="/play" className="pubhome-btn-ghost six-next-btn">See every game</Link>
      </div>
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

function Scores({ today, bingo }: { today: Load<EventListItem[]>; bingo: Load<BingoDay | null> }) {
  // Wait for the bingo list too, so a game never shows in both sections.
  const loading = today.state === 'loading' || bingo.state === 'loading';
  const shown = new Set(bingo.state === 'ok' && bingo.value
    ? [...bingo.value.games.slice(0, BINGO_CARDS), ...bingo.value.others.flatMap((o) => o.games.slice(0, BINGO_CARDS))].map((e) => e.id) : []);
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
      {rows.length > 0 && <GameCardGrid games={rows.slice(0, SCORE_ROWS)} />}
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
        {/* Where they really come from (2026-12-30): scores from SportsDataIO, ESPN's public
            scoreboard and, for some small-college games, the school's own athletics site; box
            scores, records, standings and injuries from SportsDataIO. */}
        <p className="pubhome-footer-note">Scores from SportsDataIO, ESPN and some schools&rsquo; athletics sites. Stats, records and injury reports from SportsDataIO.</p>
      </div>
    </footer>
  );
}

// MY GAMES, at the top of home for a signed-in fan (2026-12-29): live and coming-up games
// they are in (or, when none, the last few finished), as game cards; three suggested
// games when they are in none. One read (GET /events/mine).
export function MyGamesBand({ token, now, survivorOn, bracketOn, challenge }: { token: string; now: Date; survivorOn: boolean; bracketOn: boolean; challenge?: ChallengePromo | null }) {
  const [data, setData] = useState<MyGames | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    getMyGames(token).then((d) => { if (live) setData(d); }).catch((err) => { logDev('my games failed to load', err); if (live) setFailed(true); });
    return () => { live = false; };
  }, [token]);
  // Asked for only while weekly Survivor is on. A failed read shows nothing.
  const [survivor, setSurvivor] = useState<WeeklySurvivor | null>(null);
  useEffect(() => {
    if (!survivorOn) return;
    let live = true;
    getWeeklySurvivor(token).then((v) => { if (live) setSurvivor(v); }).catch((err) => logDev('survivor failed to load', err));
    return () => { live = false; };
  }, [token, survivorOn]);
  const mine = survivor?.run?.me ? survivor : null;
  // The Playoff Bracket: only while one takes picks.
  const { open: bracket, inAny: inBracket } = useMyPlayoffBracket(token, bracketOn);
  useShotRefresh(data?.shots ?? [], () => { getMyGames(token).then(setData).catch(() => { /* the last read stays up */ }); }, 60_000);
  if (failed) return null;
  return (
    <section className="pubhome-section pubhome-section--first" aria-labelledby="home-mine">
      <div className="pubhome-section-head">
        <h2 id="home-mine" className="pubhome-section-title">My games</h2>
        <Link href="/games/mine" className="pubhome-section-link">All my games <span aria-hidden="true">→</span></Link>
      </div>
      {challenge && <ChallengeCard promo={challenge} />}
      {!data ? <p className="pubhome-muted" aria-live="polite">Loading your games…</p> : <>{bracket && <MyPlayoffBracket b={bracket} />}{mine && <MySurvivor view={mine} />}<MyGamesSections data={data} now={now} max={4} compact inSurvivor={!!mine || inBracket} /></>}
    </section>
  );
}

export function HomePage() {
  // Signed in, a fan sees this page too (2026-12-29), with My games first; staff still
  // land on their own pages (app/page.tsx). The buttons follow the session.
  const { token } = useAuth();
  const signedIn = !!token;
  const [now, setNow] = useState(() => new Date());
  const { bingo, open, today } = useHomeData(now, token);
  // At the next bingo game's tip the reads run again, so its "Get my free card" goes.
  useTipClock(now, setNow, bingo.state === 'ok' ? bingoDayGames(bingo.value).map((g) => g.scheduledAt) : []);
  return (
    <div className="pubhome">
      <main className="pubhome-main">
        {token && <MyGamesBand token={token} now={now} survivorOn={open.state === 'ok' && !!open.value?.survivor} bracketOn={open.state === 'ok' && !!open.value?.playoffBracket} challenge={open.state === 'ok' ? open.value?.challenge : null} />}
        <Hero day={bingo.state === 'ok' ? bingo.value : null} now={now} signedIn={signedIn}
          newFanPoints={open.state === 'ok' ? open.value.newFanPoints ?? null : null} />
        <FeaturedShot promo={open.state === 'ok' ? open.value.callYourShot : null} />
        {/* Holds a screen's room until both reads are in, so what sits below never jumps down the page. */}
        {bingo.state === 'loading' || open.state === 'loading' ? <div className="home-hold" aria-hidden="true" /> : <SixWays bingo={bingo} open={open} now={now} signedIn={signedIn} />}
        {/* Renders nothing until the API serves GET /school-lookup. */}
        <SchoolFinder />
        <BingoGames load={bingo} now={now} signedIn={signedIn} />
        {/* Nightly Leaders: hidden while the switch is off or no board exists. */}
        <HomeLeaders />
        <JustHappened />
        <StatsNewsList id="home-news" title="SharpFoxx news" limit={6} />
        <Scores today={today} bingo={bingo} />
      </main>
      <Footer />
    </div>
  );
}
