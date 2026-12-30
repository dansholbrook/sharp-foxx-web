'use client';

// THE GAME CARDS (2026-12-28) -- one card per game, used by the Play page, the home
// page's "More to play today" and the "Keep playing" list after a fan gets a bingo card.
//
// WHAT A CARD SAYS COMES FROM GET /arena/open-today (open-today.service.ts), never
// from this file: the state ('open' | 'closed' | 'hidden'), when it closes, when it
// next opens, and every price and payout. This file only words them:
//   open    drawing, name, how to play, a bold line with the cost and closing time,
//           one outlined button.
//   closed  bright (2026-12-30: no longer faded), "Closed for today" (or "Not open yet"
//           when it opens later today), the real next-open time -- or "Not on the
//           schedule this week." when the API has none in its week -- and "How it works",
//           the game's explainer (play/game/[slug]), so a closed card is never a dead end.
//   hidden  nothing at all: a game that is broken or stuck is not shown.
// When the API sends no `games` block (an older API), only open games show, with no
// cost or time line: nothing is guessed.
//
// The drawings are inline SVG, decoration only (aria-hidden), in the page's colours.
// Only these five games and Square Bingo. No prizes, no Four Corners.

import Link from 'next/link';
import { etDateKey, etDateTime, OpenGameState, OpenToday } from '../api';
import { GameKey, gamePath } from './play-links';

// ---- time words ------------------------------------------------------------------
const etHour = (iso: string) => Number(etDateTime(iso, { hour: 'numeric', hourCycle: 'h23' } as Intl.DateTimeFormatOptions));
const clock = (iso: string) => etDateTime(iso, { hour: 'numeric', minute: '2-digit', zone: true });

// "today", "tonight", "tomorrow" or the weekday, for the ET day of `iso`.
export function dayWord(iso: string, now: Date): string {
  const day = etDateKey(iso);
  const today = etDateKey(now.toISOString());
  if (day === today) return etHour(iso) >= 17 ? 'tonight' : 'today';
  if (day === etDateKey(new Date(now.getTime() + 86_400_000).toISOString())) return 'tomorrow';
  return etDateTime(iso, { weekday: 'long' });
}

// "Closes 7:00 PM ET" today, else "Closes Wed 7:00 PM ET".
function closesWords(iso: string, now: Date): string {
  return etDateKey(iso) === etDateKey(now.toISOString())
    ? `Closes ${clock(iso)}.`
    : `Closes ${etDateTime(iso, { weekday: 'short' })} ${clock(iso)}.`;
}

// The next-open line. An ET midnight reads as "at midnight", not "12:00 AM".
export function opensWords(iso: string, now: Date): string {
  const midnight = etHour(iso) === 0 && new Date(iso).getUTCMinutes() === 0;
  const day = etDateKey(iso) === etDateKey(now.toISOString()) ? 'today' : dayWord(iso, now);
  if (midnight) return day === 'tomorrow' ? 'Opens at midnight ET.' : `Opens ${day} at midnight ET.`;
  if (etHour(iso) === 12 && new Date(iso).getUTCMinutes() === 0) return `Opens ${day === 'tonight' ? 'today' : day} at noon ET.`;
  return `Opens ${day === 'tonight' ? 'today' : day} at ${clock(iso)}.`;
}

const pts = (n: number) => n.toLocaleString('en-US');

// ---- the card model ----------------------------------------------------------------
export interface GameCardModel {
  key: GameKey;
  name: string;
  how: string;
  // The bold line: cost and payout, then the closing time. null without the API's games block.
  cost: string | null;
  closes: string | null;
  state: Exclude<OpenGameState, 'hidden'>;
  // closed only: "Closed for today" / "Not open yet", and the next-open line.
  closedLabel: string | null;
  next: string | null;
  cta: string;
  path: string;
}

export const GAME_ORDER: readonly GameKey[] = ['predictions', 'squares', 'pickem', 'bingo', 'oracle'];

export const NAMES: Record<GameKey, string> = {
  predictions: 'Who Wins?', squares: 'Score Squares', pickem: 'Pick’em', bingo: 'Nightly Draw', oracle: 'Beat the Oracle',
};
const CTAS: Record<GameKey, string> = {
  predictions: 'Make a pick', squares: 'Pick my square', pickem: 'Make my picks', bingo: 'Get my card', oracle: 'See today’s pick',
};

