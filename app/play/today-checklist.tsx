'use client';

// TODAY'S GAMES CHECKLIST (2026-12-29) -- on the Play page under the heading, and at the
// bottom of "Your card is in" (dealt.tsx). SIGNED-IN FANS ONLY: signed out it renders
// nothing (there is nobody to check off).
//
// ONE READ, GET /arena/today/mine (api.ts getTodayChecklist): the token's own fan,
// never anyone else's. Every word here comes from it:
//   one small bar per game   its name and one word: Played (orange), Open or Closed.
//                            A closed game adds when it opens, when the API knows.
//   "2 of 5 played"          the API's played / total, which count only games open to
//                            the fan today: a broken or hidden game is not in the list,
//                            and a game that never opened today is shown but not counted,
//                            so the list can always be finished.
// No bonus for finishing, and the page does not suggest one.
// A failed read hides the checklist: nothing is guessed.
import { useEffect, useState } from 'react';
import { ChecklistKey, getTodayChecklist, TodayChecklist as Checklist } from '../api';
import { NAMES, opensWords } from './play-cards';

const NAME: Record<ChecklistKey, string> = { squareBingo: 'Bingo', ...NAMES };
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

export function TodayChecklist({ list }: { list: Checklist | null | undefined }) {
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
          <li key={g.key} className={`pcheck-bar pcheck-bar--${g.status}`}>
            <span className="pcheck-name">{NAME[g.key]}</span>
            <span className="pcheck-word">
              {WORD[g.status]}
              {g.status === 'closed' && g.nextOpensAt && (
                <span className="pcheck-next"> · {opensWords(g.nextOpensAt, now).replace(/\.$/, '')}</span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
