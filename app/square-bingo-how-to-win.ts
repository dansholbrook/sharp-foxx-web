// ============================================================================
// HOW THIS CARD WINS, IN A FEW WORDS (2027-01-01): the box above the card, what each pattern
// pays, and where results come from. Every amount is the API's (the card's points and
// fourCorners blocks); nothing is typed in, and an amount that is not known is left out.
//
// WHAT PAYS. A winning card is paid ONCE, whichever patterns it completes (API
// square-bingo-points.service.ts). Four Corners at halftime is separate and adds its own.
//
// THE BOX MAY NOT GROW. The whole card fits one phone screen under it: each text here is no
// longer than the one it replaced for the same card (about 190 characters on a Sidearm card,
// 80 on a live-feed card, 110 on a card issued after tip-off).
// ============================================================================
import { SquareBingoFourCorners, SquareBingoLive, SquareBingoLiveOn, SquareBingoPoints } from './api';

// The live layer, only for a game that HAS live squares. The API's answer is one switch for the
// whole site: for a game with no live stats feed it says 'waiting' for good. A Sidearm card
// (kind 'naia') is read live; any other game counts once a read has arrived. An NFL or NHL card's answer is
// for its own game, so 'enabled' is enough.
export function liveSquares(v: SquareBingoLive | null, fc: SquareBingoFourCorners | null): SquareBingoLiveOn | null {
  return v?.enabled && (v.sport !== undefined || fc?.kind === 'naia' || v.lastReadAt !== null) ? v : null;
}

// What completing a pattern pays this card: 0 = nothing more, or not known.
function cardPays(p: SquareBingoPoints | null): number {
  if (!p || (p.state !== 'unpaid' && p.state !== 'paid')) return 0;
  return p.state === 'unpaid' && p.paidOnDate >= p.dailyLimit ? 0 : p.amount;
}

// The box above the card, until Four Corners is decided. null: nothing to say.
export function howToWinLine(
  fc: SquareBingoFourCorners | null, p: SquareBingoPoints | null,
  phase: 'pretip' | 'live' | 'pending' | 'final' | 'off', live: boolean,
): { text: string; tone: 'plain' | 'off' } | null {
  if (!fc || phase === 'off' || (fc.status !== 'waiting' && fc.status !== 'cannot-win')) return null;
  const over = phase === 'pending' || phase === 'final';
  if (fc.status === 'cannot-win') {
    const no = 'This card was issued after tip-off, so it can’t win Four Corners.';
    return { text: over ? no : `${five(p)} ${no}`, tone: 'off' };
  }
  if (over) return { text: 'Your four corners are waiting on the halftime score.', tone: 'plain' };
  const marks = live ? ' Squares light up on their own, so there’s nothing to mark.'
    : fc.kind === 'naia' ? ' There’s nothing to mark: squares fill in from the final box score.' : '';
  const corners = fc.winPoints > 0 ? ` All four corners at halftime wins ${fc.winPoints} ${cardPays(p) > 0 ? 'more' : 'points'}.` : ' All four corners at halftime wins too.';
  return { text: `${five(p)}${marks}${corners}`, tone: 'plain' };
}
const five = (p: SquareBingoPoints | null) => (cardPays(p) > 0 ? `Get five in a row to win ${cardPays(p)} points.` : 'Get five in a row to win.');

// The note on one pattern in the list: "100 points". Four Corners decided at halftime has its
// own note (fourCornersLegendNote).
export function patternPays(p: SquareBingoPoints | null): string | null {
  return cardPays(p) > 0 ? `${cardPays(p)} points` : null;
}

// Under the list: how often a card pays.
export function paidOnceLine(fc: SquareBingoFourCorners | null, p: SquareBingoPoints | null): string | null {
  const corners = fc?.rule === 'halftime' && fc.winPoints > 0;
  const cards = (n: number) => `${n} winning card${n === 1 ? '' : 's'}`;
  if (p?.state === 'unpaid' && p.amount > 0 && p.paidOnDate >= p.dailyLimit) {
    return `You’ve already earned points on ${cards(p.dailyLimit)} for this day, the most a day pays. This card can still win, but these patterns won’t add points.`
      + (corners ? ' Four Corners is counted separately.' : '');
  }
  const n = cardPays(p);
  if (n === 0) return null;
  return `A card pays ${n} points once, even if it completes more than one pattern.`
    + (corners ? ` Four Corners at halftime is separate and pays its ${fc.winPoints} once.` : '')
    + ` Points are limited to your first ${cards(p!.dailyLimit)} each day${corners ? ', and Four Corners has its own daily limit' : ''}.`;
}

// Where results come from, in full: the small print under the card.
export function resultsFinePrint(fc: SquareBingoFourCorners | null, live: boolean, sport?: SquareBingoLiveOn['sport']): string {
  const halftime = fc?.rule === 'halftime';
  const corners = !halftime ? ''
    : fc.kind === 'naia'
      ? 'Your four corners are decided by the halftime score, confirmed at the gym. If nobody confirms it, it’s settled from the official box score after the game. '
      : 'Your four corners are decided at halftime. ';
  const rest = live
    ? `${halftime ? 'Your other squares' : 'Squares'} light up live and are confirmed by the final box score. ${sport === 'football' ? 'A yards square can go dark again if yards are lost.' : sport === 'hockey' ? 'A square can go dark again if the league corrects a count.' : 'A square that can still change waits for the final.'}`
    : halftime ? 'Every other square comes from the game’s final box score.' : 'Results come from the game’s final box score.';
  return corners + rest;
}
