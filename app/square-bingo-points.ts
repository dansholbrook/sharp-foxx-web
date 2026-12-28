// ============================================================================
// WHAT A FAN IS TOLD ABOUT BINGO POINTS (2026-12-28). Every number comes from the API's
// points block (api.ts SquareBingoPoints): the amount, the daily limit and the count.
// Nothing here is typed in, so a change to the settings changes the words.
//
// Each function returns null when there is nothing true to say, and every caller
// renders nothing for null. A null block (an API from before points, or a malformed
// answer) therefore leaves a page exactly as it was.
//
// The rule, for reference: the first `dailyLimit` winning cards on an ET game date earn
// `amount` points each, decided at each card's first win, in the order cards are graded.
// Points are never taken back.
// ============================================================================
import { etDateKey, SquareBingoPoints } from './api';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

// "Dec 29", from the block's YYYY-MM-DD (a calendar date, so read at noon UTC).
export function pointsDay(gameDate: string): string {
  return new Date(`${gameDate}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

// "today" when the game's date is today in ET, else "on Dec 29".
function onDay(gameDate: string): string {
  return gameDate === etDateKey(new Date().toISOString()) ? 'today' : `on ${pointsDay(gameDate)}`;
}

// On the card, once it is decided. Only 'paid' and 'over_limit' are decisions a fan
// needs told; an undecided or ineligible card says nothing about points.
export function cardPointsLine(p: SquareBingoPoints | null): { text: string; tone: 'won' | 'plain' } | null {
  if (!p) return null;
  if (p.state === 'paid' && p.resultChanged) {
    return {
      text: `A box score correction changed this card’s result. It no longer has a bingo, but you keep the ${p.amount} points.`,
      tone: 'plain',
    };
  }
  if (p.state === 'paid') return { text: `This card won. +${p.amount} points.`, tone: 'won' };
  if (p.state === 'over_limit') {
    return {
      text: `This card won. You’d already earned points on ${plural(p.dailyLimit, 'card')} for ${pointsDay(p.gameDate)}, so this one doesn’t add points.`,
      tone: 'plain',
    };
  }
  return null;
}

// Before the fan has a card ("Get my card"). Nothing when points are off.
export function beforeCardLine(p: SquareBingoPoints | null): string | null {
  if (!p || p.state !== 'unpaid' || p.amount === 0) return null;
  if (p.paidOnDate >= p.dailyLimit) {
    return `You’ve earned points on ${plural(p.dailyLimit, 'card')} ${onDay(p.gameDate)}. You can still play this card, but it won’t earn points.`;
  }
  return p.dailyLimit === 1
    ? `Your first winning card each day earns ${p.amount} points.`
    : `Your first ${p.dailyLimit} winning cards each day earn ${p.amount} points.`;
}

// The short word on a row of the fan's card list.
export function cardPointsTag(p: SquareBingoPoints | null): string | null {
  if (!p) return null;
  if (p.state === 'paid') return `+${p.amount} points`;
  if (p.state === 'over_limit') return 'No points (daily limit)';
  return null;
}
