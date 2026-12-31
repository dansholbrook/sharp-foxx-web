'use client';

// ============================================================================
// NHL COMPARE (2026-12-30), /stats/compare/players?sport=nhl&a=&b= and the same for teams,
// behind NHL_STATS_ENABLED. Two players side by side by group (skaters, goalies): the page
// opens on the first player's group when the second has it too; a skater and a goalie can be
// put together, each group marked where only one of them has it. Two teams: record, points
// and per-game figures. Season totals from the game box scores; regular season and playoffs
// never added together. The same page as NFL Compare (nfl-compare.tsx).
// ============================================================================

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../auth-context';
import { getNhlComparePlayers, getNhlCompareTeams, NhlComparePlayersView, NhlCompareTeamsView, NhlRecord, NhlSeasonType } from '../../api';
import { gamesWord, teamTheme, themeVars, useStatsHub } from '../stats-data';
import { PlayerPicker, sportOfTeam, StatsTrail, TeamPicker } from '../stats-ui';
import { fmtHockey, nhlPlayerHref, nhlRec } from '../hockey';
import { GamesRow, Row, ShareAndSave } from './compare-shared';

function useCompare<T>(read: (a: string, b: string, st: NhlSeasonType) => Promise<T>, a: string | null, b: string | null, st: NhlSeasonType) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    setData(null); setErr(null);
    if (!a || !b || a === b) return;
    let live = true;
    read(a, b, st).then((d) => { if (live) setData(d); }).catch((e) => { if (live) setErr(String(e?.message ?? e)); });
    return () => { live = false; };
  }, [a, b, st]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, err };
}

function SeasonSwitch({ st, set }: { st: NhlSeasonType; set: (s: NhlSeasonType) => void }) {
  const hub = useStatsHub();
  const nhl = hub?.sports.find((s) => s.slug === 'nhl');
  if (!nhl?.seasonTypes?.includes('postseason')) return null;
  return (
    <div className="stats-switch" role="tablist" aria-label="Regular season or playoffs">
      <button type="button" role="tab" aria-selected={st === 'regular'} className="stats-switch__tab" onClick={() => set('regular')}>Regular season</button>
      <button type="button" role="tab" aria-selected={st === 'postseason'} className="stats-switch__tab" onClick={() => set('postseason')}>Playoffs</button>
    </div>
  );
}

