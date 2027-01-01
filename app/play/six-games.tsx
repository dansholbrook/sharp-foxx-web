'use client';

// THE GAMES (2026-12-30) -- every game a fan can play, as one list, for the
// home page's "Seven ways to play" (compact tiles, two across on a phone, three on a wide
// screen) and the order of the Play page's "Play now".
//
//   Bingo          Square Bingo, one card per game (GET /events?bingo=open, the home read)
//   Who Wins?  Pick'em  Beat the Oracle  Score Squares  Nightly Draw
//                  GET /arena/open-today's `games`: state, closing and next-open times,
//                  and every cost and points value, from the settings the games read.
//   Call Your Shot  Bureau Clash  (2026-12-31) the same read's `callYourShot`, sent while the
//                  game is switched on, and `clashWeek`, sent while a week is live.
//   Survivor       (2026-12-31) `survivor`, sent while SURVIVOR_WEEKLY_ENABLED is on.
//   Playoff Bracket (2027-01-01) `playoffBracket`, sent only while a bracket takes picks.
//
// HOME AND PLAY COUNT THIS LIST, both of them, so their titles can't disagree.
//
// OPEN GAMES FIRST, then closed ones, each group in the order above. A CLOSED GAME STAYS
// BRIGHT and says when it opens ("Opens today at noon ET."), from the API's nextOpensAt,
// which looks a week ahead by each game's own schedule. With no opening in that week (an
// opener switched off, or no games), it says so: "Not on the schedule this week." Never
// "Check back soon". Tapping a closed game opens its explainer, /play/game/<slug>: never
// a dead end. A HIDDEN game (a fault) is left out, and the title counts what is shown.
// Points, never prizes. No made-up numbers: a value the API does not send is left out.

import { awardsShort } from '../bracket/award-words';
import Link from 'next/link';
import type { OpenToday } from '../api';
import type { BingoDay } from '../home/home-data';
import { BingoGrid, GameArt, opensWords } from './play-cards';
import { ComingArt } from './coming-next';
import { ShotDialArt } from './shot-card';
import { SHOT_TILE } from '../shot/featured-words';
import { startsWords } from '../survivor/survivor-words';
import { bingoCardHref, gamePath, GameKey, playHref } from './play-links';

export type SixSlug = 'bingo' | 'who-wins' | 'pickem' | 'oracle' | 'squares' | 'nightly-draw';
export const SIX_ORDER: readonly SixSlug[] = ['bingo', 'who-wins', 'pickem', 'oracle', 'squares', 'nightly-draw'];
// The Play page's game keys (play-links.ts) for the five open-today games.
export const SLUG_KEY: Record<Exclude<SixSlug, 'bingo'>, GameKey> = {
  'who-wins': 'predictions', pickem: 'pickem', oracle: 'oracle', squares: 'squares', 'nightly-draw': 'bingo',
};
export const SIX_NAMES: Record<SixSlug, string> = {
  bingo: 'Bingo', 'who-wins': 'Who Wins?', pickem: 'Pick’em', oracle: 'Beat the Oracle', squares: 'Score Squares', 'nightly-draw': 'Nightly Draw',
};
// One short line each: what you do.
export const SIX_LINES: Record<SixSlug, string> = {
  bingo: 'Five in a row on one game’s card.',
  'who-wins': 'Pick the winner before tip-off.',
  pickem: 'Pick every game on the night’s slate.',
  oracle: 'Agree or disagree with the Oracle’s pick.',
  squares: 'Own the square that matches the final score.',
  'nightly-draw': 'Take a card, then watch tonight’s draw.',
};
const CTAS: Record<SixSlug, string> = {
  bingo: 'Get my card', 'who-wins': 'Make a pick', pickem: 'Make my picks', oracle: 'Make my call', squares: 'Pick a square', 'nightly-draw': 'Get my card',
};

export const explainerPath = (slug: SixSlug) => `/play/game/${slug}`;
const n = (x: number) => x.toLocaleString('en-US');

