// THE NEW HOME PAGE'S SECTIONS (2027-01-01), behind the API's NEW_HOME_ENABLED. Plain markup with
// no state and no 'use client': our server draws the signed-out page from them, and the signed-in
// page (signed-in.tsx) uses the ones it shares.
//
// EVERY SECTION DECIDES FOR ITSELF WHETHER IT SHOWS: one whose feature is off, or whose read
// failed, returns null, and the spacing belongs to the sections, so nothing is left behind.
// Copy rules: only what works today; anything else says "Coming soon". No prizes, no promises.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { etDateKey, etDateTime, HomeData, HomeGame, HomeScore, OpenToday } from '../../api';
import { ComingArt } from '../../play/coming-next';
import { GameArt } from '../../play/game-art';
import { bingoCardPath, gamePath } from '../../play/play-links';
import { ShotDialArt } from '../../play/shot-card';
import { SHOT_TILE } from '../../shot/featured-words';
import { LeadersLater } from './leaders-later';
import { goTo } from './links';
import partyTv from './party-tv.webp';
import type { BracketNow, HomeRead } from './read';

const COURT = (
  <svg className="nh-arcs" viewBox="0 0 560 520" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
    <g fill="none" stroke="#24345A" strokeWidth="2"><circle cx="400" cy="260" r="110" /><circle cx="400" cy="260" r="14" /><path d="M400 -20V540M560 60H500a200 200 0 0 0 0 400h60" /></g>
  </svg>
);

export const Top = () => (
  <section className="nh-hero">{COURT}<div>
    <h1><span>Don’t just watch sports.</span> Be part of the game.</h1>
    <p>Games you play on your phone while the real game is on.</p>
    <Link className="nh-btn" href={goTo(null, 'home-top', false)}>Join free</Link>
    <small>Free to join. Some games cost points. 18 or older.</small>
  </div></section>
);

const versus = (g: HomeGame) => `${g.away} ${g.neutral ? 'vs' : 'at'} ${g.home}`;
const clock = (iso: string) => etDateTime(iso, { hour: 'numeric', minute: '2-digit', zone: true });

export function Bingo({ bingo: { game, sample } }: { bingo: HomeData['bingo'] }) {
  const title = game?.day === 'today' ? 'Today’s bingo' : game?.day === 'tomorrow' ? 'Tomorrow’s bingo' : 'Free bingo';
  const cta = game
    ? <Link className="nh-btn" href={goTo(`${bingoCardPath(game.id)}?deal=1`, 'home-bingo', false)}>Get my free card</Link>
    : <Link className="nh-btn" href="/play/game/bingo">See how bingo works</Link>;
  return (
    <section className="nh-band nh-bingo" aria-labelledby="nh-bingo">
      <div className="nh-head">
        <h2 id="nh-bingo">{title}</h2>
        {game ? <p className="nh-game"><b>{versus(game)}</b><span>{game.day === 'later' ? 'Next game: ' : ''}{game.day === 'today' ? 'Today, ' : game.day === 'tomorrow' ? 'Tomorrow, ' : `${etDateTime(game.scheduledAt, { weekday: 'long', month: 'short', day: 'numeric' })}, `}{clock(game.scheduledAt)}</span></p>
          : <p className="nh-game"><b>No game to play right now</b><span>Each game gets its own card.</span></p>}
      </div>
      <figure className="nh-card">
        <figcaption>Sample card, partway through a game</figcaption>
        <table>
          <caption className="sr-only">A sample bingo card, 5 by 5, one square away from bingo</caption>
          <thead><tr>{[...'BINGO'].map((l) => <th key={l} scope="col">{l}</th>)}</tr></thead>
          <tbody>{[0, 1, 2, 3, 4].map((r) => <tr key={r}>{sample.cells.slice(r * 5, r * 5 + 5).map((c, i) => {
            const away = r * 5 + i === sample.away;
            return <td key={c.text} className={c.lit ? 'is-lit' : away ? 'is-away' : undefined}>{c.text}{(c.lit || away) && <span className="sr-only">{c.lit ? ', lit' : ', the one square missing'}</span>}</td>;
          })}</tr>)}</tbody>
        </table>
        <p>One square away from bingo. Yours will have its own squares.</p>
      </figure>
      <div className="nh-tail">
        <p>Each square is something that could happen in the game. Five in a row is bingo. After the final, see every square you hit.</p>
        {cta}
      </div>
    </section>
  );
}

