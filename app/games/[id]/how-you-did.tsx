'use client';

// HOW YOU DID (2026-12-29). After a final, the game page leads with the fan's result on
// this game, in one block: the bingo card, the Who Wins? pick, the squares, and the
// points won on the game in total. Then NEXT UP: the next game of the school they backed
// (their pick's side, else the home team) with a Play button, or else a good game today.
// Win notices open here (/games/:id#how-you-did). One read: GET /events/:id/summary,
// which carries only the caller's own plays. Not shown when the fan played nothing.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { GameSummary, getGameSummary } from '../../api';
import { GameCard, awayName, homeName } from '../../game-card';
import { bingoCardPath } from '../../play/play-links';

const num = (n: number) => n.toLocaleString('en-US');

export function HowYouDid({ token, eventId, final }: { token: string | null; eventId: string; final: boolean }) {
  const [s, setS] = useState<GameSummary | null>(null);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!token || !final) return;
    let live = true;
    getGameSummary(token, eventId).then((r) => { if (live) setS(r); }).catch(() => {});
    return () => { live = false; };
  }, [token, eventId, final]);
  // A win notice links to #how-you-did; the block arrives after the page, so scroll to it then.
  useEffect(() => {
    if (s?.played && typeof window !== 'undefined' && window.location.hash === '#how-you-did') {
      ref.current?.scrollIntoView({ block: 'start' });
    }
  }, [s]);

  if (!s || !s.played) return null;
  const c = s.game.chips!;
  const g = s.game;
  const score = g.homeScore != null && g.awayScore != null ? `${awayName(g)} ${g.awayScore}, ${homeName(g)} ${g.homeScore}` : null;
  // Each play once, here, with its one way in: the card, the pick (My picks), the board.
  const rows: Array<{ k: string; game: string; text: string; good: boolean; href: string | null; link: string }> = [];
  if (c.bingo && c.bingo.state !== 'play' && c.bingo.state !== 'closed') {
    // Four Corners at halftime pays on its own, so it gets its own line; the total is unchanged.
    const corners = c.bingo.fourCorners ?? 0;
    const full = c.bingo.points - corners;
    const bingoWon = c.bingo.state === 'won' && (full > 0 || corners === 0);
    rows.push({ k: 'b', game: 'Bingo', good: bingoWon, text:
      bingoWon ? (full > 0 ? `Bingo! +${num(full)} points` : 'Bingo!')
        : c.bingo.state === 'in' ? 'Your card is still being checked.' : 'No bingo this time.',
      href: bingoCardPath(eventId), link: 'See my card' });
    if (corners > 0) {
      rows.push({ k: 'fc', game: 'Four Corners', good: true, text: `All four corners by halftime. +${num(corners)} points`, href: null, link: '' });
    }
  }
  if (c.whoWins && c.whoWins.pick) {
    rows.push({ k: 'w', game: 'Who Wins?', good: c.whoWins.state === 'won', text:
      c.whoWins.state === 'won' ? `You picked ${c.whoWins.pick}. Right! +${num(c.whoWins.points)} points`
        : c.whoWins.state === 'lost' ? `You picked ${c.whoWins.pick}. Missed.` : `You picked ${c.whoWins.pick}. Waiting on the result.`,
      href: '/picks', link: 'See my picks' });
  }
  if (c.squares && c.squares.count > 0) {
    const n = `${c.squares.count} ${c.squares.count === 1 ? 'square' : 'squares'}`;
    rows.push({ k: 's', game: 'Squares', good: c.squares.points > 0, text:
      c.squares.points > 0 ? `${n}. Your square hit! +${num(c.squares.points)} points` : `${n}. No winning square.`,
      href: c.squares.contestId ? `/contests/${encodeURIComponent(c.squares.contestId)}` : null, link: 'See my squares' });
  }

  return (
    <section ref={ref} id="how-you-did" className="hyd" aria-labelledby="hyd-title">
      <h2 id="hyd-title" className="hyd-title">How you did</h2>
      {score && <p className="hyd-score">Final: {score}</p>}
      <ul className="hyd-rows">
        {rows.map((r) => (
          <li key={r.k} className={`hyd-row${r.good ? ' hyd-row--won' : ''}`}>
            <span className="hyd-game">{r.game}</span>
            <span className="hyd-text">
              {r.text}
              {r.href && <Link href={r.href} className="hyd-link">{r.link} <span aria-hidden="true">→</span></Link>}
            </span>
          </li>
        ))}
      </ul>
      <p className="hyd-total">
        {s.pointsWon > 0 ? <>You won <b>{num(s.pointsWon)} points</b> on this game.</> : 'No points won on this game.'}
      </p>
      {s.nextUp && (
        <div className="hyd-next">
          <h3 className="hyd-next-title">{s.nextReason === 'team' && s.nextTeam ? `Next up: ${s.nextTeam}` : 'A good game today'}</h3>
          <GameCard game={s.nextUp} />
          <Link href={`/games/${encodeURIComponent(s.nextUp.id)}`} className="pubhome-btn-primary hyd-play">Play</Link>
        </div>
      )}
    </section>
  );
}
