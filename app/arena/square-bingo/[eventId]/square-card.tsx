'use client';

// ============================================================================
// THE SQUARE BINGO CARD — 24 sentences and a free centre, on a phone.
//
// FOLLOWS /arena/bingo/bingo-card.tsx: designed at 390px, five minmax(0, 1fr)
// tracks, one breakpoint that only stops the cells growing into slabs. The
// arithmetic for THIS grid (wider cells than number bingo's ~58px, because a
// sentence is not two digits) is in the CSS section header, `SQUARE BINGO`.
//
// THE HARD PROBLEM IS 25 SENTENCES IN ~70px CELLS, and it is solved by not
// putting sentences in the cells:
//   * THE CELL SHOWS THE SERVER'S LABEL (`short`, at most 30 characters, derived
//     from the square's own rule and the cell's stored threshold). Never a
//     client-side truncation or abbreviation: a clipped "Fewer than 130
//     combined" reads as its opposite, and an abbreviation table here would be
//     a second copy of the square library that drifts.
//   * THE SENTENCE IS ONE TAP AWAY. A tap SELECTS a cell and the panel under the
//     grid shows the square verbatim (`text`), with its result or void reason.
//   * "Show all 24" lists every sentence in grid order, which is also the order
//     a screen reader meets them; each cell's aria-label is its full sentence
//     plus its state.
//
// A TAP INSPECTS; IT NEVER DAUBS. Number bingo makes nothing tappable because a
// tap there would teach the fan their tap matters on a card whose marks are
// already decided. Here the tap reveals information and changes nothing — the
// result is server-computed (resolution), and the panel copy says so. There is
// no daub, no claim and no write anywhere in this file.
//
// PATTERN MASKS COME WITH THE CARD (its own patterns_version) and are used to
// DRAW only. Whether a pattern is won is resolution.patterns; whether a line is
// complete is resolution.lines. Nothing here tests a mask against a fill. A card
// whose pattern set this app does not know says so instead of borrowing the
// newest set's names (squareBingoPatternsKnown; FINDINGS §9).
// ============================================================================

import {
  SQUARE_BINGO_FREE_INDEX,
  SQUARE_BINGO_PATTERN_LABELS,
  squareBingoPatternsKnown,
  squareBingoVoidLabel,
  squareBingoWins,
  squareBingoFourCorners,
  squareBingoPoints,
  SquareBingoCard,
  SquareBingoCellResult,
  SquareBingoLiveCell,
  SquareBingoLiveOn,
  SquareBingoResolution,
  SquareBingoSquareCell,
} from '../../../api';
import { cornerMark, cornerWords, fourCornersLegendNote, resultsSource } from '../../../square-bingo-four-corners';
import { paidOnceLine, patternPays } from '../../../square-bingo-how-to-win';
import { liveCellWords, progressShort, progressWords } from '../../../square-bingo-live';

// LIVE SQUARE BINGO (2026-12-30): while the game is on and the API's live layer is switched on,
// `live` carries which squares the school's live stats have lit and the counts so far. Display
// only: a lit square is "live, not final", never a result. null (the switch off, or no answer)
// draws the card exactly as before, hatched slot and all.
type LiveMap = Map<number, SquareBingoLiveCell> | null;
const liveMapOf = (phase: SquareCardPhase, live: SquareBingoLiveOn | null | undefined): LiveMap =>
  phase === 'live' && live ? new Map(live.cells.map((c) => [c.index, c])) : null;

// What the page knows about the game, as the card must render it.
//   pretip   before tip-off: nothing to show but the squares
//   live     tipped, not final: LIVE TRACKING IS NOT BUILT — drawn, visibly empty
//   final    final, and the resolution settled (resolved or partial)
//   pending  final, but the box score could not settle it yet (unresolvable)
//   off      postponed or canceled: the card is held, nothing settles
export type SquareCardPhase = 'pretip' | 'live' | 'final' | 'pending' | 'off';

type Settled = Exclude<SquareBingoCellResult, { free: true }>;

