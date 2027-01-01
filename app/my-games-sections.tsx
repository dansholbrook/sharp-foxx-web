'use client';

// MY GAMES (2026-12-29): every game the fan is in, grouped Live now / Coming up /
// Finished, each as the one game card. Used whole on /games/mine and, trimmed, at the
// top of home for a signed-in fan. Each group ends with the shots called on its games
// (Call Your Shot, 2026-12-31: `data.shots`, absent while the game is off). When the fan is in nothing, three suggested games.
import Link from 'next/link';
import { MyGames, MyShot } from './api';
import { GameCardGrid } from './game-card';
import { MineRow } from './shot/mine-row';
import { phaseOf } from './shot/shot-words';

// `inSurvivor`: the page already shows the fan's Survivor above, so an empty list is not "in nothing".
export function MyGamesSections({ data, now, max, compact, inSurvivor }: { data: MyGames; now: Date; max?: number; compact?: boolean; inSurvivor?: boolean }) {
  const cut = <T,>(a: T[]) => (max ? a.slice(0, max) : a);
  const all = data.shots ?? []; const at = (s: MyShot) => Date.parse(s.at);
  const liveShots = all.filter((s) => phaseOf(s) === 'on' || phaseOf(s) === 'off');
  const overShots = all.filter((s) => phaseOf(s) === 'checking');   // over, not settled: neither live nor finished
  const upShots = all.filter((s) => phaseOf(s) === 'before').sort((a, b) => at(a) - at(b));
  const doneShots = all.filter((s) => s.state !== 'open').sort((a, b) => at(b) - at(a));
  const busy = data.live.length + data.upcoming.length + liveShots.length + overShots.length + upShots.length > 0;
  const groups = [
    { key: 'live', title: 'Live now', games: data.live, shots: liveShots, live: true },
    { key: 'over', title: 'Just finished', games: [], shots: overShots, live: false },
    { key: 'up', title: 'Coming up', games: data.upcoming, shots: upShots, live: false },
    // On home, the finished games are the last few only, and only when nothing is live or coming up.
    { key: 'done', title: 'Finished', games: compact && busy ? [] : data.finished, shots: compact && busy ? [] : doneShots, live: false },
  ].filter((g) => g.games.length + g.shots.length > 0);

  if (groups.length === 0) {
    return (
      <div className="mygames-empty">
        <p className="pubhome-muted">{inSurvivor ? 'Nothing else yet. Here are three you can play now.' : <>You&rsquo;re not in any games yet. Here are three you can play now.</>}</p>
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
          {g.games.length > 0 && <GameCardGrid games={cut(g.games)} now={now} playedOnly={g.key === 'done'} />}
          {g.shots.length > 0 && (
            <div className="shot-mine mygames-shots">
              <h3>Your shots</h3>
              <ul>{cut(g.shots).map((s) => <MineRow key={s.id} s={s} />)}</ul>
            </div>
          )}
        </section>
      ))}
    </>
  );
}
