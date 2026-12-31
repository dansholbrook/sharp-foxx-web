'use client';

// ============================================================================
// AN NHL PLAYER (/stats/nhl/players/<id>, 2026-12-30), behind NHL_STATS_ENABLED, drawn by
// the shared player route when the sport is `hockey`. The same page as the NFL's: the
// player in his team's colours with his season's big numbers (a skater's points, goals,
// assists, plus-minus; a goalie's wins, save %, goals-against average, shutouts), the
// injury status with its update time, season totals, the playoffs apart, and the game log.
// On a phone the log is a list: opponent and result on one line, the numbers under it.
// NHL finish (2026-12-30): Follow (Your Stats), Compare with… (NHL Compare) and Share (Share
// Studio) under the numbers, as on the NFL page. Open to search engines: SportsDataIO's
// approval covers player pages in every sport (the noindex layout is gone).
// ============================================================================

import { CallShotForPlayer } from '../shot/shots-on';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { etDateTime, getNhlPlayer, NhlCol, NhlPlayerView, StatsSportSummary } from '../api';
import { gamesWord, shortDate, teamTheme, themeVars } from './stats-data';
import { CompareWithLink, FollowPlayerButton, StatsTrail } from './stats-ui';
import { useAuth } from '../auth-context';
import { MakePictureButton } from '../s/share-studio-on';
import { fmtHockey, mmss } from './hockey';

type LogRow = NhlPlayerView['log'][number];
type LogCol = { key: string; short: string; label: string; fmt?: (v: number | string | null) => string };
const num = (v: number | string | null) => (v === null || v === undefined ? '–' : String(v));
const signed = (v: number | string | null) => (typeof v === 'number' && v > 0 ? `+${v}` : num(v));
const sv = (v: number | string | null) => (typeof v === 'number' ? v.toFixed(3).replace(/^0/, '') : '–');
const time = (v: number | string | null) => (typeof v === 'number' ? mmss(v) : '–');
const SKATER_LOG: LogCol[] = [
  { key: 'g', short: 'G', label: 'Goals' }, { key: 'a', short: 'A', label: 'Assists' }, { key: 'pts', short: 'PTS', label: 'Points' },
  { key: 'pm', short: '+/-', label: 'Plus-minus', fmt: signed }, { key: 'sog', short: 'SOG', label: 'Shots on goal' }, { key: 'pim', short: 'PIM', label: 'Penalty minutes' },
  { key: 'ppp', short: 'PPP', label: 'Power-play points' }, { key: 'toi', short: 'TOI', label: 'Time on ice', fmt: time },
];
const GOALIE_LOG: LogCol[] = [
  { key: 'dec', short: 'DEC', label: 'Decision: W, L or OTL' }, { key: 'sa', short: 'SA', label: 'Shots against' }, { key: 'sv', short: 'SV', label: 'Saves' },
  { key: 'ga', short: 'GA', label: 'Goals against' }, { key: 'svPct', short: 'SV%', label: 'Save %', fmt: sv }, { key: 'gtoi', short: 'TOI', label: 'Time in net', fmt: time },
];
// The phone line under each game.
const PHONE: Record<'skater' | 'goalie', { label: string; value: (l: LogRow['line']) => string | null }[]> = {
  skater: [
    { label: 'G', value: (l) => num(l.g) }, { label: 'A', value: (l) => num(l.a) }, { label: '+/-', value: (l) => signed(l.pm) },
    { label: 'SOG', value: (l) => num(l.sog) }, { label: 'TOI', value: (l) => time(l.toi) },
  ],
  goalie: [
    { label: '', value: (l) => (l.dec ? String(l.dec) : null) }, { label: 'SV', value: (l) => (l.sa === null ? null : `${num(l.sv)}/${num(l.sa)}`) },
    { label: 'SV%', value: (l) => (l.svPct === null ? null : sv(l.svPct)) }, { label: 'GA', value: (l) => num(l.ga) },
  ],
};
const dayShort = (d: string) => shortDate(d).replace(/, \d{4}$/, '');

