'use client';

// /play/squares -- THE SCORE SQUARES LIST (2026-12-29). Every Score Squares button
// (Play, home) comes here. Shown as a list even when there is only one board.
//
// TWO MODES, decided by the API (GET /contests/squares/games says `enabled`):
//
//   SQUARES_ANY_GAME_ENABLED off -- the open boards (GET /contests/squares/open),
//     soonest first: the two teams by short name, day and tip time, squares left on
//     the board a claim lands on, and how many are the fan's. The daily board is
//     marked "Featured".
//   on -- every upcoming game today and tomorrow, games with claimed squares first,
//     then by start time, with a search by school. A game with a board opens it; a
//     game without one opens /play/squares/game/<id>, an empty grid where the first
//     claim makes the board. Looking creates nothing.
//
// Signed out, it sends the visitor to log in and back here, like Who Wins?.

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getOpenSquaresBoards, getSquaresGames, OpenSquaresBoard, SquaresGamesList } from '../../api';
import { useAuth } from '../../auth-context';
import { fanError } from '../../fan-error';
import { loginHrefHere } from '../../safe-next';
import { leagueWord, pts, tipWords } from '../game-list';

type Mode =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'boards'; boards: OpenSquaresBoard[] }
  | { kind: 'games'; list: SquaresGamesList };

interface Row {
  key: string; href: string; away: string; home: string; scheduledAt: string; league: string;
  featured: boolean; hasBoard: boolean; squaresLeft: number; boardNumber: number; mine: number;
}

function RowView({ r, now }: { r: Row; now: Date }) {
  return (
    <li>
      <Link href={r.href} className="glist-row">
        <span className="glist-main">
          <span className="glist-teams">
            {r.away} <span className="glist-at">at</span> {r.home}
            {r.featured && <span className="glist-tag">Featured</span>}
          </span>
          <span className="glist-when">{tipWords(r.scheduledAt, false, now)} · {leagueWord(r.league)}</span>
        </span>
        <span className="glist-facts">
          <span className="glist-fact">
            <b>{r.squaresLeft}</b> {r.squaresLeft === 1 ? 'square' : 'squares'} left
            {r.boardNumber > 1 && <> on board {r.boardNumber}</>}
          </span>
          <span className={`glist-fact${r.mine > 0 ? ' glist-fact--mine' : ''}`}>
            {r.mine > 0 ? <><b>{r.mine}</b> {r.mine === 1 ? 'is' : 'are'} mine</> : r.hasBoard ? 'None mine yet' : 'No squares claimed yet'}
          </span>
        </span>
        <span className="glist-go" aria-hidden="true">→</span>
      </Link>
    </li>
  );
}

export default function SquaresListPage() {
  const router = useRouter();
  const { token } = useAuth();
  const [mode, setMode] = useState<Mode>({ kind: 'loading' });
  const [q, setQ] = useState('');
  const [now] = useState(() => new Date());
  const anyGame = useRef(false);

  // First read: which mode, and the rows.
  useEffect(() => {
    if (!token) { router.replace(loginHrefHere()); return; }
    let live = true;
    getSquaresGames(token)
      .then((list) => list, () => null)
      .then(async (list) => {
        if (!live) return;
        if (list?.enabled) { anyGame.current = true; setMode({ kind: 'games', list }); return; }
        const boards = await getOpenSquaresBoards(token);
        if (live) setMode({ kind: 'boards', boards });
      })
      .catch((err: unknown) => { if (live) setMode({ kind: 'error', message: err instanceof Error ? err.message : String(err) }); });
    return () => { live = false; };
  }, [token, router]);

  // Search by school, any-game mode only, a quarter second after typing stops.
  useEffect(() => {
    if (!token || !anyGame.current) return;
    let live = true;
    const t = setTimeout(() => {
      getSquaresGames(token, q)
        .then((list) => { if (live) setMode({ kind: 'games', list }); })
        .catch((err: unknown) => { if (live) setMode({ kind: 'error', message: err instanceof Error ? err.message : String(err) }); });
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [token, q]);

  if (!token) return null;

  const rows: Row[] = mode.kind === 'games'
    ? mode.list.games.map((g) => ({
      key: g.eventId,
      href: g.contestId ? `/contests/${encodeURIComponent(g.contestId)}` : `/play/squares/game/${encodeURIComponent(g.eventId)}`,
      away: g.away ?? 'Away', home: g.home ?? 'Home', scheduledAt: g.scheduledAt, league: g.league,
      featured: g.featured, hasBoard: g.contestId !== null, squaresLeft: g.squaresLeft, boardNumber: g.boardNumber, mine: g.mine,
    }))
    : mode.kind === 'boards'
      ? mode.boards.map((b) => ({
        key: b.contestId, href: `/contests/${encodeURIComponent(b.contestId)}`,
        away: b.away ?? 'Away', home: b.home ?? 'Home', scheduledAt: b.scheduledAt, league: b.league,
        featured: b.featured === true, hasBoard: true, squaresLeft: b.squaresLeft, boardNumber: b.boardNumber, mine: b.mine,
      }))
      : [];
  const prices = mode.kind === 'games'
    ? { cost: mode.list.squareCost, max: mode.list.maxSquaresPerUser, payout: mode.list.finalPayout as number | null }
    : mode.kind === 'boards' && mode.boards[0]
      ? { cost: mode.boards[0].squareCost, max: mode.boards[0].maxSquaresPerUser ?? 10, payout: mode.boards[0].finalPayout }
      : null;

  return (
    <div className="pubhome play">
      <main className="pubhome-main">
        <header className="play-head">
          <h1 className="play-title">Score Squares</h1>
          {prices && (
            <p className="glist-lede">
              {pts(prices.cost)} points a square, up to {prices.max} on each board.
              {prices.payout != null && <> The square that matches the final score wins {pts(prices.payout)}.</>}
              {mode.kind === 'games' && <> Pick any game today or tomorrow.</>}
            </p>
          )}
        </header>
        <section className="pubhome-section" aria-label={mode.kind === 'games' ? 'Games' : 'Open boards'}>
          {mode.kind === 'games' && (
            <label className="glist-search">
              <span className="glist-search-label">Search by school</span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="UCLA, Duke, Gonzaga…"
                autoComplete="off" enterKeyHint="search" />
            </label>
          )}
          {mode.kind === 'loading' && <p className="pubhome-muted" aria-live="polite">Finding games…</p>}
          {mode.kind === 'error' && (
            <>
              <p className="error" role="alert">{fanError(mode.message)}</p>
              <Link href="/play" className="pubhome-section-link">Back to Play <span aria-hidden="true">→</span></Link>
            </>
          )}
          {(mode.kind === 'games' || mode.kind === 'boards') && rows.length === 0 && (
            <div className="play-closed">
              {mode.kind === 'games' && q.trim()
                ? <h2 className="play-closed-title">No game today or tomorrow matches “{q.trim()}”.</h2>
                : <h2 className="play-closed-title">{mode.kind === 'games' ? 'No games left today or tomorrow.' : 'No board is open right now.'}</h2>}
              {mode.kind === 'boards' && <p className="pubhome-muted play-closed-text">A new board opens every day at 12:15 PM ET.</p>}
              <Link href="/play" className="pubhome-section-link">See what you can play <span aria-hidden="true">→</span></Link>
            </div>
          )}
          {rows.length > 0 && <ul className="glist">{rows.map((r) => <RowView key={r.key} r={r} now={now} />)}</ul>}
        </section>
      </main>
    </div>
  );
}