// One game's card, or null when it is hidden (or, without the games block, not open).
export function gameCard(key: GameKey, open: OpenToday, now: Date): GameCardModel | null {
  const g = open.games;
  const base = { key, name: NAMES[key], cta: CTAS[key], path: gamePath(key, open) };
  if (!g) {
    // An older API: only what its yes/no says is open, with no cost or time.
    if (!open[key]) return null;
    return { ...base, how: HOW_PLAIN[key], cost: null, closes: null, state: 'open', closedLabel: null, next: null };
  }
  const t = g[key];
  if (t.state === 'hidden') return null;
  let how = HOW_PLAIN[key];
  let cost: string;
  switch (key) {
    case 'predictions': {
      const s = g.predictions.stake;
      cost = !s ? 'Costs points to pick.'
        : s.min === s.max ? `${pts(s.min)} points a pick. Get ${pts(s.min * 2)} back if you’re right.`
          : `${pts(s.min)} to ${pts(s.max)} points a pick. Get double back if you’re right.`;
      break;
    }
    case 'squares': {
      const sq = g.squares;
      if (sq.anyGame) how = 'Claim a square on any game today or tomorrow. Each square is a pair of final-score digits.';
      else if ((sq.openBoards ?? 0) > 1) how = `Claim squares on any of ${sq.openBoards} games. Each square is a pair of final-score digits.`;
      else if (sq.game) how = `Claim a square on ${sq.game.away} at ${sq.game.home}, ${dayWord(sq.game.scheduledAt, now)}.`;
      cost = `${pts(sq.squareCost)} points a square. ${sq.finalPayout != null
        ? `The square that matches the final score wins ${pts(sq.finalPayout)}.`
        : 'The square that matches the final score wins points.'}`;
      break;
    }
    case 'pickem': {
      const n = g.pickem.gameCount;
      if (t.state === 'open' && n) how = n === 1 ? 'Pick the winner of the one game on tonight’s slate.' : `Pick the winner of all ${n} games on the slate.`;
      cost = 'Free. Top three share points.';
      break;
    }
    case 'bingo': {
      const c = g.bingo.extraCardCost;
      cost = c != null ? `Your first card is free. Extra cards are ${pts(c)} points.` : 'Your first card is free.';
      break;
    }
    case 'oracle':
      cost = 'Free. One pick a day.';
      break;
  }
  if (t.state === 'open') {
    return { ...base, how, cost, closes: t.closesAt ? closesWords(t.closesAt, now) : null, state: 'open', closedLabel: null, next: null };
  }
  const opensToday = !!t.nextOpensAt && etDateKey(t.nextOpensAt) === etDateKey(now.toISOString());
  return {
    ...base, how, cost, closes: null, state: 'closed',
    closedLabel: opensToday ? 'Not open yet' : 'Closed for today',
    // 2026-12-30: never "Check back soon". The API looks a week ahead; with nothing in it, say so.
    next: t.nextOpensAt ? opensWords(t.nextOpensAt, now) : 'Not on the schedule this week.',
  };
}

// How to play, one line each, true of every day the game runs.
const HOW_PLAIN: Record<GameKey, string> = {
  predictions: 'Pick who wins a game before it starts.',
  squares: 'Claim squares on one game. Each square is a pair of final-score digits.',
  pickem: 'Pick the winner of every game on the night’s slate.',
  bingo: 'Take a card, then watch tonight’s numbers drawn.',
  oracle: 'The Oracle picks one game. Agree or disagree before it starts.',
};

export function gameCards(open: OpenToday, now: Date): GameCardModel[] {
  return GAME_ORDER.map((k) => gameCard(k, open, now)).filter((c): c is GameCardModel => c !== null);
}

// ---- the drawings --------------------------------------------------------------------
// 120 x 72 viewBox, centred on the dark panel. Navy #0B1426 / raised #1B2843 / line
// #2A3A5C, Blaze #FE4805, text white.
const NAVY = '#0B1426';
const RAISED = '#24345A';
const LINE = '#3A4C74';
const BLAZE = '#FE4805';
const PALE = '#E8EDF4';

