// ============================================================================
// WHAT A FAN IS TOLD ABOUT FOUR CORNERS AT HALFTIME (2026-12-29). Every number and every
// result comes from the API's fourCorners block (api.ts SquareBingoFourCorners). Each
// function returns null when there is nothing true to say; callers render nothing then.
// ============================================================================
import { SquareBingoFourCorners, SquareBingoFourCornersCorner } from './api';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

// The band at the top of the card.
export function fourCornersLine(fc: SquareBingoFourCorners | null, names?: { home: string; away: string }): { text: string; tone: 'won' | 'plain' | 'off' } | null {
  if (!fc) return null;
  if (fc.kind === 'naia') return naiaLine(fc, names);
  const counted = fc.corners.some((c) => c.counted) ? ' One corner couldn’t be checked, so it counted for you.' : '';
  switch (fc.status) {
    case 'cannot-win':
      return { text: 'This card was issued after tip-off, so it can’t win Four Corners. Lines, the X and the Foxx Trail still count.', tone: 'off' };
    case 'waiting':
      return {
        text: fc.winPoints > 0
          ? `Four Corners is decided at halftime: all four corners by the break wins ${fc.winPoints} points.`
          : 'Four Corners is decided at halftime: all four corners by the break wins.',
        tone: 'plain',
      };
    case 'won':
      if (fc.points?.state === 'paid') return { text: `Four Corners at halftime! +${fc.points.amount} points.${counted}`, tone: 'won' };
      if (fc.points?.state === 'over_limit') return { text: `Four Corners at halftime! You’d already earned Four Corners points on today’s cards, so this one doesn’t add points.${counted}`, tone: 'won' };
      return { text: `Four Corners at halftime!${counted}`, tone: 'won' };
    case 'not-won':
      if (fc.unchecked >= 2 && !fc.corners.some((c) => c.result === 'miss')) {
        return { text: `${plural(fc.unchecked, 'corner')} couldn’t be checked at halftime, so this card can’t win Four Corners.`, tone: 'plain' };
      }
      return { text: 'Four Corners didn’t come in by halftime.', tone: 'plain' };
  }
}

// Where results come from, said once for every place that says it (the tap hint, the detail
// panel, the footer). A halftime card's corners do NOT come from the final box score.
export function resultsSource(fc: SquareBingoFourCorners | null): string {
  if (fc?.rule === 'halftime' && fc.kind === 'naia') return 'Your four corners are decided by the halftime score; every other square comes from the game’s final box score.';
  return fc?.rule === 'halftime'
    ? 'Your four corners are decided at halftime; every other square comes from the game’s final box score.'
    : 'Results come from the game’s final box score.';
}

// The live band at the top of the card.
export function liveBandText(fc: SquareBingoFourCorners | null): string {
  if (fc?.rule === 'halftime' && fc.kind === 'naia') {
    return fc.status === 'won' || fc.status === 'not-won'
      ? 'Your four corners are settled from the halftime score and won’t change. The rest of your card settles from the final box score.'
      : 'The game is on. Your four corners are decided by the halftime score; the rest of your card settles from the final box score.';
  }
  if (fc?.rule === 'halftime') {
    return fc.status === 'won' || fc.status === 'not-won'
      ? 'Halftime is settled: your four corners are final, and a stat corrected later won’t change them. The rest of your card settles from the final box score.'
      : 'The game is on. Your four corners are decided at halftime; the rest of your card settles from the final box score.';
  }
  return 'The game is on. Live tracking isn’t built yet, so squares don’t light up during play — your card settles from the final box score.';
}

// The Four Corners entry in the pattern legend, on a card where it is not a full-game pattern.
export function fourCornersLegendNote(fc: SquareBingoFourCorners | null): string | null {
  if (!fc) return null;
  if (fc.rule === 'none') return 'can’t win on this card';
  return fc.winPoints > 0 ? `at halftime · ${fc.winPoints} points` : 'at halftime';
}

// NAIA / Sidearm cards: decided by the two halftime scores, confirmed at the gym, or, if nobody
// does, from the official box score after the game. The words must make sense whenever the
// fan reads them: during the half, or the next morning when a posted score settles it.
function naiaLine(fc: SquareBingoFourCorners, names?: { home: string; away: string }): { text: string; tone: 'won' | 'plain' | 'off' } {
  const pts = fc.points?.state === 'paid' ? ` +${fc.points.amount} points.` : fc.points?.state === 'over_limit' ? ' You’d already earned Four Corners points on today’s cards, so this one doesn’t add points.' : '';
  const score = fc.halfScore ? `${names ? `${names.away} ${fc.halfScore.away}, ${names.home} ${fc.halfScore.home}` : `${fc.halfScore.away}–${fc.halfScore.home}`}` : null;
  const how = fc.settledBy === 'posted'
    ? `Nobody confirmed the halftime score at the gym, so your corners were settled after the game from the official box score${score ? ` (halftime: ${score})` : ''}.`
    : score ? `Halftime score, confirmed at the gym: ${score}.` : '';
  switch (fc.status) {
    case 'cannot-win':
      return { text: 'This card was issued after tip-off, so it can’t win Four Corners. Lines, the X and the Foxx Trail still count.', tone: 'off' };
    case 'waiting':
      return {
        text: `Four Corners is decided by the halftime score: all four corners wins${fc.winPoints > 0 ? ` ${fc.winPoints} points` : ''}. `
          + 'It’s confirmed at the gym at halftime. If nobody confirms it, it’s settled from the official box score after the game.',
        tone: 'plain',
      };
    case 'won':
      return { text: `${fc.settledBy === 'posted' ? 'Four Corners!' : 'Four Corners at halftime!'}${pts} ${how}`.trim(), tone: 'won' };
    case 'not-won':
      if (fc.unchecked >= 2 && !fc.corners.some((c) => c.result === 'miss')) {
        return { text: 'The halftime score was never confirmed or posted, so Four Corners couldn’t be decided on this card.', tone: 'plain' };
      }
      return { text: `Four Corners didn’t come in. ${how}`.trim(), tone: 'plain' };
  }
}

// One corner's state in words, for the list and the cell's spoken label.
export function cornerWords(c: SquareBingoFourCornersCorner): string {
  if (c.result === 'hit') return 'In by halftime';
  if (c.result === 'miss') return 'Not by halftime';
  if (c.result === 'unchecked') return c.counted ? 'Not checked: counted for you' : 'Not checked';
  return 'Decided at halftime';
}

// The cell badge: a mark, never a colour alone.
export function cornerMark(c: SquareBingoFourCornersCorner): string | null {
  if (c.result === 'hit') return '✓';
  if (c.result === 'miss') return '✗';
  if (c.result === 'unchecked') return c.counted ? '✓?' : '?';
  return null;
}
