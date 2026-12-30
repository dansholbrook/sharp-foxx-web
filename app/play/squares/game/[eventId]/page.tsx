'use client';

// /play/squares/game/<eventId> -- A GAME WITH NO SCORE SQUARES BOARD YET (2026-12-29,
// SQUARES_ANY_GAME_ENABLED). The list (/play/squares) links here for a game nobody
// has claimed on. It shows the empty grid with the same axis key as a real board.
// Opening it creates nothing; the board is made by the first tap, in the same
// transaction as the claim (POST /contests/squares/game/:eventId/claim), and the
// page then moves to the new board. If the game already has a board (someone got
// there first), the page goes straight to it.

import { Fragment, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { claimSquareOnGame, getSquaresGame, SquaresGamePreview } from '../../../../api';
import { useAuth } from '../../../../auth-context';
import { useAgeGate } from '../../../../age-gate';
import { usePoints } from '../../../../points-context';
import { fanError } from '../../../../fan-error';
import { markReplace } from '../../../../nav-trail';
import { BackLink } from '../../../../back-link';
import { loginHrefHere } from '../../../../safe-next';
import { leagueWord, pts, tipWords } from '../../../game-list';

export default function SquaresGamePage() {
  const { eventId } = useParams<{ eventId: string }>();
  const router = useRouter();
  const { token } = useAuth();
  const { runGated } = useAgeGate();
  const { applyBalance } = usePoints();
  const [game, setGame] = useState<SquaresGamePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [now] = useState(() => new Date());

  useEffect(() => {
    if (!token) { router.replace(loginHrefHere()); return; }
    let live = true;
    getSquaresGame(token, eventId)
      .then((g) => {
        if (!live) return;
        if (g.contestId) { markReplace(); router.replace(`/contests/${encodeURIComponent(g.contestId)}`); return; }
        setGame(g);
      })
      .catch((err: unknown) => { if (live) setError(err instanceof Error ? err.message : String(err)); });
    return () => { live = false; };
  }, [token, eventId, router]);

  async function onTap(row: number, col: number) {
    if (!token || busy) return;
    setBusy(`${row}:${col}`);
    setError(null);
    try {
      const res = await runGated(() => claimSquareOnGame(token, eventId, { row, col }));
      if (res.balance != null) applyBalance(res.balance);
      markReplace();
      router.replace(`/contests/${encodeURIComponent(res.contestId)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(null);
    }
  }

  if (!token) return null;
  const away = game?.away ?? 'Away';
  const home = game?.home ?? 'Home';
  const open = game?.canStart === true;

  return (
    <div className="pubhome play">
      <main className="pubhome-main">
        {/* Leads back to the game (2026-12-29). */}
        <BackLink fallbackHref={`/games/${encodeURIComponent(eventId)}`} fallbackLabel="the game" />
        <header className="play-head">
          <h1 className="play-title">{game ? <>{away} at {home}</> : 'Score Squares'}</h1>
          {game && (
            <p className="glist-lede">
              {tipWords(game.scheduledAt, false, now)} · {leagueWord(game.league)}.{' '}
              {pts(game.squareCost)} points a square, up to {game.maxSquaresPerUser}. The square that matches
              the final score wins {pts(game.finalPayout)}.
            </p>
          )}
        </header>
        <section className="pubhome-section" aria-label="Board">
          {!game && !error && <p className="pubhome-muted" aria-live="polite">Loading the game…</p>}
          {error && <p className="error" role="alert">{fanError(error)}</p>}
          {game && (
            <>
              <p className="sqgrid-note muted">
                {open ? 'No one has claimed a square on this game yet. Tap any square to start the board.' : game.reason}
              </p>
              <p className="sqaxis-key">
                Across the top: <b>{away}</b> (away). Down the side: <b>{home}</b> (home).{' '}
                The digits are drawn when the game starts.
              </p>
              <div className="sqaxis">
                <span className="sqaxis-top" aria-hidden="true">{away} <span className="sqaxis-arrow">→</span></span>
                <span className="sqaxis-side" aria-hidden="true">{home} <span className="sqaxis-arrow">→</span></span>
                <div className="sqgrid-scroll">
                  <div className={`sqgrid${open ? '' : ' sqgrid--readonly'}`} role="grid" aria-label={`${away} vs ${home} squares`}>
                    <div className="sqgrid-corner" aria-hidden="true" />
                    {Array.from({ length: 10 }, (_, col) => (
                      <div key={`ch${col}`} className="sqgrid-head sqgrid-head--col">?</div>
                    ))}
                    {Array.from({ length: 10 }, (_, row) => (
                      <Fragment key={`r${row}`}>
                        <div className="sqgrid-head sqgrid-head--row">?</div>
                        {Array.from({ length: 10 }, (_, col) => {
                          const k = `${row}:${col}`;
                          return (
                            <button key={k} type="button" role="gridcell"
                              className={`sqgrid-cell sqgrid-cell--open${busy === k ? ' sqgrid-cell--claiming' : ''}`}
                              disabled={!open || busy !== null}
                              aria-label={`Open square, row ${row} column ${col}${open ? ' — tap to claim' : ''}`}
                              onClick={() => void onTap(row, col)}>
                              <span className="sqgrid-cell__mark" />
                            </button>
                          );
                        })}
                      </Fragment>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
          <p><Link href="/play/squares" className="pubhome-section-link">All games <span aria-hidden="true">→</span></Link></p>
        </section>
      </main>
    </div>
  );
}
