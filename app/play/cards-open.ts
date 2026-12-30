// CARDS OPEN NOW (2026-12-30) -- one rule for every page that offers a bingo card: home,
// Play, a game page, the chips. A page reads the API once, and a fan can sit on it past
// tip-off; "Get my free card" must not outlive the tip.
//
// The rule is the card page's own (arena/square-bingo/[eventId]/page.tsx phaseOf): a
// pre-game card ('open') is dealt only before the start time; past it, only a second-half
// card ('halftime-open', which the API offers only while it is following the game live).
// The API applies the same rule on every read (square-bingo.service.ts cardWindow), so this
// only stops a page that has already loaded from offering a card that can no longer be dealt.
import { useEffect } from 'react';
import type { EventListItem } from '../api';

export const tipped = (scheduledAt: string, now: Date): boolean => {
  const t = new Date(scheduledAt).getTime();
  return !Number.isNaN(t) && t <= now.getTime();
};

export function cardOpenNow(e: Pick<EventListItem, 'bingo' | 'scheduledAt'>, now: Date): boolean {
  const w = e.bingo?.window;
  if (w === 'halftime-open') return true;
  return w === 'open' && !tipped(e.scheduledAt, now);
}

// A page holding `now` moves it on a second or so after the next of these start times, so
// its reads run again and a game that just tipped drops out.
const MAX_WAIT_MS = 6 * 3600_000;
export function useTipClock(now: Date, setNow: (d: Date) => void, starts: readonly string[]): void {
  const key = starts.join('|');
  useEffect(() => {
    const next = starts
      .map((s) => new Date(s).getTime())
      .filter((t) => !Number.isNaN(t) && t > now.getTime())
      .sort((a, b) => a - b)[0];
    if (next === undefined) return;
    const wait = Math.min(MAX_WAIT_MS, Math.max(0, next - Date.now() + 1500));
    const timer = setTimeout(() => setNow(new Date()), wait);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, key, setNow]);
}
