'use client';

// The Stats section's lists (2026-12-30), shared by /stats and the sport pages. Every
// number links to where it came from and says how many games it is over.

import { CallShotForGame } from '../shot/shots-on';
import Link from 'next/link';
import { etDateTime, StatsHotColdRow, StatsLastNight, StatsLeaderBoard, StatsMatchups, StatsSpotlight } from '../api';
import { gamesWord, one, pct, shortDate, siteWord, teamTheme, themeVars, wl } from './stats-data';

export function LeaderBoardCard({ board }: { board: StatsLeaderBoard }) {
  const fmt = (v: number) => (board.unit === '%' ? pct(v) : one(v));
  return (
    <div className="stats-board">
      <h3 className="stats-h3">{board.label}</h3>
      {board.plain && <p className="stats-board__plain">{board.plain}</p>}
      {board.rows.length === 0 ? <p className="pubhome-muted">No one qualifies yet.</p> : (
        <ol className="stats-board__list">
          {board.rows.map((r, i) => (
            <li key={r.player.id}>
              <span className="stats-board__place">{i + 1}</span>
              <span className="stats-board__who">
                <Link href={`/players/${r.player.id}`}>{r.player.name}</Link>
                <span className="stats-dim">{r.player.team ? <><Link href={`/teams/${r.player.team.id}`}>{r.player.team.name}</Link> · </> : null}{gamesWord(r.games)}</span>
              </span>
              <span className="stats-board__value">{fmt(r.value)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function HotColdList({ hot, cold }: { hot: StatsHotColdRow[]; cold: StatsHotColdRow[] }) {
  const col = (title: string, rows: StatsHotColdRow[], cls: string) => (
    <div className={`stats-hc ${cls}`}>
      <h3 className="stats-h3">{title}</h3>
      {rows.length === 0 ? <p className="pubhome-muted">No one right now.</p> : (
        <table className="stats-table stats-table--tight">
          <thead><tr><th scope="col">Player</th><th scope="col">Last 5</th><th scope="col">Season</th><th scope="col">Change</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.player.id}>
                <th scope="row"><Link href={`/players/${r.player.id}`}>{r.player.name}</Link>{r.player.team && <span className="stats-dim"> · {r.player.team.name}</span>}</th>
                <td>{one(r.last5.points)} pts</td>
                <td>{one(r.season.points)} pts <span className="stats-dim">({gamesWord(r.seasonGames)})</span></td>
                <td className={r.change >= 0 ? 'stats-up' : 'stats-down'}>{r.change >= 0 ? '▲' : '▼'} {Math.abs(r.change).toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
  return (
    <div className="stats-hc-wrap">
      {col('Hot', hot, 'stats-hc--hot')}
      {col('Cold', cold, 'stats-hc--cold')}
    </div>
  );
}

export function MatchupList({ data }: { data: StatsMatchups }) {
  return (
    <>
      <ul className="stats-games">
        {data.games.map((g) => (
          <li key={g.eventId} className="stats-game">
            <Link href={`/games/${g.eventId}`} className="stats-game__teams">
              <span>{g.away.name} <span className="stats-dim">{wl(g.away.record)}</span></span>
              <span className="stats-dim">at</span>
              <span>{g.home.name} <span className="stats-dim">{wl(g.home.record)}</span></span>
            </Link>
            <span className="stats-game__when">{g.status === 'live' ? 'Live' : g.startTimeTba ? 'Time TBA' : etDateTime(g.scheduledAt, { hour: 'numeric', minute: '2-digit', zone: true })}</span>
            <CallShotForGame eventId={g.eventId} />
            {g.home.id && g.away.id && <Link className="stats-compare-btn" href={`/stats/compare/teams?a=${g.away.id}&b=${g.home.id}`}>Compare</Link>}
          </li>
        ))}
      </ul>
      <p className="stats-rule">{data.rule}</p>
    </>
  );
}

export function LastNightList({ data }: { data: StatsLastNight }) {
  return (
    <>
      <ul className="stats-games">
        {data.games.map((g) => (
          <li key={g.eventId} className="stats-game">
            <Link href={`/games/${g.eventId}`} className="stats-game__teams">
              <span>{g.away.name} {g.away.score}</span><span className="stats-dim">at</span><span>{g.home.name} {g.home.score}</span>
            </Link>
            {g.topScorer && <span className="stats-game__top"><Link href={`/players/${g.topScorer.id}`}>{g.topScorer.name}</Link> {g.topScorer.points} pts, {g.topScorer.rebounds} reb, {g.topScorer.assists} ast</span>}
            <Link className="stats-game__box" href={`/games/${g.eventId}#box-score`}>Box score</Link>
          </li>
        ))}
      </ul>
      <p className="stats-rule">{data.rule}</p>
    </>
  );
}

// THE NIGHT'S BIGGEST PERFORMANCE (2026-12-30): the top of /stats. The player's team colors
// as the band (teamTheme: checked for reading, ours when the team has none), the numbers big.
// "Last night" only when it was; otherwise the day.
export function Spotlight({ s }: { s: StatsSpotlight }) {
  const theme = teamTheme(s.team.colors);
  const when = s.lastNight ? "Last night's biggest performance" : `Biggest performance · ${shortDate(s.day)}`;
  const extra = [
    s.line.steals >= 3 ? { n: s.line.steals, l: 'STL' } : null,
    s.line.blocks >= 3 ? { n: s.line.blocks, l: 'BLK' } : null,
    s.line.threes >= 3 ? { n: s.line.threes, l: '3PM' } : null,
  ].filter(Boolean) as { n: number; l: string }[];
  return (
    <section className="spot" style={themeVars(theme)} aria-labelledby="spot-h">
      <p className="spot__kicker">{when}</p>
      <h2 id="spot-h" className="spot__name"><Link href={`/players/${s.player.id}`}>{s.player.name}</Link></h2>
      <p className="spot__meta">
        <Link href={`/teams/${s.team.id}`}>{s.team.name}</Link> {siteWord(s.site)} {s.opponent} · {s.result}
      </p>
      <div className="spot__nums">
        <div className="spot__num spot__num--lead"><span>{s.line.points}</span><small>PTS</small></div>
        <div className="spot__num"><span>{s.line.rebounds}</span><small>REB</small></div>
        <div className="spot__num"><span>{s.line.assists}</span><small>AST</small></div>
        {extra.slice(0, 1).map((x) => <div key={x.l} className="spot__num"><span>{x.n}</span><small>{x.l}</small></div>)}
      </div>
      <p className="spot__foot">
        {s.line.fgm}-{s.line.fga} from the field{s.line.minutes !== null ? ` in ${s.line.minutes} minutes` : ''}
        <Link href={`/games/${s.eventId}#box-score`} className="spot__box">Box score ›</Link>
      </p>
      <p className="spot__rule">{s.rule}</p>
    </section>
  );
}

// The leaders at a glance: one card per board, its leader's number big, a stripe in the
// leader's team colors. Scrolls sideways on a phone.
export function LeaderCards({ boards, sport, season, rule }: { boards: StatsLeaderBoard[]; sport: string; season: string | null; rule?: string }) {
  return (
    <section className="lcards-wrap" aria-labelledby="lcards-h">
      <h2 id="lcards-h" className="stats-h2">Leaders <Link href={`/stats/${sport}?tab=leaders`} className="stats-more">All leaders ›</Link></h2>
      <ul className="lcards">
        {boards.filter((b) => b.rows.length > 0).map((b) => {
          const top = b.rows[0];
          const t = teamTheme(top.player.team?.colors);
          return (
            <li key={b.key} className="lcard" style={themeVars(t)}>
              <span className="lcard__stat">{b.label}{b.unit === 'per game' ? ' per game' : ''}</span>
              <span className="lcard__num">{b.unit === '%' ? pct(top.value) : one(top.value)}</span>
              <Link href={`/players/${top.player.id}`} className="lcard__name">{top.player.name}</Link>
              <span className="lcard__team">{top.player.team?.name ?? ''} · {gamesWord(top.games)}</span>
              {b.rows[1] && <span className="lcard__next">2. {b.rows[1].player.name} {b.unit === '%' ? pct(b.rows[1].value) : one(b.rows[1].value)}</span>}
            </li>
          );
        })}
      </ul>
      <p className="stats-rule">{season} season. To qualify: {rule}.</p>
    </section>
  );
}