function resultOf(resolution: SquareBingoResolution | null, index: number): Settled | null {
  if (!resolution) return null;
  const r = resolution.cells.find((c) => c.index === index);
  return r && !r.free ? r : null;
}

type ExactFill = SquareBingoSquareCell['exactFill'];

// A square met EXACTLY, in plain words -- never "push" (sportsbook vocabulary,
// square-library.ts DISPLAY TEXT). Two kinds, from the server: T36 at 7 turnovers landed
// exactly on its number; T21 tied at the half was level. "Level" is wrong for the first.
function exactWords(kind: ExactFill, pushesFill: boolean): string {
  if (kind === null && process.env.NODE_ENV !== 'production') {
    throw new Error('square bingo: a square settled exactly, but the server says it cannot be');
  }
  const what = kind === 'tie' ? 'tied' : kind === 'number' ? 'landed exactly on its number' : 'met exactly';
  return pushesFill ? `Filled — ${what}, which counts on this card` : `Not filled — ${what}, which doesn’t count on this card`;
}

// The final band's count of exactly-met squares, split by kind: "1 exactly on its number
// · 1 tied, both filled". Empty when there are none.
export function exactSummary(card: SquareBingoCard, resolution: SquareBingoResolution): string {
  const kinds = resolution.cells
    .filter((c) => !c.free && c.result === 'push')
    .map((c) => { const cell = card.cells[c.index]; return cell.free ? null : cell.exactFill; });
  const onNumber = kinds.filter((k) => k !== 'tie').length;
  const tied = kinds.filter((k) => k === 'tie').length;
  if (onNumber + tied === 0) return '';
  const parts = [onNumber ? `${onNumber} exactly on its number` : '', tied ? `${tied} tied` : ''].filter(Boolean);
  const all = onNumber + tied > 1 ? (card.pushesFill ? 'all filled' : 'none counted') : card.pushesFill ? 'filled' : 'not counted';
  return ` · ${parts.join(' · ')}, ${all}`;
}

// The words for a settled square, for the panel, the list and the aria-label.
function resultWords(r: Settled | null, pushesFill: boolean, kind: ExactFill): string {
  if (!r) return '';
  switch (r.result) {
    case 'hit':
      return 'Hit';
    case 'miss':
      return 'Missed';
    case 'push':
      return exactWords(kind, pushesFill);
    case 'void':
      // An NFL quarter or NHL period square whose scores are not in yet: it settles when they are, so it is not void.
      if (r.voidReason === 'quarters-missing' || r.voidReason === 'periods-missing') return squareBingoVoidLabel(r.voidReason);
      return `Void — ${squareBingoVoidLabel(r.voidReason)}`;
  }
}

function phaseWords(phase: SquareCardPhase): string {
  switch (phase) {
    case 'pretip':
      return 'Settles after the final';
    case 'live':
      return 'Live tracking isn’t built yet — settles after the final';
    case 'pending':
      return 'Waiting on the box score';
    case 'off':
      return 'The game is off — nothing settles';
    default:
      return '';
  }
}

// Cells on a completed line, for the outline. Drawn from the card's own masks and
// the SERVER's list of completed lines — never from a mask test here.
function cellsOnCompletedLines(card: SquareBingoCard, resolution: SquareBingoResolution | null): Set<number> {
  const on = new Set<number>();
  if (!resolution) return on;
  const lineMasks = card.patternMasks.straight_line ?? [];
  for (const i of resolution.lines) {
    const mask = lineMasks[i];
    if (mask === undefined) continue;
    for (let c = 0; c < 25; c += 1) if (mask & (1 << c)) on.add(c);
  }
  return on;
}