// The Playoff Bracket Challenge, under bingo. A member may already have one in (My games, above,
// says so), so their words fit both.
export function Bracket({ bracket, signedIn }: { bracket: BracketNow | null; signedIn: boolean }) {
  if (!bracket) return null;
  const open = bracket.state === 'open' ? bracket : null;
  const line = open
    ? `${open.second ? `Pick the winners of the last ${open.games} pro football playoff games, from the Divisional round to the Big Game. New here? You can still play.` : `Pick the winners of all ${open.games} pro football playoff games, from the Wild Card round to the Big Game.`}`
    : { soon: 'Pick every winner in the pro football playoffs, all the way to the Big Game. It opens once the playoff teams are set.', closed: 'Picks are closed. See who’s leading.', over: 'The playoffs are over. See how everyone did.' }[bracket.state as 'soon'];
  const button = open ? (signedIn ? 'Go to my bracket' : 'Fill out my bracket') : { soon: 'See how it works', closed: 'See the standings', over: 'See the results' }[bracket.state as 'soon'];
  return (
    <section className="nh-band nh-bracket" aria-labelledby="nh-bracket">
      <span className="nh-bracket__art" aria-hidden="true"><ComingArt k="brackets" /></span>
      <div><h2 id="nh-bracket">{open?.second ? 'Playoff bracket: Second Chance' : 'Playoff bracket'}</h2><p>{line}</p>
        {open?.closesAt && <p><b>Picks close {etDateTime(open.closesAt, { weekday: 'long', month: 'short', day: 'numeric' })}, {clock(open.closesAt)}</b></p>}</div>
      {/* The bracket page is open to visitors, and only "open" ends in an account. */}
      <Link className="nh-btn" href={open ? goTo('/bracket', 'home-bracket', signedIn) : '/bracket'}>{button}</Link>
    </section>
  );
}

export function Party({ on, signedIn }: { on: boolean; signedIn: boolean }) {
  if (!on) return null;
  return (
    <section className="nh-band nh-party" aria-labelledby="nh-party">
      <figure className="nh-tv">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={partyTv.src} width={960} height={540} loading="lazy" decoding="async" alt="The party screen on a TV: the score, a board of squares and who is winning right now" />
        <i aria-hidden="true" /><figcaption>A sample party.</figcaption>
      </figure>
      <div>
        <h2 id="nh-party">You host the party.<br />We provide the games.</h2>
        <p>Send your friends one link. They play free on their phones, and your TV shows the score and who’s winning.</p>
        <Link className="nh-btn" href={goTo('/party', 'home-party', signedIn)}>Host a party</Link>
      </div>
    </section>
  );
}

export const First = ({ members }: { members: number | null }) => (
  <section className="nh-first" aria-labelledby="nh-first">
    <div><h2 id="nh-first">Be one of the first 15,000</h2>
      <p>We’re just getting started. Join early and tell us what you think.{members !== null && members > 0 && <b> {members.toLocaleString('en-US')} {members === 1 ? 'member' : 'members'} so far.</b>}</p></div>
    <Link className="nh-btn nh-btn--dark" href={goTo(null, 'home-first', false)}>Join free</Link>
  </section>
);

// ---- the other games: open ones, then the ones whose next opening is known. `closed`: how far ahead
// that opening may be. Each says what you do, closed or open, for someone who has never been here. A member sees what they can play today; a visitor sees the week's games. ----
// `cost`: "Free" only on a game that is; a price is the API's own number, never typed here.
interface Tile { key: string; name: string; words: string; cost: string; opens?: string; href: string; art: ReactNode }
const points = (each: string, min?: number, max = min) => (min === undefined || max === undefined ? 'Costs points'
  : max === 0 ? 'Free' : `${min === max ? '' : `${min.toLocaleString('en-US')} to `}${max.toLocaleString('en-US')} ${max === 1 ? 'point' : 'points'} ${each}`);
export function gameTiles(open: OpenToday | null, now: Date, signedIn: boolean, closed: 'today' | 'week'): Tile[] {
  if (!open) return [];
  const go = (path: string) => goTo(path, 'home-games', signedIn);
  const on: Tile[] = []; const later: Tile[] = [];
  const shot = open.callYourShot;
  if (shot && (shot.open > 0 || shot.pending)) on.push({ key: 'shot', name: 'Call Your Shot', words: SHOT_TILE, cost: 'Free', href: '/shot', art: <ShotDialArt /> });
  if (open.survivor?.state === 'open') on.push({ key: 'survivor', name: 'Survivor', words: 'Pick a college team to win each week. Lose and you’re out.', cost: 'Free', href: '/survivor', art: <ComingArt k="survivor" /> });
  if (open.clashWeek) on.push({ key: 'clash', name: 'Bureau Clash', words: 'Join your city. Points you earn help it beat the others.', cost: 'Free', href: go('/arena/clash'), art: <ComingArt k="clash" /> });
  const stake = open.games?.predictions?.stake;
  for (const [key, name, words, slug, cost] of [
    ['predictions', 'Who Wins?', 'Pick a winner.', 'who-wins', points('a pick', stake?.min, stake?.max)], ['pickem', 'Pick’em', 'Pick who wins each game. Most right wins.', 'pickem', 'Free'], ['oracle', 'Beat the Oracle', 'Our Oracle picks a winner. Is it right?', 'oracle', 'Free'],
    ['squares', 'Score Squares', 'Claim a square. It wins if it matches the final score’s last digits.', 'squares', points('a square', open.games?.squares?.squareCost)], ['bingo', 'Nightly Draw', 'Bingo with numbers. Fill a line to win points.', 'nightly-draw', 'First card free'],
  ] as const) {
    const g = open.games?.[key]; const art = <GameArt game={key} />;
    if (g ? g.state === 'open' : open[key]) on.push({ key, name, words, cost, href: go(gamePath(key, open)), art });
    else if (g?.state === 'closed' && g.nextOpensAt && Date.parse(g.nextOpensAt) > now.getTime()) {
      const today = etDateKey(g.nextOpensAt) === etDateKey(now.toISOString());
      if (closed === 'today' && !today) continue;
      later.push({ key, name, words, cost, opens: `Opens ${today ? 'today' : etDateTime(g.nextOpensAt, { weekday: 'short' })}, ${clock(g.nextOpensAt)}`, href: `/play/game/${slug}`, art });
    }
  }
  return [...on, ...later];
}

