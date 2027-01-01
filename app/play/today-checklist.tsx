'use client';

// TODAY'S GAMES CHECKLIST (2026-12-29) -- on the Play page under the heading, and at the
// bottom of "Your card is in" (dealt.tsx). SIGNED-IN FANS ONLY: signed out it renders
// nothing (there is nobody to check off).
//
// ONE READ, GET /arena/today/mine (api.ts getTodayChecklist): the token's own fan,
// never anyone else's. Every word here comes from it:
//   one small bar per game   its name and one word: Played (orange), Open or Closed.
//                            A closed game adds when it opens, when the API knows. Call Your
//                            Shot adds the shots left today.
//   "2 of 5 played"          the API's played / total, which count only games open to
//                            the fan today: a broken or hidden game is not in the list,
//                            and a game that never opened today is shown but not counted,
//                            so the list can always be finished.
// EVERY TILE IS A LINK (2026-12-30), at least 44px tall, the name on its own line and the
// status under it (a name is never cut off):
//   Played  the fan's own card, pick or board (the API's eventId / contestId for the one
//           made last today); Nightly Draw and the Oracle have one screen each.
//   Open    where the game is played: play-links.ts gamePath, the same as the game cards;
//           Bingo goes to the card for the next game the fan has no card on (`bingoNext`,
//           the home page's rule), else the Play page's bingo card.
//   Closed  the game's "How it works" page (play/game/[slug]).
// No bonus for finishing, and the page does not suggest one.
// A failed read hides the checklist: nothing is guessed.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChecklistGame, ChecklistKey, getTodayChecklist, OpenToday, TodayChecklist as Checklist } from '../api';
import { KEY_SLUG, NAMES, opensWords } from './play-cards';
import { bingoCardPath, gamePath } from './play-links';

const NAME: Record<ChecklistKey, string> = { squareBingo: 'Bingo', callYourShot: 'Call Your Shot', survivor: 'Survivor', playoffBracket: 'Playoff Bracket', ...NAMES };
const WORD = { played: 'Played', open: 'Open', closed: 'Closed' } as const;

// THE ONE READ, as a hook, so a screen that also lists games to play ("Keep playing",
// "More to play today") can leave out what the fan already played today from the same
// answer the checklist shows. undefined = still reading (or signed out: nothing to
// read); null = the read failed, so nothing is left out and the checklist is hidden.
// `version`: bump it after the fan plays something on this screen, to read again.
export function useTodayChecklist(token: string | null, version = 0): Checklist | null | undefined {
  const [list, setList] = useState<Checklist | null | undefined>(undefined);
  useEffect(() => {
    if (!token) { setList(undefined); return; }
    let live = true;
    getTodayChecklist(token)
      .then((r) => { if (live) setList(r); })
      .catch((err) => {
        if (process.env.NODE_ENV !== 'production') console.error('checklist: failed to load', err);
        if (live) setList(null);
      });
    return () => { live = false; };
  }, [token, version]);
  return list;
}

// The games the fan already played today, by the Play page's card keys: for leaving them
// out of "Keep playing" and "More to play today". Empty until the read is in.
export function playedToday(list: Checklist | null | undefined): Set<string> {
  return new Set((list?.games ?? []).filter((g) => g.status === 'played').map((g) => g.key));
}

const SLUG: Record<Exclude<ChecklistKey, 'callYourShot' | 'survivor' | 'playoffBracket'>, string> = { squareBingo: 'bingo', ...KEY_SLUG };
const enc = encodeURIComponent;

// Where one tile goes. `open`: GET /arena/open-today when the page has it (Pick'em's open
// contest); `bingoNext`: the next bingo game the fan holds no card for.
export function checklistHref(g: ChecklistGame, open: OpenToday | null, bingoNext: string | null): string {
  // One screen, open or not: the dial, with the fan's own shots.
  if (g.key === 'callYourShot') return '/shot';
  if (g.key === 'survivor') return '/survivor';
  // Shown only while a bracket takes picks; one page for both brackets.
  if (g.key === 'playoffBracket') return '/bracket';
  if (g.status === 'closed') return `/play/game/${SLUG[g.key]}`;
  if (g.status === 'played') {
    switch (g.key) {
      case 'squareBingo': return g.eventId ? bingoCardPath(g.eventId) : '/games/mine';
      case 'predictions': return g.eventId ? `/games/${enc(g.eventId)}` : '/games/mine';
      case 'squares': return g.contestId ? `/contests/${enc(g.contestId)}` : '/games/mine';
      case 'pickem': return g.contestId ? `/contests/${enc(g.contestId)}` : '/play';
      case 'bingo': return '/arena/bingo';
      case 'oracle': return '/arena/oracle';
    }
  }
  if (g.key === 'squareBingo') return bingoNext ? `${bingoCardPath(bingoNext)}?deal=1` : '/play#play-now';
  if (open) return gamePath(g.key, open);
  return g.key === 'pickem' ? '/play#play-now' : gamePath(g.key, { pickemContestId: null } as OpenToday);
}

export function TodayChecklist({ list, open = null, bingoNext = null }: {
  list: Checklist | null | undefined; open?: OpenToday | null; bingoNext?: string | null;
}) {
  const [now] = useState(() => new Date());
  if (!list || list.games.length === 0) return null;
  return (
    <section className="pcheck" aria-labelledby="pcheck-title">
      <div className="pcheck-head">
        <h2 id="pcheck-title" className="pcheck-title">Today&rsquo;s games</h2>
        {list.total > 0 && (
          <p className="pcheck-count" aria-live="polite">{list.played} of {list.total} played</p>
        )}
      </div>
      <ul className="pcheck-list">
        {list.games.map((g) => (
          <li key={g.key}>
            <Link href={checklistHref(g, open, bingoNext)} className={`pcheck-bar pcheck-bar--${g.status}`}>
              <span className="pcheck-name">{NAME[g.key]}</span>
              <span className="pcheck-word">
                {/* Survivor is one pick a week, often made on another day. */}
                {g.key === 'survivor' ? (g.status === 'played' ? 'Picked this week' : 'Pick a team')
                  : g.key === 'playoffBracket' ? (g.status === 'played' ? 'Bracket is in' : 'Make your picks') : WORD[g.status]}
                {g.left !== undefined && g.status !== 'closed' && (
                  <span className="pcheck-next"> · {g.left} {g.left === 1 ? 'shot' : 'shots'} left</span>
                )}
                {g.status === 'closed' && g.nextOpensAt && (
                  <span className="pcheck-next"> · {opensWords(g.nextOpensAt, now).replace(/\.$/, '')}</span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