// ---------------------------------------------------------------------------
// THE GRID
// ---------------------------------------------------------------------------
export function SquareCard({
  card,
  resolution,
  phase,
  selected,
  onSelect,
  live,
}: {
  card: SquareBingoCard;
  resolution: SquareBingoResolution | null;
  phase: SquareCardPhase;
  selected: number | null;
  onSelect: (index: number | null) => void;
  live?: SquareBingoLiveOn | null;
}) {
  const settled = phase === 'final' ? resolution : null;
  const lm = liveMapOf(phase, live);
  const online = cellsOnCompletedLines(card, settled);
  // FOUR CORNERS AT HALFTIME: a decided corner shows its halftime result from the break on
  // -- the server's, never worked out here. At the final the resolution carries the same
  // result for the cell, so the badge stays and the cell takes the usual daub.
  const fc = squareBingoFourCorners(card.fourCorners);
  const fcCorner = new Map((fc?.corners ?? []).filter((c) => c.result !== null).map((c) => [c.index, c]));

  return (
    <div className="sqb-grid" role="group" aria-label="Your square bingo card">
      {card.cells.map((cell) => {
        if (cell.free) {
          return (
            <div key={cell.index} className="sqb-cell sqb-cell--free" aria-label="Free square">
              <span className="sqb-cell__label">FREE</span>
            </div>
          );
        }
        const r = resultOf(settled, cell.index);
        const fcc = fcCorner.get(cell.index);
        const cls = [
          'sqb-cell',
          r ? `sqb-cell--${r.result}` : '',
          phase === 'live' ? 'sqb-cell--live' : '',
          lm?.get(cell.index)?.lit ? 'sqb-cell--lit' : '',
          online.has(cell.index) ? 'sqb-cell--online' : '',
          cell.corner ? 'sqb-cell--corner' : '',
          selected === cell.index ? 'sqb-cell--selected' : '',
          fcc && !r ? `sqb-cell--fc-${fcc.result}` : '',
          fcc?.counted ? 'sqb-cell--fc-counted' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const lc = lm?.get(cell.index);
        const lp = lm ? progressWords(lc) : null;
        const state = r ? resultWords(r, card.pushesFill, cell.exactFill) : fcc ? `Four Corners: ${cornerWords(fcc)}.`
          : lm ? `${liveCellWords(lc)}${lp ? `. ${lp}` : ''}` : phaseWords(phase);
        const short = lm ? progressShort(lc) : null;
        return (
          <button
            key={cell.index}
            type="button"
            className={cls}
            aria-pressed={selected === cell.index}
            aria-label={`${cell.text}. ${state}`}
            onClick={() => onSelect(selected === cell.index ? null : cell.index)}
          >
            <span className="sqb-cell__label">{cell.short}</span>
            {fcc && cornerMark(fcc) && <span className="sqb-cell__fc" aria-hidden="true">{cornerMark(fcc)}</span>}
            {/* THE LIVE SLOT, DRAWN EMPTY ON PURPOSE. Mid-game this is where a
                cell will show progress toward its threshold and a provisional or
                confirmed daub (sharp-foxx-api docs/square-bingo/FINDINGS.md §19). Nothing feeds
                it yet, so it is hatched rather than absent: the live state is
                designed, visibly unimplemented, and will not be retrofitted. */}
            {phase === 'live' && !lm && <span className="sqb-cell__slot" aria-hidden="true" />}
            {lm && short && <span className="sqb-cell__count" aria-hidden="true">{short}</span>}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// THE PANEL — the selected square, verbatim.
// ---------------------------------------------------------------------------
export function SquareDetail({
  card,
  resolution,
  phase,
  selected,
  live,
  teams,
}: {
  card: SquareBingoCard;
  resolution: SquareBingoResolution | null;
  phase: SquareCardPhase;
  selected: number | null;
  live?: SquareBingoLiveOn | null;
  teams?: { home: string; away: string };
}) {
  const cell = selected === null ? null : card.cells[selected];
  const lm = liveMapOf(phase, live);
  const fc = squareBingoFourCorners(card.fourCorners);
  if (!cell || cell.free) {
    return (
      <p className="sqb-detail sqb-detail--empty">
        Tap a square to read it in full. Tapping only shows a square. {resultsSource(fc)}
      </p>
    );
  }
  const r = resultOf(phase === 'final' ? resolution : null, cell.index);
  // A Four Corners corner on a halftime card: its halftime state, never "settles after the final".
  const fcc = fc?.rule === 'halftime' ? fc.corners.find((c) => c.index === cell.index) ?? null : null;
  return (
    <section className="sqb-detail" aria-live="polite">
      <p className="sqb-detail__text">{cell.text}</p>
      <p className={`sqb-detail__state${r ? ` sqb-detail__state--${r.result}` : ''}`}>
        {r ? resultWords(r, card.pushesFill, cell.exactFill) : fcc ? cornerWords(fcc) : lm ? liveCellWords(lm.get(cell.index)) : phaseWords(phase)}
      </p>
      {lm && !fcc && progressWords(lm.get(cell.index), teams) && (
        <p className="sqb-detail__meta">So far: {progressWords(lm.get(cell.index), teams)}</p>
      )}
      {fcc ? (
        <p className="sqb-detail__meta">
          {fc?.kind === 'naia'
            ? 'Four Corners square: decided by the halftime score, confirmed at the gym or, if nobody does, from the official box score after the game.'
            : 'Four Corners square: decided at the halftime horn from the first-half stats, and final then.'}
          {fcc.whyNotChecked ? ` ${fcc.whyNotChecked}` : ''}
          {fcc.counted ? ' It couldn’t be checked, so it counts for you (one per card).' : ''}
        </p>
      ) : cell.corner && (
        <p className="sqb-detail__meta">
          {cell.corner === 'stand-in' ? 'Corner square (a stand-in)' : 'Corner square'}
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// ALL 24, in grid order.
// ---------------------------------------------------------------------------
export function SquareList({
  card,
  resolution,
  phase,
  live,
  teams,
}: {
  card: SquareBingoCard;
  resolution: SquareBingoResolution | null;
  phase: SquareCardPhase;
  live?: SquareBingoLiveOn | null;
  teams?: { home: string; away: string };
}) {
  const squares = card.cells.filter((c): c is SquareBingoSquareCell => !c.free);
  const lm = liveMapOf(phase, live);
  const fc = squareBingoFourCorners(card.fourCorners);
  const fcAt = (i: number) => (fc?.rule === 'halftime' ? fc.corners.find((c) => c.index === i && c.result !== null) ?? null : null);
  return (
    <details className="sqb-list">
      <summary className="sqb-list__toggle">Show all 24 squares</summary>
      <ol className="sqb-list__items">
        {squares.map((cell) => {
          const r = resultOf(phase === 'final' ? resolution : null, cell.index);
          const row = Math.floor(cell.index / 5) + 1;
          const col = (cell.index % 5) + 1;
          return (
            <li key={cell.index} className={`sqb-list__item${r ? ` sqb-list__item--${r.result}` : ''}${!r && lm?.get(cell.index)?.lit ? ' sqb-list__item--lit' : ''}`}>
              <span className="sqb-list__pos">
                Row {row}, square {col}
              </span>
              <span className="sqb-list__text">{cell.text}</span>
              {r ? <span className="sqb-list__state">{resultWords(r, card.pushesFill, cell.exactFill)}</span>
                : fcAt(cell.index) ? <span className="sqb-list__state">Four Corners: {cornerWords(fcAt(cell.index)!)}</span>
                : lm && (lm.get(cell.index)?.lit || progressWords(lm.get(cell.index), teams)) && (
                  <span className="sqb-list__state">
                    {lm.get(cell.index)?.lit ? 'Lit, live, not final' : ''}
                    {lm.get(cell.index)?.lit && progressWords(lm.get(cell.index), teams) ? ' · ' : ''}
                    {progressWords(lm.get(cell.index), teams) ?? ''}
                  </span>
                )}
            </li>
          );
        })}
      </ol>
    </details>
  );
}

// ---------------------------------------------------------------------------
// THE PATTERNS — this card's own set, by name, with a small diagram of each.
// ---------------------------------------------------------------------------
function MiniMask({ mask }: { mask: number }) {
  return (
    <span className="sqb-mini" aria-hidden="true">
      {Array.from({ length: 25 }, (_, c) => (
        <span
          key={c}
          className={`sqb-mini__dot${mask & (1 << c) ? ' sqb-mini__dot--on' : ''}${
            c === SQUARE_BINGO_FREE_INDEX ? ' sqb-mini__dot--free' : ''
          }`}
        />
      ))}
    </span>
  );
}

// ---------------------------------------------------------------------------
// WHAT THE CARD WON — the first thing on a settled card (2026-12-16). A real card
// completed a diagonal and four corners, and the page gave only its hit count; the fan
// had to find the shapes. Nothing completed is said too, never left to be counted.
// ---------------------------------------------------------------------------
export function SquareWins({ card, resolution }: { card: SquareBingoCard; resolution: SquareBingoResolution }) {
  if (!squareBingoPatternsKnown(card)) {
    return (
      <section className="sqb-wins">
        <h2 className="sqb-wins__title">Your card has settled</h2>
        <p className="sqb-wins__text">This version of the app can’t name the patterns on this card.</p>
      </section>
    );
  }
  const wins = squareBingoWins(card, resolution);
  if (wins.length === 0) {
    return (
      <section className="sqb-wins">
        <h2 className="sqb-wins__title">No bingo this time</h2>
        <p className="sqb-wins__text">This card didn’t complete a line or any other pattern.</p>
      </section>
    );
  }
  return (
    <section className="sqb-wins sqb-wins--won">
      <h2 className="sqb-wins__title">{resolution.bingo ? 'Bingo!' : 'Pattern complete!'}</h2>
      <p className="sqb-wins__text">Your card completed:</p>
      <ul className="sqb-wins__list">
        {wins.map((w) => (
          <li key={w.key} className="sqb-wins__item">
            <MiniMask mask={w.mask} />
            {w.name}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SquarePatterns({
  card,
  resolution,
  phase,
}: {
  card: SquareBingoCard;
  resolution: SquareBingoResolution | null;
  phase: SquareCardPhase;
}) {
  if (!squareBingoPatternsKnown(card)) {
    // FINDINGS §9: never fall back to the newest set. The squares above are still
    // right — they are the card's own — but which shapes pay is not known here.
    return (
      <p className="sqb-patterns sqb-patterns--unknown">
        This page can’t show your card’s patterns yet. Refresh the page to load the
        latest version. Your squares above are unaffected.
      </p>
    );
  }
  const settled = phase === 'final' ? resolution : null;
  const fc = squareBingoFourCorners(card.fourCorners);
  const fcNote = fourCornersLegendNote(fc);
  const points = squareBingoPoints(card.points);
  const pays = patternPays(points);
  const once = paidOnceLine(fc, points);
  return (
    <section className="sqb-patterns">
      <ul className="sqb-patterns__list">
        {Object.entries(card.patternMasks).map(([key, masks]) => {
          // Four Corners on a halftime card is the halftime game, won from the fourCorners block;
          // on a post-tip card it can't be won. Either way not the full-game pattern.
          const fcKey = key === 'four_corners' && fcNote !== null;
          const won = fcKey ? fc?.status === 'won' : settled?.patterns[key] === true;
          // Straight Line has twelve instances; its diagram shows one and says so.
          const many = masks.length > 1;
          return (
            <li key={key} className={`sqb-pattern${won ? ' sqb-pattern--won' : ''}`}>
              {masks[0] !== undefined && <MiniMask mask={masks[0]} />}
              <span className="sqb-pattern__name">
                {SQUARE_BINGO_PATTERN_LABELS[key]}
                {(many || (pays && !fcKey)) && (
                  <span className="sqb-pattern__note">{[many ? `any of ${masks.length}` : null, fcKey ? null : pays].filter(Boolean).join(' · ')}</span>
                )}
                {fcKey && <span className="sqb-pattern__note">{fcNote}</span>}
              </span>
              {won && <span className="sqb-pattern__won">won</span>}
            </li>
          );
        })}
      </ul>
      {once && <p className="sqb-patterns__once">{once}</p>}
      {/* The pattern set this card was issued under (card.patternsVersion) is stored and returned,
          and judges the card forever, but a fan has no use for the label: not shown (2026-12-28). */}
    </section>
  );
}