export function Games({ title, tiles, soon }: { title: string; tiles: Tile[]; soon: string | null }) {
  if (tiles.length === 0) return null;
  return (
    <section className="nh-sec" aria-labelledby="nh-games">
      <h2 id="nh-games">{title}</h2>
      <ul className="nh-games">{tiles.map((t) => <li key={t.key}><Link href={t.href}><span className="nh-art">{t.art}</span><b>{t.name}</b><span>{t.words}<strong>{t.cost}</strong>{t.opens}</span></Link></li>)}</ul>
      {soon && <p className="nh-soon"><span className="nh-tag">Coming soon</span>{soon}</p>}
    </section>
  );
}
export const soonLine = (bracket: BracketNow | null) => (bracket ? 'Foxx Trail' : 'Playoff bracket and Foxx Trail');

function scoreWord(g: HomeScore) {
  if (g.status === 'live') return <span className="nh-when is-live">Live</span>;
  return <span className="nh-when">{g.status === 'final' ? 'Final' : g.startTimeTba ? 'Time TBA' : clock(g.scheduledAt)}</span>;
}
export function Scores({ scores }: { scores: HomeScore[] }) {
  if (scores.length === 0) return null;
  return (
    <section className="nh-sec" aria-labelledby="nh-scores">
      <div className="nh-row"><h2 id="nh-scores">Today’s scores</h2><Link href="/games">All scores <span aria-hidden="true">→</span></Link></div>
      <ul className="nh-scores">{scores.map((g) => (
        <li key={g.id}><Link href={`/games/${g.id}`}><span className="nh-teams"><span>{g.away}{g.status !== 'scheduled' && <b>{g.awayScore}</b>}</span><span>{g.home}{g.status !== 'scheduled' && <b>{g.homeScore}</b>}</span></span>{scoreWord(g)}</Link></li>
      ))}</ul>
    </section>
  );
}

export const Bottom = ({ signedIn = false }: { signedIn?: boolean }) => (
  <>
    <section className="nh-three" aria-label="More from SharpFoxx">
      <div><h2>Colleges</h2><p><span className="nh-tag">Coming soon</span>SharpFoxx games on campus.</p><Link className="nh-ghost" href="/schools">Find your school</Link></div>
      <div><h2>Work with us</h2><p>Tell us which role interests you. This is interest only, not a job offer.</p><Link className="nh-ghost" href="/work-with-us">Tell us about you</Link></div>
      <div><h2>Help us build SharpFoxx</h2><p>Tell us what you like and what we should change.</p><Link className="nh-ghost" href="/help-build">Send a note</Link></div>
    </section>
    <footer className="nh-foot">
      <Link href="/" className="wordmark">Sharp<span className="wordmark__foxx">Foxx</span></Link>
      <nav aria-label="Footer"><Link href="/games">Scores</Link><Link href="/rankings">Rankings</Link>{!signedIn && <Link href="/login">Log in</Link>}<Link href="/terms">Terms</Link></nav>
      <p>Scores from SportsDataIO, ESPN and some schools’ athletics sites. Stats, records and injury reports from SportsDataIO.</p>
    </footer>
  </>
);

export function SignedOut({ read: { home, open, bracket, at } }: { read: HomeRead }) {
  const bingo = <Bingo bingo={home.bingo} />; const party = <Party on={home.party} signedIn={false} />; const spot = <Bracket bracket={bracket} signedIn={false} />;
  return (
    <main className="nh-main">
      <Top />
      {home.partyFirst ? <>{party}{bingo}{spot}</> : <>{bingo}{spot}{party}</>}
      <First members={home.members} />
      <Games title="More games" tiles={gameTiles(open, new Date(at), false, 'week')} soon={soonLine(bracket)} />
      <Scores scores={home.scores} />
      <LeadersLater />
      <Bottom />
    </main>
  );
}