function Jerseys() {
  const shirt = (x: number, fill: string, num: string, numFill: string) => (
    <g transform={`translate(${x} 8)`}>
      <path d="M10 0 L18 0 Q22 7 26 0 L34 0 L44 10 L38 18 L34 15 L34 56 L10 56 L10 15 L6 18 L0 10 Z" fill={fill} stroke={LINE} strokeWidth="1.5" strokeLinejoin="round" />
      <text x="22" y="40" textAnchor="middle" fontSize="16" fontWeight="800" fill={numFill} fontFamily="inherit">{num}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 120 72" className="pgame-art-svg" aria-hidden="true" focusable="false">
      {shirt(10, RAISED, '1', PALE)}
      {shirt(66, BLAZE, '2', NAVY)}
    </svg>
  );
}

function SquaresGrid() {
  const cells = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    cells.push(<rect key={`${r}-${c}`} x={36 + c * 19} y={13 + r * 15} width="17" height="13" rx="2.5" fill={r === 2 && c === 1 ? BLAZE : RAISED} />);
  }
  return (
    <svg viewBox="0 0 120 72" className="pgame-art-svg" aria-hidden="true" focusable="false">
      {[3, 7, 0, 5].map((d, i) => <text key={`t${i}`} x={44.5 + i * 19} y="9.5" textAnchor="middle" fontSize="9" fontWeight="700" fill={PALE}>{d}</text>)}
      {[1, 4, 8, 2].map((d, i) => <text key={`l${i}`} x="28" y={23 + i * 15} textAnchor="middle" fontSize="9" fontWeight="700" fill={PALE}>{d}</text>)}
      {cells}
    </svg>
  );
}

// Three games, two sides each; the picked side is Blaze with its check mark INSIDE the
// bar (2026-12-29: the marks used to sit outside, beside the bars).
function PickemBars() {
  const rows = [0, 1, 2].map((i) => {
    const y = 12 + i * 18;
    const left = i !== 1;
    const cx = left ? 39 : 81;
    return (
      <g key={i}>
        <rect x="18" y={y} width="40" height="12" rx="3" fill={left ? BLAZE : RAISED} />
        <rect x="62" y={y} width="40" height="12" rx="3" fill={left ? RAISED : BLAZE} />
        <path d={`M${cx - 4.5} ${y + 6.5} l3 3 l6 -7`} fill="none" stroke={NAVY} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    );
  });
  return <svg viewBox="0 0 120 72" className="pgame-art-svg" aria-hidden="true" focusable="false">{rows}</svg>;
}

function DrawBalls() {
  const ball = (cx: number, n: string, fill: string, text: string) => (
    <g key={n}>
      <circle cx={cx} cy="38" r="15" fill={fill} stroke={LINE} strokeWidth="1.5" />
      <circle cx={cx} cy="38" r="9" fill={PALE} />
      <text x={cx} y="41.5" textAnchor="middle" fontSize="10" fontWeight="800" fill={text}>{n}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 120 72" className="pgame-art-svg" aria-hidden="true" focusable="false">
      {ball(28, '7', RAISED, NAVY)}{ball(60, '22', BLAZE, NAVY)}{ball(92, '41', RAISED, NAVY)}
    </svg>
  );
}

function CrystalBall() {
  return (
    <svg viewBox="0 0 120 72" className="pgame-art-svg" aria-hidden="true" focusable="false">
      <circle cx="60" cy="32" r="22" fill={RAISED} stroke={LINE} strokeWidth="1.5" />
      <path d="M46 24 a16 16 0 0 1 10 -8" fill="none" stroke={PALE} strokeOpacity="0.5" strokeWidth="2.5" strokeLinecap="round" />
      <text x="60" y="40" textAnchor="middle" fontSize="22" fontWeight="900" fill={BLAZE}>?</text>
      <path d="M42 56 L78 56 L84 66 L36 66 Z" fill={BLAZE} />
    </svg>
  );
}

const ART: Record<GameKey, () => JSX.Element> = {
  predictions: Jerseys, squares: SquaresGrid, pickem: PickemBars, bingo: DrawBalls, oracle: CrystalBall,
};
export function GameArt({ game }: { game: GameKey }) {
  const A = ART[game];
  return <A />;
}

