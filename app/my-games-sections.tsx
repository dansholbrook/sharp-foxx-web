'use client';

// MY GAMES (2026-12-29): every game the fan is in, grouped Live now / Coming up /
// Finished, each as the one game card. Used whole on /games/mine and, trimmed, at the
// top of home for a signed-in fan. When the fan is in nothing, three suggested games.
import Link from 'next/link';
import { MyGames } from './api';
import { GameCardGrid } from './game-card';

export function MyGamesSections({ data, now, max, compact }: { data: MyGames; now: Date; max?: number; compact?: boolean }) {
  const cut = <T,>(a: T[]) => (max ? a.slice(0, max) : a);
  const groups = [
    { key: 'live', title: 'Live now', games: data.live, live: true },
    { key: 'up', title: 'Coming up', games: data.upcoming, live: false },
    // On home, the finished games are the last few only, and only when nothing is live or coming up.
    { key: 'done', title: 'Finished', games: compact && (data.live.length || data.upcoming.length) ? [] : data.finished, live: false },
  ].filter((g) => g.games.length > 0);

  if (groups.length === 0) {
    return (
      <div className="mygames-empty">
        <p className="pubhome-muted">You&rsquo;re not in any games yet. Here are three you can play now.</p>
        {data.suggested.length > 0
          ? <GameCardGrid games={data.suggested} now={now} />
          : <p className="pubhome-muted">No games are open right now. <Link href="/games" className="pubhome-inline-link">See today&rsquo;s scores</Link></p>}
      </div>
    );
  }
  return (
    <>
      {groups.map((g) => (
        <section key={g.key} className="mygames-group" aria-label={g.title}>
          <h2 className={`mygames-group-title${g.live ? ' mygames-group-title--live' : ''}`}>{g.title}</h2>
          {/* Finished: only what the fan played on each game, no "Closed" chips. */}
          <GameCardGrid games={cut(g.games)} now={now} playedOnly={g.key === 'done'} />
        </section>
      ))}
    </>
  );
}
