'use client';

// THE TOP OF A TEAM PAGE WHILE STATS IS ON (2026-12-30): record, points for and against,
// the last 5 results and the top scorers, in the team's own colors (teamTheme checks every
// pairing for reading and falls back to ours). NBA and men's Division I alike, from
// GET /stats/teams/:id. Off, or a team outside the Stats sports: nothing, and the page is
// as it was.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { etDateTime, getStatsTeam, StatsTeamSummary } from '../api';
import { gamesWord, one, shortDate, siteWord, teamTheme, themeVars, useStatsHub, wl } from './stats-data';

export function useStatsTeam(teamId: string | null | undefined): StatsTeamSummary | null {
  const hub = useStatsHub();
  const [v, setV] = useState<StatsTeamSummary | null>(null);
  useEffect(() => {
    let live = true;
    setV(null);
    if (!hub || !teamId) return;
    getStatsTeam(teamId).then((r) => { if (live) setV(r); }).catch(() => { /* not a Stats team: nothing */ });
    return () => { live = false; };
  }, [hub, teamId]);
  return v;
}

export function StatsTeamSummaryCard({ data }: { data: StatsTeamSummary }) {
  const f = data.facts;
  const theme = teamTheme(data.colors);
  return (
    <section className="tsum" style={themeVars(theme)} aria-label={`${data.team.name} this season`}>
      <div className="tsum__band">
        {/* The season record from the provider when it has one; otherwise the held finals,
            labeled as exactly that, so a 2-0 never stands in for an 8-6. */}
        <div className="tsum__big">
          <span className="tsum__num">{data.seasonRecord ? data.seasonRecord.display : wl(f?.record)}</span>
          <span className="tsum__lbl">{data.seasonRecord ? 'Record' : `Record in the ${gamesWord(f?.record.games ?? 0)} we hold`}</span>
        </div>
        <div className="tsum__big">
          <span className="tsum__num">{one(f?.scoring.pointsFor)}</span>
          <span className="tsum__lbl">Points for</span>
        </div>
        <div className="tsum__big">
          <span className="tsum__num">{one(f?.scoring.pointsAgainst)}</span>
          <span className="tsum__lbl">Points against</span>
        </div>
      </div>
      <div className="tsum__body">
        {data.last5.length > 0 && (
          <div className="tsum__block">
            <h2 className="tsum__h">Last {data.last5.length}</h2>
            <ol className="tsum__last">
              {data.last5.map((g) => (
                <li key={g.eventId}>
                  <Link href={`/games/${g.eventId}`} className={`tsum__res tsum__res--${g.result}`} title={`${shortDate(g.date)}: ${g.result} ${g.score} ${siteWord(g.site)} ${g.opponent}`}>
                    <span className="tsum__wl">{g.result}</span>
                    <span className="tsum__score">{g.score}</span>
                    <span className="tsum__opp">{siteWord(g.site)} {g.opponent}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        )}
        {data.topPlayers.length > 0 && (
          <div className="tsum__block">
            <h2 className="tsum__h">Top players</h2>
            <ol className="tsum__top">
              {data.topPlayers.map((p) => (
                <li key={p.id}>
                  <Link href={`/players/${p.id}`} className="tsum__pname">{p.name}</Link>
                  <span className="tsum__pline"><b>{one(p.points)}</b> pts · {one(p.rebounds)} reb · {one(p.assists)} ast <span className="tsum__dim">· {gamesWord(p.games)}</span></span>
                </li>
              ))}
            </ol>
          </div>
        )}
        <p className="tsum__rule">
          {data.seasonRecord && `Season record ${data.seasonRecord.display} from our data provider, as of ${etDateTime(data.seasonRecord.asOf, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. `}
          {f ? `Points, last ${data.last5.length} and top players come from the ${gamesWord(f.record.games)} we hold this season (${wl(f.record)} in those).` : 'No finals this season yet.'} {data.topPlayers.length > 0 && data.topRule}
          {' '}<Link href={`/stats/${data.sport.slug}`}>More {data.sport.label} stats</Link>
        </p>
      </div>
    </section>
  );
}
