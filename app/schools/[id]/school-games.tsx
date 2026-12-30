'use client';

// A SCHOOL'S GAMES (2026-12-29): the school page's live and coming-up games, then its
// last few results, as the one game card with the fan's chips. One read: GET /events
// filtered to the school (either team), from a week ago on, include=chips.
import { useEffect, useState } from 'react';
import { CardGame, getGames } from '../../api';
import { GameCardGrid } from '../../game-card';

export function SchoolGames({ token, institutionId, name }: { token: string | null; institutionId: string; name: string }) {
  const [games, setGames] = useState<CardGame[] | null>(null);
  const [now] = useState(() => new Date());
  useEffect(() => {
    let live = true;
    getGames(token, {
      institutionId, status: 'scheduled,live,final', include: 'chips', limit: 40,
      dateFrom: new Date(Date.now() - 14 * 86400000).toISOString(),
    })
      .then((p) => { if (live) setGames(p.items); })
      .catch(() => { if (live) setGames([]); });
    return () => { live = false; };
  }, [token, institutionId]);

  if (!games) return <p className="pubhome-muted" aria-live="polite">Loading {name}&rsquo;s games…</p>;
  const ahead = games.filter((g) => g.status === 'live' || g.status === 'scheduled').slice(0, 6);
  const done = games.filter((g) => g.status === 'final').sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)).slice(0, 4);
  if (ahead.length === 0 && done.length === 0) return null;
  return (
    <section className="pubhome-section school-games" aria-label={`${name} games`}>
      {ahead.length > 0 && (
        <div className="mygames-group">
          <h2 className="mygames-group-title">Games</h2>
          <GameCardGrid games={ahead} now={now} />
        </div>
      )}
      {done.length > 0 && (
        <div className="mygames-group">
          <h2 className="mygames-group-title">Recent results</h2>
          <GameCardGrid games={done} now={now} />
        </div>
      )}
    </section>
  );
}