export function NhlComparePlayers() {
  const { token } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const a = params.get('a'), b = params.get('b');
  const [st, setSt] = useState<NhlSeasonType>('regular');
  const { data, err } = useCompare<NhlComparePlayersView>(getNhlComparePlayers, a, b, st);
  const [group, setGroup] = useState<string | null>(null);
  useEffect(() => { setGroup(null); }, [a, b]);
  // Picking a player of another league leaves NHL Compare for that league's.
  const go = (na: string | null, nb: string | null, league?: string) => {
    const q = new URLSearchParams();
    const sport = league === undefined || league === 'nhl' ? 'nhl' : league === 'nfl' ? 'nfl' : null;
    if (sport) q.set('sport', sport); if (na) q.set('a', na); if (nb) q.set('b', nb);
    router.replace(`/stats/compare/players?${q.toString()}`, { scroll: false });
  };
  const chosen = (side: 'a' | 'b') => (data ? { id: data[side].player.id, name: data[side].player.name } : null);
  const g = data?.groups.find((x) => x.key === (group ?? data.open)) ?? null;
  const lower = new Set(data?.lowerIsBetter ?? []);
  const who = (side: 'a' | 'b') => {
    const p = data![side].player;
    return <><Link href={nhlPlayerHref(p.id)}>{p.name}</Link><span className="cmp-who">{[p.position, p.team?.name].filter(Boolean).join(' · ')}</span></>;
  };
  return (
    <main className="stats-page">
      <StatsTrail crumbs={[{ href: '/stats', label: 'Stats' }, { href: '/stats/nhl', label: 'NHL' }, { label: 'Compare players' }]} />
      <h1 className="stats-h1">Compare NHL players</h1>
      <div className="cmp-pickers">
        <PlayerPicker label={data ? 'Change the first player' : 'First player'} chosen={chosen('a')} onPick={(p) => go(p.id, p.league === 'nhl' ? b : null, p.league)} />
        <PlayerPicker label={data ? 'Change the second player' : 'Second player'} chosen={chosen('b')} onPick={(p) => go(p.league === 'nhl' ? a : null, p.id, p.league)} />
      </div>
      {(!a || !b) && <p className="pubhome-muted">Pick two NHL players to see them side by side.</p>}
      {a && b && a === b && <p className="error">Pick two different players.</p>}
      {err && <p className="error">{err.startsWith('404') ? 'Pick two NHL players.' : err}</p>}
      {a && b && a !== b && !data && !err && <p className="pubhome-muted">Loading…</p>}
      {data && (
        <>
          <SeasonSwitch st={st} set={setSt} />
          {data.groups.length === 0 ? <p className="pubhome-muted">Neither has stats in these games yet.</p> : (
            <>
              {data.groups.length > 1 && (
                <div className="stats-switch" role="tablist" aria-label="Skaters or goalies">
                  {data.groups.map((x) => (
                    <button key={x.key} type="button" role="tab" aria-selected={x.key === g?.key} className="stats-switch__tab" onClick={() => setGroup(x.key)}>{x.label}</button>
                  ))}
                </div>
              )}
              {g && !g.both && <p className="cmp-warn" role="note">Only {(data.a.has.includes(g.key) ? data.a : data.b).player.name} has {g.key === 'goalies' ? 'goalie' : 'skater'} stats.</p>}
              {g && (
                <div className="stats-tablewrap">
                  <table className="cmp-table">
                    <caption className="sr-only">{data.a.player.name} and {data.b.player.name}, {g.label.toLowerCase()}, season totals</caption>
                    <thead>
                      <tr>
                        <th scope="col" className="cmp-side" style={themeVars(teamTheme(data.a.player.team?.colors))}>{who('a')}</th>
                        <th scope="col"><span className="sr-only">Stat</span>{g.label}, totals</th>
                        <th scope="col" className="cmp-side" style={themeVars(teamTheme(data.b.player.team?.colors))}>{who('b')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <GamesRow a={data.a.games} b={data.b.games} label={g.key === 'goalies' ? 'Games in net' : 'Games'} />
                      {g.columns.map((c) => {
                        const av = data.a.values[g.key]?.[c.key] ?? null; const bv = data.b.values[g.key]?.[c.key] ?? null;
                        return <Row key={c.key} label={c.label} a={fmtHockey(av, c)} b={fmtHockey(bv, c)} av={av} bv={bv} lower={lower.has(c.key)} note={lower.has(c.key) ? 'fewer is marked' : undefined} />;
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
          <p className="stats-rule">{data.note} {data.a.player.name}: {gamesWord(data.a.games)}; {data.b.player.name}: {gamesWord(data.b.games)}. The larger number in each row is marked, or the smaller where it says so.</p>
          <ShareAndSave token={token} kind="players" sport="nhl" a={data.a.player.id} b={data.b.player.id} title={`${data.a.player.name} vs ${data.b.player.name} on SharpFoxx`} />
        </>
      )}
    </main>
  );
}

export function NhlCompareTeams() {
  const { token } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const a = params.get('a'), b = params.get('b');
  const [st, setSt] = useState<NhlSeasonType>('regular');
  const { data, err } = useCompare<NhlCompareTeamsView>(getNhlCompareTeams, a, b, st);
  const go = (na: string | null, nb: string | null, sport: string | null) => {
    const q = new URLSearchParams(); if (sport === 'nhl' || sport === 'nfl') q.set('sport', sport); if (na) q.set('a', na); if (nb) q.set('b', nb);
    router.replace(`/stats/compare/teams?${q.toString()}`, { scroll: false });
  };
  const chosen = (side: 'a' | 'b') => (data ? { id: data[side].team.id, name: data[side].team.name } : null);
  const lower = new Set(data?.lowerIsBetter ?? []);
  const pts = (r: NhlRecord | null) => r?.points ?? null;
  return (
    <main className="stats-page">
      <StatsTrail crumbs={[{ href: '/stats', label: 'Stats' }, { href: '/stats/nhl', label: 'NHL' }, { label: 'Compare teams' }]} />
      <h1 className="stats-h1">Compare NHL teams</h1>
      <div className="cmp-pickers">
        <TeamPicker label={data ? 'Change the first team' : 'First team'} chosen={chosen('a')} onPick={(t) => { const s = sportOfTeam(t); go(t.id, s === 'nhl' ? b : null, s); }} />
        <TeamPicker label={data ? 'Change the second team' : 'Second team'} chosen={chosen('b')} onPick={(t) => { const s = sportOfTeam(t); go(s === 'nhl' ? a : null, t.id, s); }} />
      </div>
      {(!a || !b) && <p className="pubhome-muted">Pick two NHL teams to see them side by side.</p>}
      {a && b && a === b && <p className="error">Pick two different teams.</p>}
      {err && <p className="error">{err.startsWith('404') ? 'Pick two NHL teams.' : err}</p>}
      {a && b && a !== b && !data && !err && <p className="pubhome-muted">Loading…</p>}
      {data && (
        <>
          <SeasonSwitch st={st} set={setSt} />
          <div className="stats-tablewrap">
            <table className="cmp-table">
              <caption className="sr-only">{data.a.team.name} and {data.b.team.name}, record and per game</caption>
              <thead>
                <tr>
                  <th scope="col" className="cmp-side" style={themeVars(teamTheme(data.a.team.colors))}><Link href={`/teams/${data.a.team.id}`}>{data.a.team.name}</Link><span className="cmp-who">NHL</span></th>
                  <th scope="col"><span className="sr-only">Stat</span>{data.season} {st === 'postseason' ? 'playoffs' : 'season'}</th>
                  <th scope="col" className="cmp-side" style={themeVars(teamTheme(data.b.team.colors))}><Link href={`/teams/${data.b.team.id}`}>{data.b.team.name}</Link><span className="cmp-who">NHL</span></th>
                </tr>
              </thead>
              <tbody>
                <Row label={st === 'postseason' ? 'Record (W–L)' : 'Record (W–L–OTL)'} a={nhlRec(data.a.record)} b={nhlRec(data.b.record)} av={null} bv={null} />
                {st !== 'postseason' && <Row label="Points" a={pts(data.a.record)?.toString() ?? '–'} b={pts(data.b.record)?.toString() ?? '–'} av={pts(data.a.record)} bv={pts(data.b.record)} />}
                <GamesRow a={data.a.games} b={data.b.games} />
                {data.columns.map((c) => {
                  const av = data.a.values[c.key] ?? null; const bv = data.b.values[c.key] ?? null;
                  return <Row key={c.key} label={c.label} a={fmtHockey(av, c)} b={fmtHockey(bv, c)} av={av} bv={bv} lower={lower.has(c.key)} note={lower.has(c.key) ? 'fewer is marked' : undefined} />;
                })}
              </tbody>
            </table>
          </div>
          <p className="stats-rule">{data.note} The larger number in each row is marked, or the smaller where it says so. Points: 2 a win, 1 an overtime or shootout loss.</p>
          <ShareAndSave token={token} kind="teams" sport="nhl" a={data.a.team.id} b={data.b.team.id} title={`${data.a.team.name} vs ${data.b.team.name} on SharpFoxx`} />
        </>
      )}
    </main>
  );
}
