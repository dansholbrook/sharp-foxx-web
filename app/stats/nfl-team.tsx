'use client';

// ============================================================================
// AN NFL TEAM ON ITS TEAM PAGE (2026-12-30), behind NFL_STATS_ENABLED (GET /stats/nfl/teams/:id).
// Record and standing (the provider's), last 5, top players, per-game figures, results and
// the schedule ahead (regular season and playoffs listed apart), and the injury list with its
// update time. The NFL tables' team names link here.
// ============================================================================

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { etDateTime, getNflTeam, NflResult, NflTeamView } from '../api';
import { gamesWord, shortDate, useStatsHub } from './stats-data';
import { fmtVal, nflPlayerHref } from './football';

const rec = (r: { wins: number; losses: number; ties?: number } | null) => (r ? `${r.wins}–${r.losses}${r.ties ? `–${r.ties}` : ''}` : '–');
const CLINCH: Record<string, string> = { bye: 'Clinched a first-round bye', division: 'Clinched the division', 'wild card': 'Clinched a wild card', eliminated: 'Eliminated from the playoffs' };
const ordinal = (k: number) => `${k}${['th', 'st', 'nd', 'rd'][(k % 100 - 20) % 10] ?? ['th', 'st', 'nd', 'rd'][k % 100] ?? 'th'}`;

export function useNflTeam(id: string, isNfl: boolean): NflTeamView | null {
  const hub = useStatsHub();
  const on = !!hub?.sports.some((s) => s.slug === 'nfl');
  const [v, setV] = useState<NflTeamView | null>(null);
  useEffect(() => {
    setV(null);
    if (!isNfl || !on) return;
    let live = true;
    getNflTeam(id).then((d) => { if (live) setV(d); }).catch(() => { if (live) setV(null); });
    return () => { live = false; };
  }, [id, isNfl, on]);
  return v;
}

