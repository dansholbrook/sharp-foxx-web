'use client';

// ============================================================================
// AN NFL PLAYER (/stats/nfl/players/<id>, 2026-12-30), behind NFL_STATS_ENABLED. Basketball
// players keep /players/<id>; this route answers for the NFL only (any other sport is the
// not-found page).
//
// Top: the player in his team's colours, his main kind of stats' season numbers big (a
// quarterback's yards, touchdowns, interceptions, rating), Follow, Compare and Share. Then
// the injury status with its update time, season totals by kind, the playoffs (their own
// totals, never added in), and the game log. On a phone the log is a list: opponent and
// result on one line, the main stats under it, nothing to scroll sideways.
//
// Open to search engines (2026-12-30: SportsDataIO approved public player pages). No
// injury notes are shown: the provider's notes are free text, and none are stored.
// ============================================================================

import { CallShotForPlayer } from '../../../../shot/shots-on';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { notFound, useParams } from 'next/navigation';
import { useAuth } from '../../../../auth-context';
import { etDateTime, getNflPlayer, NflCol, NflPlayerView } from '../../../../api';
import { MakePictureButton } from '../../../../s/share-studio-on';
import { gamesWord, shortDate, sportOf, teamTheme, themeVars, useStatsHub } from '../../../stats-data';
import { CompareWithLink, FollowPlayerButton, StatsTrail } from '../../../stats-ui';
import { fmtVal } from '../../../football';
import { HockeyPlayer } from '../../../hockey-player';

type LogRow = NflPlayerView['log'][number];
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

// The phone log's line under each game: the main kind's numbers, labelled.
type Bit = { label: string; value: (l: LogRow['line']) => string | null };
const n = (v: number | null | undefined, d = 0) => (v === null || v === undefined ? null : d ? v.toFixed(d) : String(v));
const pair = (a: number | null | undefined, b: number | null | undefined) => (a === null || a === undefined || b === null || b === undefined ? null : `${a}/${b}`);
const PHONE: Record<string, Bit[]> = {
  passing: [
    { label: 'C/ATT', value: (l) => pair(l.cmp, l.att) }, { label: 'YDS', value: (l) => n(l.passYds) }, { label: 'TD', value: (l) => n(l.passTd) },
    { label: 'INT', value: (l) => n(l.int) }, { label: 'RUSH', value: (l) => (l.rushAtt ? n(l.rushYds) : null) },
  ],
  rushing: [
    { label: 'CAR', value: (l) => n(l.rushAtt) }, { label: 'YDS', value: (l) => n(l.rushYds) }, { label: 'TD', value: (l) => n(l.rushTd) },
    { label: 'REC', value: (l) => (l.rec ? n(l.rec) : null) }, { label: 'REC YDS', value: (l) => (l.rec ? n(l.recYds) : null) },
  ],
  receiving: [
    { label: 'REC', value: (l) => n(l.rec) }, { label: 'TGT', value: (l) => n(l.tgt) }, { label: 'YDS', value: (l) => n(l.recYds) }, { label: 'TD', value: (l) => n(l.recTd) },
  ],
  defense: [{ label: 'TKL', value: (l) => n(l.tkl) }, { label: 'SACK', value: (l) => n(l.sacks, 1) }, { label: 'INT', value: (l) => n(l.defInt) }],
  kicking: [{ label: 'FG', value: (l) => pair(l.fgm, l.fga) }, { label: 'XP', value: (l) => pair(l.xpm, l.xpa) }],
};

const dayShort = (d: string) => shortDate(d).replace(/, \d{4}$/, '');

function GroupTables({ groups }: { groups: { key: string; label: string; columns: NflCol[]; values: Record<string, number | null> }[] }) {
  return (
    <>
      {groups.map((g) => (
        <section key={g.key} className="stats-card">
          <h3 className="stats-h3">{g.label}</h3>
          <div className="stats-tablewrap">
            <table className="stats-table nfl-table">
              <thead><tr>{g.columns.map((c) => <th key={c.key} scope="col" title={c.plain ?? c.label}>{c.short}</th>)}</tr></thead>
              <tbody><tr>{g.columns.map((c) => <td key={c.key}>{fmtVal(g.values[c.key], c.digits)}</td>)}</tr></tbody>
            </table>
          </div>
          <p className="stats-rule">{g.columns.map((c) => `${c.short}: ${c.label.toLowerCase()}`).join('. ')}.</p>
        </section>
      ))}
    </>
  );
}

function Opp({ g }: { g: LogRow }) {
  return (
    <span className="nfl-opp">{g.home ? 'vs' : 'at'} {g.opponent ? <Link href={`/teams/${g.opponent.id}`}>{g.opponent.name}</Link> : '?'}</span>
  );
}
function Res({ g }: { g: LogRow }) {
  const t = `${g.result} ${g.score}`;
  return <span className={`nfl-res nfl-res--${g.result.toLowerCase()}`}>{g.eventId ? <Link href={`/games/${g.eventId}`}>{t}</Link> : t}</span>;
}