function GroupTables({ groups }: { groups: { key: string; label: string; columns: NhlCol[]; values: Record<string, number | null>; games: number }[] }) {
  return (
    <>
      {groups.map((g) => (
        <section key={g.key} className="stats-card">
          <h3 className="stats-h3">{g.label} <span className="stats-dim stats-small">· {gamesWord(g.games)}</span></h3>
          <div className="stats-tablewrap">
            <table className="stats-table nfl-table">
              <thead><tr>{g.columns.map((c) => <th key={c.key} scope="col" title={c.plain ?? c.label}>{c.short}</th>)}</tr></thead>
              <tbody><tr>{g.columns.map((c) => <td key={c.key}>{fmtHockey(g.values[c.key], c)}</td>)}</tr></tbody>
            </table>
          </div>
          <p className="stats-rule">{g.columns.map((c) => `${c.short}: ${c.label.toLowerCase()}`).join('. ')}.</p>
        </section>
      ))}
    </>
  );
}

function Opp({ g }: { g: LogRow }) {
  return <span className="nfl-opp">{g.home ? 'vs' : 'at'} {g.opponent ? <Link href={`/teams/${g.opponent.id}`}>{g.opponent.name}</Link> : '?'}</span>;
}
function Res({ g }: { g: LogRow }) {
  const t = `${g.result} ${g.score}`;
  const cls = g.result === 'W' ? 'w' : 'l';
  return <span className={`nfl-res nfl-res--${cls}`}>{g.eventId ? <Link href={`/games/${g.eventId}`}>{t}</Link> : t}</span>;
}