// Three more games have a tile but no explainer page: their own screens say how they work.
export type TileSlug = SixSlug | 'shot' | 'clash' | 'survivor' | 'bracket';
const TILE_ORDER: readonly TileSlug[] = ['bingo', 'shot', 'bracket', 'survivor', 'clash', 'who-wins', 'pickem', 'oracle', 'squares', 'nightly-draw'];

export interface SixTile {
  slug: TileSlug;
  name: string;
  line: string;
  // Cost and points, short: "Free · 100 pts a win". null when the API sends no value.
  cost: string | null;
  state: 'open' | 'closed';
  // closed: "Opens today at noon ET." or "Not on the schedule this week."
  opens: string | null;
  cta: string;
  // Where a tap goes: the game when open (through sign-up when signed out), else its explainer.
  href: string;
}

// The cost line for each game, from the real values only.
export function sixCost(slug: SixSlug, open: OpenToday | null): string | null {
  const g = open?.games;
  switch (slug) {
    case 'bingo': {
      const w = open?.squareBingo?.winPoints;
      return w ? `Free · ${n(w)} pts a win` : 'Free';
    }
    case 'who-wins': {
      const s = g?.predictions.stake;
      if (!s) return null;
      return s.min === s.max ? `${n(s.min)} pts a pick · ${n(s.min * 2)} back if right` : `${n(s.min)}–${n(s.max)} pts a pick · double back`;
    }
    case 'pickem': {
      const p = g?.pickem.places;
      return p ? `Free · ${n(p.first)} pts for 1st` : 'Free';
    }
    case 'oracle': {
      const w = g?.oracle.winPoints;
      return w ? `Free · ${n(w)} pts if you’re right` : 'Free';
    }
    case 'squares': {
      const sq = g?.squares;
      if (!sq) return null;
      return sq.finalPayout != null ? `${n(sq.squareCost)} pts a square · ${n(sq.finalPayout)} to the final` : `${n(sq.squareCost)} pts a square`;
    }
    case 'nightly-draw': {
      const b = g?.bingo;
      if (!b) return 'First card free';
      return b.linePoints ? `First card free · ${n(b.linePoints)} pts a line` : 'First card free';
    }
  }
}

// What a closed game says. ET midnight, noon and clock times come from play-cards' opensWords.
export function opensLine(iso: string | null, now: Date): string {
  return iso ? opensWords(iso, now) : 'Not on the schedule this week.';
}

