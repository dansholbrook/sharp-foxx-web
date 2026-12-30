'use client';

// "YOUR PLAYS" (2026-12-29) -- the game page while the game is on: right under the score,
// everything the fan has riding on it, one row each, each with its one way in.
//   Bingo         the card's state, Four Corners at halftime when the card has it (waiting,
//                 won, not won), and "See my card". A halftime card still open and not
//                 held: "Get my card" instead.
//   Who Wins?     the side picked and what it pays.
//   Score Squares how many squares and "See my squares" (the board, with its digits).
// Everything comes from GET /events/:id/play (the `play` prop) and, for a held card, the
// card itself (GET /arena/square-bingo/:eventId) for Four Corners. Nothing guessed: a card
// that cannot be read shows its plain line and the button.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { EventPlay, getMySquareBingoCard, squareBingoFourCorners, SquareBingoFourCorners } from '../../api';
import { bingoCardHref, bingoCardPath } from '../../play/play-links';

const pts = (n: number) => n.toLocaleString('en-US');

function cornersLine(fc: SquareBingoFourCorners | null): string | null {
  if (!fc || fc.rule !== 'halftime') return null;
  if (fc.status === 'won') return `Four Corners won${fc.points?.state === 'paid' && fc.points.amount ? ` +${pts(fc.points.amount)} points` : ''}`;
  if (fc.status === 'not-won') return 'Four Corners: not this time';
  if (fc.status === 'cannot-win') return null;
  const hit = fc.corners.filter((c) => c.result === 'hit' || c.counted).length;
  return `Four Corners: all four by halftime wins ${pts(fc.winPoints)}${hit > 0 ? ` · ${hit} of 4 so far` : ''}`;
}

export function YourPlays({ token, eventId, play, away, home }: {
  token: string | null; eventId: string; play: EventPlay; away: string; home: string;
}) {
  const mine = play.mine;
  const [fc, setFc] = useState<SquareBingoFourCorners | null>(null);

  useEffect(() => {
    if (!token || !mine?.bingoCard) return;
    let live = true;
    getMySquareBingoCard(token, eventId)
      .then((c) => { if (live) setFc(c ? squareBingoFourCorners(c.fourCorners) : null); })
      .catch(() => { /* the plain line and the button stay */ });
    return () => { live = false; };
  }, [token, eventId, mine?.bingoCard]);

  const corners = cornersLine(fc);
  const board = mine?.squaresContestId ?? play.squares?.contestId ?? null;

  return (
    <section className="yplays" aria-labelledby="yplays-title">
      <h2 id="yplays-title" className="yplays-title">Your plays</h2>
      <ul className="yplays-list">
        {mine?.bingoCard ? (
          <li className={`yplays-row${fc?.status === 'won' ? ' yplays-row--won' : ''}`}>
            <div className="yplays-text">
              <span className="yplays-game">Bingo</span>
              <span className="yplays-what">Card in · settles after the final</span>
              {corners && <span className={`yplays-extra${fc?.status === 'won' ? ' yplays-extra--won' : ''}`}>{corners}</span>}
            </div>
            <Link href={bingoCardPath(eventId)} className="pubhome-btn-primary yplays-btn">See my card</Link>
          </li>
        ) : play.bingo ? (
          <li className="yplays-row">
            <div className="yplays-text">
              <span className="yplays-game">Bingo</span>
              <span className="yplays-what">
                {play.bingo.window === 'halftime-open' ? 'A second-half card is open until the second half starts.' : 'Cards are still open.'}
              </span>
            </div>
            <Link href={bingoCardHref(eventId, !!token)} className="pubhome-btn-primary yplays-btn"
              aria-label={`Get my card for ${away} at ${home}`}>Get my card</Link>
          </li>
        ) : null}
        {mine?.pick && (
          <li className="yplays-row">
            <div className="yplays-text">
              <span className="yplays-game">Who Wins?</span>
              <span className="yplays-what">You picked {mine.pick.label}</span>
              <span className="yplays-extra">{pts(mine.pick.stake)} points in · {pts(mine.pick.stake * 2)} back if they win</span>
            </div>
          </li>
        )}
        {mine && mine.squares > 0 && (
          <li className="yplays-row">
            <div className="yplays-text">
              <span className="yplays-game">Score Squares</span>
              <span className="yplays-what">{mine.squares} square{mine.squares === 1 ? '' : 's'} · the digits are drawn</span>
            </div>
            {board && <Link href={`/contests/${encodeURIComponent(board)}`} className="pubhome-btn-ghost yplays-btn">See my squares</Link>}
          </li>
        )}
      </ul>
    </section>
  );
}