function GameLog({ title, rows, cols, main }: { title: string; rows: LogRow[]; cols: typeof LOG_COLS; main: string | null }) {
  const bits = PHONE[main ?? ''] ?? PHONE.passing;
  return (
    <section className="stats-card">
      <h2 className="stats-h2">{title}</h2>
      {/* Wide screens: the table. */}
      <div className="stats-tablewrap nfl-log-d">
        <table className="stats-table nfl-table">
          <thead>
            <tr><th scope="col" className="nfl-l">Wk</th><th scope="col" className="nfl-l">Date</th><th scope="col" className="nfl-l">Opponent</th><th scope="col" className="nfl-l">Result</th>
              {cols.map((c) => <th key={c.key} scope="col" title={c.label}>{c.short}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((g) => (
              <tr key={`${g.seasonType}-${g.week}-${g.day}`}>
                <td className="nfl-l">{g.seasonType === 'postseason' ? g.weekLabel : g.week}</td>
                <td className="nfl-l">{dayShort(g.day)}</td>
                <th scope="row" className="nfl-l"><Opp g={g} /></th>
                <td className="nfl-l"><Res g={g} /></td>
                {g.played ? cols.map((c) => <td key={c.key}>{fmtVal(g.line[c.key], c.digits)}</td>) : <td colSpan={cols.length} className="stats-dim nfl-l">Did not play</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Phones: opponent and result on one line, the main numbers under it. */}
      <ol className="nfl-log-m">
        {rows.map((g) => (
          <li key={`${g.seasonType}-${g.week}-${g.day}`} className="nfl-log-m__game">
            <div className="nfl-log-m__top"><Opp g={g} /><span className="nfl-log-m__right"><span className="nfl-log-m__when" title={dayShort(g.day)}>{g.seasonType === 'postseason' ? g.weekLabel : `Wk ${g.week}`}</span><Res g={g} /></span></div>
            <div className="nfl-log-m__stats">
              {g.played
                ? bits.map((b) => { const v = b.value(g.line); return v === null ? null : <span key={b.label} className="nfl-log-m__stat"><b>{v}</b> {b.label}</span>; })
                : <span className="stats-dim">Did not play</span>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function NflPlayerPage() {
  const hub = useStatsHub();
  const { token } = useAuth();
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
  // NHL (NHL_STATS_ENABLED, 2026-12-30): its own page, same layout (hockey-player.tsx).
  if (sport?.family === 'hockey') return <HockeyPlayer sport={sport} id={id} />;
  if (!sport || !football) notFound();
  if (v === undefined) return <main className="stats-page"><p className="pubhome-muted">Loading…</p></main>;
  if (v === null) return <main className="stats-page"><p className="error">{err}</p></main>;
  const groupKeys = [...v.groups.map((g) => g.key), ...(v.postseason?.groups.map((g) => g.key) ?? [])];
  const logCols = LOG_COLS.filter((c) => c.groups.some((g) => groupKeys.includes(g)));
  const theme = teamTheme(v.player.team?.colors);
  const post = v.log.filter((g) => g.seasonType === 'postseason');
  const reg = v.log.filter((g) => g.seasonType !== 'postseason');
  const [lead, ...rest] = v.main?.numbers ?? [];
  return (
    <main className="stats-page">
      <StatsTrail crumbs={[{ href: '/stats', label: 'Stats' }, { href: `/stats/${sport.slug}`, label: sport.shortLabel }, { href: `/stats/${sport.slug}?tab=players`, label: 'Players' }, { label: v.player.name }]} />

      <section className="spot nfl-hero" style={themeVars(theme)} aria-labelledby="nfl-player-h">
        <p className="spot__kicker">{['NFL', v.player.position].filter(Boolean).join(' · ')}</p>
        <h1 id="nfl-player-h" className="spot__name">{v.player.name}</h1>
        <p className="spot__meta">
          {v.player.team ? <Link href={`/teams/${v.player.team.id}`}>{v.player.team.name}</Link> : 'No current team'}
          {' · '}{v.season} regular season · {gamesWord(v.games)}
        </p>
        {lead && (
          <div className="spot__nums nfl-hero__nums">
            <div className="spot__num spot__num--lead"><span>{fmtVal(lead.value, lead.digits)}</span><small>{v.main!.group === 'passing' || v.main!.group === 'rushing' || v.main!.group === 'receiving' ? `${lead.short} ${v.main!.label.toUpperCase()}` : lead.short}</small></div>
            {rest.map((x) => <div key={x.key} className="spot__num"><span>{fmtVal(x.value, x.digits)}</span><small>{x.short}</small></div>)}
          </div>
        )}
        {v.main && <p className="spot__rule">{v.main.label}, season totals: {v.main.numbers.map((x) => `${x.short} ${x.label.toLowerCase()}`).join(', ')}.</p>}
      </section>
      <div className="stats-actions">
        <FollowPlayerButton token={token} playerId={v.player.id} />
        <CallShotForPlayer playerId={v.player.id} />
        <CompareWithLink kind="players" a={v.player.id} sport="nfl" />
        <MakePictureButton query={{ kind: 'player', player: v.player.id }} label="Share" className="stats-linkbtn" />
      </div>

      {v.injury && (
        <p className="nfl-injury">
          <span className={`nfl-status nfl-status--${v.injury.status.toLowerCase()}`}>{v.injury.status}</span>
          {v.injury.bodyPart ? ` · ${v.injury.bodyPart}` : ''}{v.injury.injuredSince ? ` · since ${shortDate(v.injury.injuredSince)}` : ''}{v.injury.rosterStatus ? ` · ${v.injury.rosterStatus}` : ''}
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

      {post.length > 0 && <GameLog title="Playoff games" rows={post} cols={logCols} main={v.main?.group ?? null} />}
      {reg.length > 0 && <GameLog title="Game log" rows={reg} cols={logCols} main={v.main?.group ?? null} />}
      {v.log.length > 0 && <p className="stats-rule">{v.note}</p>}
    </main>
  );
}
