'use client';

// ============================================================================
// AN NFL PLAYER (/stats/nfl/players/<id>, 2026-12-30), behind NFL_STATS_ENABLED. Basketball
// players keep /players/<id>; this route answers for the NFL only (any other sport is the
// not-found page). Season totals by kind (passing, rushing, ...), the injury status with its
// update time, and the game log, regular season.
// ============================================================================

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { notFound, useParams } from 'next/navigation';
import { etDateTime, getNflPlayer, NflPlayerView } from '../../../../api';
import { gamesWord, shortDate, sportOf, useStatsHub } from '../../../stats-data';
import { StatsTrail } from '../../../stats-ui';
import { fmtVal } from '../../../football';

const LOG_COLS: { key: string; short: string; label: string; groups: string[]; digits?: number }[] = [
  { key: 'cmp', short: 'CMP', label: 'Completions', groups: ['passing'] },
  { key: 'att', short: 'ATT', label: 'Pass attempts', groups: ['passing'] },
  { key: 'passYds', short: 'PASS', label: 'Passing yards', groups: ['passing'] },
  { key: 'passTd', short: 'TD', label: 'Touchdown passes', groups: ['passing'] },
  { key: 'int', short: 'INT', label: 'Interceptions thrown', groups: ['passing'] },
  { key: 'rushAtt', short: 'CAR', label: 'Carries', groups: ['rushing'] },
  { key: 'rushYds', short: 'RUSH', label: 'Rushing yards', groups: ['rushing'] },
  { key: 'rushTd', short: 'RTD', label: 'Rushing touchdowns', groups: ['rushing'] },
  { key: 'rec', short: 'REC', label: 'Catches', groups: ['receiving'] },
  { key: 'recYds', short: 'RECY', label: 'Receiving yards', groups: ['receiving'] },
  { key: 'recTd', short: 'RECTD', label: 'Receiving touchdowns', groups: ['receiving'] },
  { key: 'tkl', short: 'TKL', label: 'Tackles', groups: ['defense'] },
  { key: 'sacks', short: 'SACK', label: 'Sacks', groups: ['defense'], digits: 1 },
  { key: 'defInt', short: 'INT', label: 'Interceptions', groups: ['defense'] },
  { key: 'fgm', short: 'FGM', label: 'Field goals made', groups: ['kicking'] },
  { key: 'fga', short: 'FGA', label: 'Field goals tried', groups: ['kicking'] },
  { key: 'xpm', short: 'XPM', label: 'Extra points made', groups: ['kicking'] },
];

export default function NflPlayerPage() {
  const hub = useStatsHub();
  const { sport: slug, id } = useParams<{ sport: string; id: string }>();
  const [v, setV] = useState<NflPlayerView | null | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);
  const sport = sportOf(hub, slug);
  const football = sport?.family === 'football';
  useEffect(() => {
    if (!football) return;
    let live = true;
    getNflPlayer(id).then((d) => { if (live) setV(d); }).catch((e) => { if (live) { setV(null); setErr(String(e?.message ?? e)); } });
    return () => { live = false; };
  }, [id, football]);
  if (hub === null) notFound();
  if (hub === undefined) return <main className="stats-page"><p className="pubhome-muted">Loading…</p></main>;
  if (!sport || !football) notFound();
  if (v === undefined) return <main className="stats-page"><p className="pubhome-muted">Loading…</p></main>;
  if (v === null) return <main className="stats-page"><p className="error">{err}</p></main>;
  const groupKeys = v.groups.map((g) => g.key);
  const logCols = LOG_COLS.filter((c) => c.groups.some((g) => groupKeys.includes(g)));
  return (
    <main className="stats-page">
      <StatsTrail crumbs={[{ href: '/stats', label: 'Stats' }, { href: `/stats/${sport.slug}`, label: sport.shortLabel }, { href: `/stats/${sport.slug}?tab=players`, label: 'Players' }, { label: v.player.name }]} />
      <h1 className="stats-h1">{v.player.name}</h1>
      <p className="stats-dim">{[v.player.position, v.player.team ? null : 'No current team'].filter(Boolean).join(' · ')}{v.player.team && <> · <Link href={`/teams/${v.player.team.id}`}>{v.player.team.name}</Link></>} · {v.season} regular season · {gamesWord(v.games)}</p>

      {v.injury && (
        <p className="nfl-injury">
          <span className={`nfl-status nfl-status--${v.injury.status.toLowerCase()}`}>{v.injury.status}</span>
          {v.injury.bodyPart ? ` · ${v.injury.bodyPart}` : ''}{v.injury.injuredSince ? ` · since ${shortDate(v.injury.injuredSince)}` : ''}{v.injury.rosterStatus ? ` · ${v.injury.rosterStatus}` : ''}
          <span className="stats-dim"> · injury report updated {etDateTime(v.injury.updatedAt, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true })}</span>
        </p>
      )}

      {v.groups.length === 0 && <p className="pubhome-muted">No game stats this season yet.</p>}
      {v.groups.map((g) => (
        <section key={g.key} className="stats-card">
          <h2 className="stats-h2">{g.label}</h2>
          <div className="stats-tablewrap">
            <table className="stats-table">
              <thead><tr>{g.columns.map((c) => <th key={c.key} scope="col" title={c.plain ?? c.label}>{c.short}</th>)}</tr></thead>
              <tbody><tr>{g.columns.map((c) => <td key={c.key}>{fmtVal(g.values[c.key], c.digits)}</td>)}</tr></tbody>
            </table>
          </div>
          <p className="stats-rule">{g.columns.map((c) => `${c.short}: ${c.label.toLowerCase()}`).join('. ')}.</p>
        </section>
      ))}

      {v.log.length > 0 && (
        <section className="stats-card">
          <h2 className="stats-h2">Game log</h2>
          <div className="stats-tablewrap">
            <table className="stats-table stats-table--players">
              <thead>
                <tr><th scope="col">Wk</th><th scope="col">Date</th><th scope="col">Opponent</th><th scope="col">Result</th>
                  {logCols.map((c) => <th key={c.key} scope="col" title={c.label}>{c.short}</th>)}</tr>
              </thead>
              <tbody>
                {v.log.map((g) => (
                  <tr key={`${g.week}-${g.day}`}>
                    <td>{g.week}</td>
                    <td>{shortDate(g.day).replace(/, \d{4}$/, '')}</td>
                    <th scope="row">{g.home ? 'vs' : 'at'} {g.opponent ? <Link href={`/teams/${g.opponent.id}`}>{g.opponent.name}</Link> : '?'}</th>
                    <td>{g.eventId ? <Link href={`/games/${g.eventId}`}>{g.result} {g.score}</Link> : `${g.result} ${g.score}`}</td>
                    {g.played ? logCols.map((c) => <td key={c.key}>{fmtVal(g.line[c.key], c.digits)}</td>) : <td colSpan={logCols.length} className="stats-dim">Did not play</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="stats-rule">{v.note}</p>
        </section>
      )}
    </main>
  );
}
