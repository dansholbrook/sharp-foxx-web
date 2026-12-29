'use client';

// /play/who-wins -- where the Play page's Who Wins? button goes (2026-12-27).
//
// WHY A PAGE AND NOT A LINK. Predictions are made on a game's own page, and the feed's
// "Make your picks" band that used to list them was folded into "In play" (feed-picks
// InPlayBand), which for a new fan fills its three rows with open contests before any
// game. So this page asks GET /predictions/open-games, which answers in the API's
// order (live first, then soonest), and sends the fan to the first game with a
// question open, at its predictions board (#predictions, predictions.tsx scrolls to
// it once the board has loaded).
//
// Signed out, it sends the visitor to log in and back here, like every guarded page;
// the Play page itself sends a signed-out visitor through sign-up with this page as
// the next stop, so a new fan lands on a board straight from sign-up.
//
// On localhost, ?mock=one | none | error shows each state without a session.
//
// EVERY GAME (2026-12-29). The page asks GET /predictions/who-wins first. While
// WHO_WINS_EVERY_GAME_ENABLED is on it answers with every game taking picks, and the
// page shows them all (who-wins-list.tsx) instead of jumping. Off, it answers
// enabled: false and the page does exactly what it did before, below. A failed list
// read falls back to the jump too, so a missing route cannot blank the page.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getOpenPickGames, getWhoWinsList, OpenPickGame, WhoWinsList as List } from '../../api';
import { WhoWinsList } from './who-wins-list';
import { useAuth } from '../../auth-context';
import { markReplace } from '../../nav-trail';
import { loginHrefHere } from '../../safe-next';

type State = { kind: 'finding' } | { kind: 'none' } | { kind: 'error'; message: string } | { kind: 'list'; list: List };

const MOCK_GAME_ID = '00000000-0000-4000-8000-000000000001';

function devMock(): string | null {
  if (process.env.NODE_ENV === 'production' || typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('mock');
}

function boardPath(eventId: string): string {
  return `/games/${encodeURIComponent(eventId)}#predictions`;
}

function firstOpenGame(games: OpenPickGame[]): OpenPickGame | null {
  return games.find((g) => g.openCount > 0) ?? null;
}

export default function WhoWinsPage() {
  const router = useRouter();
  const { token } = useAuth();
  const [state, setState] = useState<State>({ kind: 'finding' });

  useEffect(() => {
    const mock = devMock();
    if (mock) {
      if (mock === 'none') setState({ kind: 'none' });
      else if (mock === 'error') setState({ kind: 'error', message: '500 mock: open games failed' });
      else if (mock === 'one') { markReplace(); router.replace(boardPath(MOCK_GAME_ID)); }
      return;
    }
    if (!token) {
      router.replace(loginHrefHere());
      return;
    }
    let live = true;
    getWhoWinsList(token)
      .then((list) => list, () => null)
      .then((list) => {
        if (!live) return null;
        if (list?.enabled) { setState({ kind: 'list', list }); return null; }
        return getOpenPickGames(token);
      })
      .then((games) => {
        if (!games) return;
        if (!live) return;
        const g = firstOpenGame(games);
        if (!g) { setState({ kind: 'none' }); return; }
        markReplace();
        router.replace(boardPath(g.eventId));
      })
      .catch((err: unknown) => {
        if (live) setState({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
      });
    return () => { live = false; };
  }, [token, router]);

  return (
    <div className="pubhome play">
      <main className="pubhome-main">
        <header className="play-head">
          <h1 className="play-title">Who Wins?</h1>
        </header>
        {state.kind === 'list' && token && <WhoWinsList token={token} list={state.list} />}
        {state.kind !== 'list' && <section className="pubhome-section play-closed">
          {state.kind === 'finding' && <p className="pubhome-muted" aria-live="polite">Finding a game you can pick…</p>}
          {state.kind === 'none' && (
            <>
              <h2 className="play-closed-title">No game has a question open right now.</h2>
              <p className="pubhome-muted play-closed-text">New questions open before each game.</p>
              <Link href="/play" className="pubhome-section-link">See what you can play <span aria-hidden="true">→</span></Link>
            </>
          )}
          {state.kind === 'error' && (
            <>
              <p className="error" role="alert">{state.message}</p>
              <Link href="/play" className="pubhome-section-link">Back to Play <span aria-hidden="true">→</span></Link>
            </>
          )}
        </section>}
      </main>
    </div>
  );
}