function ResultsTable({ rows }: { rows: NflResult[] }) {
  return (
    <div className="stats-tablewrap">
      <table className="stats-table nfl-table">
        <thead><tr><th scope="col" className="nfl-l">Wk</th><th scope="col" className="nfl-l">Date</th><th scope="col" className="nfl-l">Opponent</th><th scope="col" className="nfl-l">Result</th></tr></thead>
        <tbody>
          {rows.map((g) => (
            <tr key={`${g.seasonType}-${g.week}`}>
              <td className="nfl-l">{g.seasonType === 'postseason' ? g.weekLabel : g.week}</td>
              <td className="nfl-l">{shortDate(g.day).replace(/, \d{4}$/, '')}</td>
              <td className="nfl-l nfl-opp-cell"><span className="nfl-opp">{g.home ? 'vs' : 'at'} {g.opponent ? <Link href={`/teams/${g.opponent.id}`}>{g.opponent.name}</Link> : '?'}</span></td>
              <td className="nfl-l"><span className={`nfl-res nfl-res--${g.result.toLowerCase()}`}>{g.eventId ? <Link href={`/games/${g.eventId}`}>{g.result} {g.score}</Link> : `${g.result} ${g.score}`}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function NflTeamSection({ v }: { v: NflTeamView }) {
  const st = v.standing;
  return (
    <>
      <section className="card team-section nfl-team">
        <span className="game-kicker">{v.season} season</span>
        <h2 className="team-section__title">Record</h2>
        <div className="nfl-team__top">
          <div className="nfl-team__rec"><span>{rec(v.record)}</span><small>{st ? `${st.divisionRank ? `${ordinal(st.divisionRank)} in the ` : ''}${st.division}` : 'Regular season'}</small></div>
          {v.playoffRecord && <div className="nfl-team__rec"><span>{rec(v.playoffRecord)}</span><small>Playoffs</small></div>}
          {st && <div className="nfl-team__rec"><span>{st.pointsFor}–{st.pointsAgainst}</span><small>Points for and against</small></div>}
          {st?.streak && <div className="nfl-team__rec"><span>{st.streak.replace('Won ', 'W').replace('Lost ', 'L')}</span><small>Streak</small></div>}
        </div>
        {st?.clinched && <p className="tseason__lead"><span className={`stats-tag ${st.clinched === 'eliminated' ? 'stats-tag--cold' : 'stats-tag--hot'}`}>{CLINCH[st.clinched] ?? st.clinched}</span></p>}
        {v.last5.length > 0 && (
          <div className="nfl-team__last5" aria-label="Last 5 games">
            <span className="stats-dim stats-small">Last {v.last5.length}</span>
            {v.last5.map((g) => (
              <span key={`${g.seasonType}-${g.week}`} className={`nfl-chip nfl-chip--${g.result.toLowerCase()}`} title={`${g.weekLabel}: ${g.home ? 'vs' : 'at'} ${g.opponent?.name ?? '?'}, ${g.result} ${g.score}`}>
                {g.result} <small>{g.home ? 'vs' : '@'} {g.opponent?.name.split(' ').pop()}</small>
              </span>
            ))}
          </div>
        )}
        <p className="tseason__foot">{v.recordNote} <Link href="/stats/nfl?tab=standings">Standings ›</Link></p>
      </section>

      {v.leaders.length > 0 && (
        <section className="card team-section">
          <span className="game-kicker">Season totals</span>
          <h2 className="team-section__title">Top players</h2>
          <ul className="nfl-team__leaders">
            {v.leaders.map((l) => (
              <li key={l.key}>
                <span className="nfl-team__lv">{fmtVal(l.value, l.digits)}</span>
                <span className="nfl-team__ll">{l.label}</span>
                <Link href={nflPlayerHref(l.player.id)} className="nfl-team__lp">{l.player.name}</Link>
                <span className="stats-dim stats-small">{l.player.position ? `${l.player.position} · ` : ''}{gamesWord(l.games)}</span>
              </li>
            ))}
          </ul>
          {v.perGame && (
            <div className="stats-tablewrap">
              <table className="stats-table nfl-table">
                <thead><tr>{v.perGame.columns.map((c) => <th key={c.key} scope="col" title={c.plain ?? c.label}>{c.short}</th>)}</tr></thead>
                <tbody><tr>{v.perGame.columns.map((c) => <td key={c.key}>{c.key === 'to' && (v.perGame!.values[c.key] ?? 0) > 0 ? `+${v.perGame!.values[c.key]}` : fmtVal(v.perGame!.values[c.key], c.digits)}</td>)}</tr></tbody>
              </table>
            </div>
          )}
          <p className="stats-rule">Regular season, from the game box scores. {v.perGame?.columns.map((c) => `${c.short}: ${c.label.toLowerCase()}`).join('. ')}.</p>
        </section>
      )}

      <section className="card team-section">
        <span className="game-kicker">Schedule</span>
        <h2 className="team-section__title">Schedule and results</h2>
        {v.upcoming.length > 0 && (
          <ul className="nfl-team__next">
            {v.upcoming.map((g) => (
              <li key={g.eventId}>
                <Link href={`/games/${g.eventId}`}>{g.home ? 'vs' : 'at'} {g.opponent?.name ?? 'TBD'}</Link>
                <span className="stats-dim"> · {g.status === 'live' ? 'Live now' : etDateTime(g.scheduledAt, g.startTimeTba ? { weekday: 'short', month: 'short', day: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true })}</span>
              </li>
            ))}
          </ul>
        )}
        {v.results.postseason.length > 0 && (<><h3 className="stats-h3">Playoffs</h3><ResultsTable rows={[...v.results.postseason].reverse()} /></>)}
        {v.results.regular.length > 0 && (<><h3 className="stats-h3">Regular season</h3><ResultsTable rows={[...v.results.regular].reverse()} /></>)}
        {v.upcoming.length === 0 && v.results.regular.length === 0 && <p className="tseason__note">No games yet.</p>}
        <p className="stats-rule">{v.note}{v.upcoming.length === 0 ? ' No upcoming game on our schedule yet.' : ''}</p>
      </section>

      <section className="card team-section">
        <span className="game-kicker">Injury report</span>
        <h2 className="team-section__title">Injuries</h2>
        {!v.injuries.available ? <p className="tseason__note">{v.injuries.note}</p> : v.injuries.players.length === 0 ? <p className="tseason__note">No one listed. {v.injuries.note}</p> : (
          <>
            <ul className="nfl-team__inj">
              {v.injuries.players.map((p) => (
                <li key={p.player.id}>
                  <span className={`nfl-status nfl-status--${p.status.toLowerCase()}`}>{p.status}</span>
                  <Link href={nflPlayerHref(p.player.id)}>{p.player.name}</Link>
                  <span className="stats-dim">{[p.player.position, p.bodyPart].filter(Boolean).join(' · ')}</span>
                </li>
              ))}
            </ul>
            <p className="stats-rule">{v.injuries.note}</p>
          </>
        )}
      </section>
    </>
  );
}