// The tiles, open first. `day` is the bingo read (null: no bingo games this week);
// `bingoKnown` false while that read is loading or failed, so Bingo is left out rather
// than shown wrong. `open` null leaves out the five open-today games the same way.
export function sixTiles({ open, day, bingoKnown, now, signedIn }: {
  open: OpenToday | null; day: BingoDay | null; bingoKnown: boolean; now: Date; signedIn: boolean;
}): SixTile[] {
  const tiles: SixTile[] = [];
  if (bingoKnown) {
    const first = day?.games[0] ?? null;
    tiles.push({
      slug: 'bingo', name: SIX_NAMES.bingo, line: SIX_LINES.bingo, cost: sixCost('bingo', open), cta: CTAS.bingo,
      state: first ? 'open' : 'closed',
      opens: first ? null : 'No games on the schedule this week.',
      href: first ? bingoCardHref(first.id, signedIn) : explainerPath('bingo'),
    });
  }
  if (open?.callYourShot) {
    const on = open.callYourShot.open > 0 || !!open.callYourShot.pending;
    tiles.push({
      slug: 'shot', name: 'Call Your Shot', line: SHOT_TILE, cost: `Free · ${open.callYourShot.aDay} shots a day`,
      cta: 'Call a shot', state: on ? 'open' : 'closed', opens: on ? null : 'Opens when the next games are scheduled.', href: '/shot',
    });
  }
  if (open?.survivor) {
    const s = open.survivor;
    tiles.push({
      slug: 'survivor', name: 'Survivor', line: 'Pick one team to win each week. Lose and you’re out.', cost: `Free · ${n(s.points)} pts to the winner`,
      cta: s.state === 'open' ? 'Pick a team' : 'See who’s still in', state: s.state === 'between' ? 'closed' : 'open', opens: s.state === 'between' ? startsWords(s.nextStart) : null, href: '/survivor',
    });
  }
  if (open?.playoffBracket) {
    const b = open.playoffBracket;
    tiles.push({
      slug: 'bracket', name: b.kind === 'second' ? 'Bracket: Second Chance' : 'Playoff Bracket',
      line: b.kind === 'second' ? `Pick the last ${b.games} playoff games.` : `Pick all ${b.games} playoff games, round by round.`,
      cost: `Free · ${awardsShort(b.awards)}`, cta: 'Make your picks', state: 'open', opens: null, href: '/bracket',
    });
  }
  if (open?.clashWeek) {
    tiles.push({
      slug: 'clash', name: 'Bureau Clash', line: 'Your points help your city beat its rival.', cost: 'Free to join',
      cta: 'Join a bureau', state: 'open', opens: null, href: playHref('/arena/clash', signedIn),
    });
  }
  if (open) {
    for (const slug of SIX_ORDER) {
      if (slug === 'bingo') continue;
      const key = SLUG_KEY[slug];
      const t = open.games?.[key];
      // An older API without `games`: only what its yes/no says is open.
      const state = t ? t.state : open[key] ? 'open' : 'hidden';
      if (state === 'hidden') continue;
      tiles.push({
        slug, name: SIX_NAMES[slug], line: SIX_LINES[slug], cost: sixCost(slug, open), cta: CTAS[slug], state,
        opens: state === 'closed' ? opensLine(t?.nextOpensAt ?? null, now) : null,
        href: state === 'open' ? playHref(gamePath(key, open), signedIn) : explainerPath(slug),
      });
    }
  }
  const rank = (t: SixTile) => (t.state === 'open' ? 0 : 1) * 10 + TILE_ORDER.indexOf(t.slug);
  return tiles.sort((a, b) => rank(a) - rank(b));
}

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
// "Seven ways to play", by the tiles actually shown.
export function waysTitle(count: number): string {
  const w = NUMBER_WORDS[count] ?? String(count);
  return count === 1 ? 'One way to play' : `${w} ways to play`;
}

export function SixArt({ slug }: { slug: TileSlug }) {
  if (slug === 'shot') return <ShotDialArt />;
  if (slug === 'clash' || slug === 'survivor') return <ComingArt k={slug} />;
  if (slug === 'bracket') return <ComingArt k="brackets" />;
  if (slug === 'bingo') return <BingoGrid size="sm" />;
  return <GameArt game={SLUG_KEY[slug]} />;
}

// One compact tile: the whole tile is the link (one tap target), with the button drawn inside.
export function SixTileCard({ tile }: { tile: SixTile }) {
  const closed = tile.state === 'closed';
  return (
    <li className={`six-tile${closed ? ' six-tile--closed' : ''}`}>
      <Link href={tile.href} className="six-tile-link" aria-label={`${tile.name}: ${closed ? `${tile.opens} How it works` : tile.cta}`}>
        <span className="six-tile-art" aria-hidden="true"><SixArt slug={tile.slug} /></span>
        <span className="six-tile-name">{tile.name}</span>
        <span className="six-tile-line">{tile.line}</span>
        {tile.cost && <span className="six-tile-cost">{tile.cost}</span>}
        {closed && <span className="six-tile-opens">{tile.opens}</span>}
        <span className={`six-tile-btn${closed ? ' six-tile-btn--ghost' : ''}`} aria-hidden="true">{closed ? 'How it works' : tile.cta}</span>
      </Link>
    </li>
  );
}

export function SixGrid({ tiles }: { tiles: SixTile[] }) {
  return <ul className="six-grid">{tiles.map((t) => <SixTileCard key={t.slug} tile={t} />)}</ul>;
}
