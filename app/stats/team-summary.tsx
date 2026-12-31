'use client';

// THE TOP OF A TEAM PAGE WHILE STATS IS ON (2026-12-30): record, points for and against,
// the last 5 results and the top scorers, in the team's own colors (teamTheme checks every
// pairing for reading and falls back to ours). NBA and men's Division I alike, from
// GET /stats/teams/:id. Off, or a team outside the Stats sports: nothing, and the page is
// as it was.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getStatsTeam, StatsTeamSummary } from '../api';
import { AdvancedGrid } from './advanced-ui';
import { gamesWord, one, shortDate, siteWord, teamTheme, themeVars, useStatsHub } from './stats-data';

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

export function StatsTeamSummaryCard({ data, showAdvanced = true }: { data: StatsTeamSummary; showAdvanced?: boolean }) {
  const f = data.facts;
  const defs = useStatsHub()?.advanced ?? null;
  const theme = teamTheme(data.colors);
  return (
    <section className="tsum" style={themeVars(theme)} aria-label={`${data.team.name} this season`}>
      <div className="tsum__band">
        {/* The season record from the provider; none shown when it has none (a count of only
            the finals we hold is never shown as the record). */}
        <div className="tsum__big">
          <span className="tsum__num">{data.seasonRecord ? data.seasonRecord.display : '–'}</span>
          <span className="tsum__lbl">Record</span>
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
        {showAdvanced && defs && f?.advanced && (
          <div className="tsum__block tsum__block--wide">
            <h3 className="tsum__h">Advanced</h3>
            <AdvancedGrid defs={defs} keys={['pace', 'offensiveRating', 'defensiveRating', 'netRating', 'effectiveFgPct', 'trueShootingPct', 'reboundPct', 'turnoverPct']}
              value={(k) => (f.advanced as unknown as Record<string, number | null>)[k]}
              note={`Over the ${gamesWord(f.advanced.games)} with both teams' box scores${f.advanced.paceGames < f.advanced.games ? `; pace over the ${f.advanced.paceGames} whose length (overtime) we know` : ''}. Pace is per ${f.advanced.paceBasisMinutes} minutes.`} />
          </div>
        )}
        <p className="tsum__rule">
          {data.seasonRecord ? 'Record from SportsDataIO; the rest from the box scores we have.' : 'From the box scores we have.'}
          {' '}<Link href={`/stats/${data.sport.slug}`}>More {data.sport.label} stats</Link>
        </p>
      </div>
    </section>
  );
}