function GameLog({ title, rows, kind }: { title: string; rows: LogRow[]; kind: 'skater' | 'goalie' }) {
  const cols = kind === 'goalie' ? GOALIE_LOG : SKATER_LOG;
  const bits = PHONE[kind];
  return (
    <section className="stats-card">
      <h2 className="stats-h2">{title}</h2>
      <div className="stats-tablewrap nfl-log-d">
        <table className="stats-table nfl-table">
          <thead>
            <tr><th scope="col" className="nfl-l">Date</th><th scope="col" className="nfl-l">Opponent</th><th scope="col" className="nfl-l">Result</th>
              {cols.map((c) => <th key={c.key} scope="col" title={c.label}>{c.short}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((g) => (
              <tr key={`${g.seasonType}-${g.day}`}>
                <td className="nfl-l">{dayShort(g.day)}</td>
                <th scope="row" className="nfl-l"><Opp g={g} /></th>
                <td className="nfl-l"><Res g={g} /></td>
                {g.played ? cols.map((c) => <td key={c.key}>{(c.fmt ?? num)(g.line[c.key])}</td>) : <td colSpan={cols.length} className="stats-dim nfl-l">Did not play</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ol className="nfl-log-m">
        {rows.map((g) => (
          <li key={`${g.seasonType}-${g.day}`} className="nfl-log-m__game">
            <div className="nfl-log-m__top"><Opp g={g} /><span className="nfl-log-m__right"><span className="nfl-log-m__when">{dayShort(g.day)}</span><Res g={g} /></span></div>
            <div className="nfl-log-m__stats">
              {g.played
                ? bits.map((b, i) => { const v = b.value(g.line); return v === null ? null : <span key={i} className="nfl-log-m__stat"><b>{v}</b>{b.label ? ` ${b.label}` : ''}</span>; })
                : <span className="stats-dim">Did not play</span>}
            </div>
          </li>
        ))}
      </ol>
      <p className="stats-rule">{cols.map((c) => `${c.short}: ${c.label.toLowerCase()}`).join('. ')}. OT: decided in overtime. SO: in a shootout. OTL: lost in overtime or a shootout.</p>
    </section>
  );
}

export function HockeyPlayer({ sport, id }: { sport: StatsSportSummary; id: string }) {
  const { token } = useAuth();
  const [v, setV] = useState<NhlPlayerView | null | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    getNhlPlayer(id).then((d) => { if (live) setV(d); }).catch((e) => { if (live) { setV(null); setErr(String(e?.message ?? e)); } });
    return () => { live = false; };
  }, [id]);
  if (v === undefined) return <main className="stats-page"><p className="pubhome-muted">Loading…</p></main>;
  if (v === null) return <main className="stats-page"><p className="error">{err}</p></main>;
  const theme = teamTheme(v.player.team?.colors);
  const post = v.log.filter((g) => g.seasonType === 'postseason');
  const reg = v.log.filter((g) => g.seasonType !== 'postseason');
  const nums = v.main?.numbers ?? [];
  const [lead, ...rest] = nums;
  const colOf = (k: string, digits: number) => ({ key: k, digits });
  return (
    <main className="stats-page">
      <StatsTrail crumbs={[{ href: '/stats', label: 'Stats' }, { href: `/stats/${sport.slug}`, label: sport.shortLabel }, { href: `/stats/${sport.slug}?tab=players`, label: 'Players' }, { label: v.player.name }]} />

      <section className="spot nfl-hero" style={themeVars(theme)} aria-labelledby="nhl-player-h">
        <p className="spot__kicker">{['NHL', v.player.position].filter(Boolean).join(' · ')}</p>
        <h1 id="nhl-player-h" className="spot__name">{v.player.name}</h1>
        <p className="spot__meta">
          {v.player.team ? <Link href={`/teams/${v.player.team.id}`}>{v.player.team.name}</Link> : 'No current team'}
          {' · '}{v.season} regular season · {gamesWord(v.games)}{v.kind === 'goalie' ? ' in net' : ''}
        </p>
        {lead && (
          <div className="spot__nums nfl-hero__nums">
            <div className="spot__num spot__num--lead"><span>{fmtHockey(lead.value, colOf(lead.key, lead.digits))}</span><small>{lead.short}</small></div>
            {rest.map((x) => <div key={x.key} className="spot__num"><span>{fmtHockey(x.value, colOf(x.key, x.digits))}</span><small>{x.short}</small></div>)}
          </div>
        )}
        {v.main && <p className="spot__rule">{v.main.label}, this season: {v.main.numbers.map((x) => `${x.short} ${x.label.toLowerCase()}`).join(', ')}.</p>}
      </section>
      <div className="stats-actions">
        <FollowPlayerButton token={token} playerId={v.player.id} />
        <CallShotForPlayer playerId={v.player.id} />
        <CompareWithLink kind="players" a={v.player.id} sport="nhl" />
        <MakePictureButton query={{ kind: 'player', player: v.player.id }} label="Share" className="stats-linkbtn" />
      </div>

      {v.injury && (
        <p className="nfl-injury">
          <span className={`nfl-status nfl-status--${v.injury.status.toLowerCase()}`}>{v.injury.status}</span>
          {v.injury.bodyPart ? ` · ${v.injury.bodyPart}` : ''}{v.injury.injuredSince ? ` · since ${shortDate(v.injury.injuredSince)}` : ''}
          <span className="stats-dim"> · injury report updated {etDateTime(v.injury.updatedAt, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true })}</span>
        </p>
      )}

      {v.postseason && (
        <>
          <h2 className="stats-h2">Playoffs <span className="stats-dim stats-small">· {gamesWord(v.postseason.games)}, not added to the regular season</span></h2>
          <GroupTables groups={v.postseason.groups} />
        </>
      )}
      <h2 className="stats-h2">{v.season} regular season</h2>
      {v.groups.length === 0 ? <p className="pubhome-muted">No game stats this season yet.</p> : <GroupTables groups={v.groups} />}

      {post.length > 0 && <GameLog title="Playoff games" rows={post} kind={v.kind} />}
      {reg.length > 0 && <GameLog title="Game log" rows={reg} kind={v.kind} />}
      {v.log.length > 0 && <p className="stats-rule">{v.note}</p>}
    </main>
  );
}