// The 5x5 bingo grid with its Blaze free centre: the Play page's bingo card and the
// small card after "Get my card". Spans, not a table (the phone rule `main table`).
export function BingoGrid({ size = 'lg', marks = [] }: { size?: 'lg' | 'sm'; marks?: number[] }) {
  return (
    <div className={`pbingo-grid pbingo-grid--${size}`} aria-hidden="true">
      {['B', 'I', 'N', 'G', 'O'].map((l) => <span key={l} className="pbingo-grid-letter">{l}</span>)}
      {Array.from({ length: 25 }, (_, i) => (
        <span key={i} className={`pbingo-grid-cell${i === 12 ? ' is-free' : marks.includes(i) ? ' is-marked' : ''}`}>{i === 12 && size === 'lg' ? 'FREE' : ''}</span>
      ))}
    </div>
  );
}

// The explainer slug for each game key (play/six-games.tsx's SixSlug).
export const KEY_SLUG: Record<GameKey, string> = { predictions: 'who-wins', pickem: 'pickem', oracle: 'oracle', squares: 'squares', bingo: 'nightly-draw' };

// ---- the navy card ------------------------------------------------------------------
export function GameCard({ card, href, headingLevel = 3 }: { card: GameCardModel; href: (path: string) => string; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? 'h2' : 'h3';
  const id = `pgame-${card.key}`;
  return (
    <article className={`pgame${card.state === 'closed' ? ' pgame--closed' : ''}`} aria-labelledby={id}>
      <div className="pgame-art"><GameArt game={card.key} /></div>
      <div className="pgame-body">
        <H id={id} className="pgame-name">{card.name}</H>
        <p className="pgame-how">{card.how}</p>
        {card.cost && (
          <p className="pgame-cost">
            {card.cost}{card.closes ? <> <span className="pgame-closes">{card.closes}</span></> : null}
          </p>
        )}
        <div className="pgame-foot">
          {card.state === 'open' ? (
            <Link href={href(card.path)} className="pubhome-btn-ghost pgame-btn">{card.cta}</Link>
          ) : (
            <>
              <p className="pgame-closed">
                <span className="pgame-closed-label">{card.closedLabel}</span> {card.next}
              </p>
              <Link href={`/play/game/${KEY_SLUG[card.key]}`} className="pgame-how-link">How it works <span aria-hidden="true">→</span></Link>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

// ---- the "Keep playing" row ----------------------------------------------------------
export function KeepPlayingRow({ card, href }: { card: GameCardModel; href: (path: string) => string }) {
  return (
    <li className="pkeep-row">
      <div className="pkeep-art"><GameArt game={card.key} /></div>
      <div className="pkeep-body">
        <h3 className="pkeep-name">{card.name}</h3>
        <p className="pkeep-how">{card.cost ?? card.how}{card.closes ? ` ${card.closes}` : ''}</p>
        <Link href={href(card.path)} className="pkeep-link">{card.cta} <span aria-hidden="true">→</span></Link>
      </div>
    </li>
  );
}

// ---- the five game cards ---------------------------------------------------------------
// Two in the first row, three in the second, on a wide screen (fewer when a game is
// hidden); one per row on a phone.
// `openExtra`: open cards from outside open-today's five (Bureau Clash while its week is
// live), placed after the open games and before the closed ones.
export function GameGrid({ open, now, href, headingLevel = 3, openExtra = [] }: {
  open: OpenToday; now: Date; href: (path: string) => string; headingLevel?: 2 | 3; openExtra?: JSX.Element[];
}) {
  // Open games first (2026-12-30), each group in GAME_ORDER.
  const cards = gameCards(open, now).sort((a, b) => (a.state === 'open' ? 0 : 1) - (b.state === 'open' ? 0 : 1));
  if (cards.length + openExtra.length === 0) return null;
  const openCards = cards.filter((c) => c.state === 'open');
  const closedCards = cards.filter((c) => c.state !== 'open');
  return (
    <div className={`pgame-grid pgame-grid--${cards.length + openExtra.length}`}>
      {openCards.map((c) => <GameCard key={c.key} card={c} href={href} headingLevel={headingLevel} />)}
      {openExtra}
      {closedCards.map((c) => <GameCard key={c.key} card={c} href={href} headingLevel={headingLevel} />)}
    </div>
  );
}
