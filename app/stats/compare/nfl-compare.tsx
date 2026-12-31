'use client';

// ============================================================================
// NFL COMPARE (2026-12-30), /stats/compare/players?sport=nfl&a=&b= and the same for teams,
// behind NFL_STATS_ENABLED. Two players side by side by kind of stats (passing, rushing,
// receiving, defense, kicking): the page opens on the first player's main kind when the
// second has it too. Two teams: record and per-game figures. Season totals from the game
// box scores; regular season and playoffs never added together.
// ============================================================================

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../auth-context';
import { getNflComparePlayers, getNflCompareTeams, NflComparePlayersView, NflCompareTeamsView, NflSeasonType } from '../../api';
import { gamesWord, teamTheme, themeVars, useStatsHub } from '../stats-data';
import { PlayerPicker, sportOfTeam, StatsTrail, TeamPicker } from '../stats-ui';
import { fmtVal, nflPlayerHref } from '../football';
import { GamesRow, Row, ShareAndSave } from './compare-shared';

function useCompare<T>(read: (a: string, b: string, st: NflSeasonType) => Promise<T>, a: string | null, b: string | null, st: NflSeasonType) {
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

function SeasonSwitch({ st, set }: { st: NflSeasonType; set: (s: NflSeasonType) => void }) {
  const hub = useStatsHub();
  const nfl = hub?.sports.find((s) => s.slug === 'nfl');
  if (!nfl?.seasonTypes?.includes('postseason')) return null;
  return (
    <div className="stats-switch" role="tablist" aria-label="Regular season or playoffs">
      <button type="button" role="tab" aria-selected={st === 'regular'} className="stats-switch__tab" onClick={() => set('regular')}>Regular season</button>
      <button type="button" role="tab" aria-selected={st === 'postseason'} className="stats-switch__tab" onClick={() => set('postseason')}>Playoffs</button>
    </div>
  );
}

export function NflComparePlayers() {
  const { token } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const a = params.get('a'), b = params.get('b');
  const [st, setSt] = useState<NflSeasonType>('regular');
  const { data, err } = useCompare<NflComparePlayersView>(getNflComparePlayers, a, b, st);
  const [group, setGroup] = useState<string | null>(null);
  useEffect(() => { setGroup(null); }, [a, b]);
  // Picking a basketball player leaves NFL Compare for the basketball one.
  const go = (na: string | null, nb: string | null, league?: string) => {
    const q = new URLSearchParams(); if (league === undefined || league === 'nfl') q.set('sport', 'nfl'); else if (league === 'nhl') q.set('sport', 'nhl'); if (na) q.set('a', na); if (nb) q.set('b', nb);
    router.replace(`/stats/compare/players?${q.toString()}`, { scroll: false });
  };
  const chosen = (side: 'a' | 'b') => (data ? { id: data[side].player.id, name: data[side].player.name } : null);
  const g = data?.groups.find((x) => x.key === (group ?? data.open)) ?? null;
  const lower = new Set(data?.lowerIsBetter ?? []);
  return (
    <main className="stats-page">
      <StatsTrail crumbs={[{ href: '/stats', label: 'Stats' }, { href: '/stats/nfl', label: 'NFL' }, { label: 'Compare players' }]} />
      <h1 className="stats-h1">Compare NFL players</h1>
      <div className="cmp-pickers">
        <PlayerPicker label={data ? 'Change the first player' : 'First player'} chosen={chosen('a')} onPick={(p) => go(p.id, p.league === 'nfl' ? b : null, p.league)} />
        <PlayerPicker label={data ? 'Change the second player' : 'Second player'} chosen={chosen('b')} onPick={(p) => go(p.league === 'nfl' ? a : null, p.id, p.league)} />
      </div>
      {(!a || !b) && <p className="pubhome-muted">Pick two NFL players to see them side by side.</p>}
      {a && b && a === b && <p className="error">Pick two different players.</p>}
      {err && <p className="error">{err.startsWith('404') ? 'Pick two NFL players.' : err}</p>}
      {a && b && a !== b && !data && !err && <p className="pubhome-muted">Loading…</p>}
      {data && (
        <>
          <SeasonSwitch st={st} set={setSt} />
          {data.groups.length === 0 ? <p className="pubhome-muted">Neither has stats in these games yet.</p> : (
            <>
              <div className="stats-switch" role="tablist" aria-label="Kind of stats">
                {data.groups.map((x) => (
                  <button key={x.key} type="button" role="tab" aria-selected={x.key === g?.key} className="stats-switch__tab" onClick={() => setGroup(x.key)}>{x.label}</button>
                ))}
              </div>
              {g && !g.both && <p className="cmp-warn" role="note">Only {(data.a.has.includes(g.key) ? data.a : data.b).player.name} has {g.label.toLowerCase()} stats.</p>}
              {g && (
                <div className="stats-tablewrap">
                  <table className="cmp-table">
                    <caption className="sr-only">{data.a.player.name} and {data.b.player.name}, {g.label.toLowerCase()}, season totals</caption>
                    <thead>
                      <tr>
                        <th scope="col" className="cmp-side" style={themeVars(teamTheme(data.a.player.team?.colors))}><Link href={nflPlayerHref(data.a.player.id)}>{data.a.player.name}</Link><span className="cmp-who">{[data.a.player.position, data.a.player.team?.name].filter(Boolean).join(' · ')}</span></th>
                        <th scope="col"><span className="sr-only">Stat</span>{g.label}, totals</th>
                        <th scope="col" className="cmp-side" style={themeVars(teamTheme(data.b.player.team?.colors))}><Link href={nflPlayerHref(data.b.player.id)}>{data.b.player.name}</Link><span className="cmp-who">{[data.b.player.position, data.b.player.team?.name].filter(Boolean).join(' · ')}</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      <GamesRow a={data.a.games} b={data.b.games} />
                      {g.columns.map((c) => {
                        const av = data.a.values[g.key]?.[c.key] ?? null; const bv = data.b.values[g.key]?.[c.key] ?? null;
                        return <Row key={c.key} label={c.label} a={fmtVal(av, c.digits)} b={fmtVal(bv, c.digits)} av={av} bv={bv} lower={lower.has(c.key)} note={lower.has(c.key) ? 'fewer is marked' : undefined} />;
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
          <p className="stats-rule">{data.note} {data.a.player.name}: {gamesWord(data.a.games)}; {data.b.player.name}: {gamesWord(data.b.games)}. The larger number in each row is marked, or the smaller where it says so.</p>
          <ShareAndSave token={token} kind="players" sport="nfl" a={data.a.player.id} b={data.b.player.id} title={`${data.a.player.name} vs ${data.b.player.name} on SharpFoxx`} />
        </>
      )}
    </main>
  );
}

export function NflCompareTeams() {
  const { token } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const a = params.get('a'), b = params.get('b');
  const [st, setSt] = useState<NflSeasonType>('regular');
  const { data, err } = useCompare<NflCompareTeamsView>(getNflCompareTeams, a, b, st);
  const go = (na: string | null, nb: string | null, nfl = true, other?: string | null) => {
    const q = new URLSearchParams(); if (nfl) q.set('sport', 'nfl'); else if (other === 'nhl') q.set('sport', 'nhl'); if (na) q.set('a', na); if (nb) q.set('b', nb);
    router.replace(`/stats/compare/teams?${q.toString()}`, { scroll: false });
  };
  const chosen = (side: 'a' | 'b') => (data ? { id: data[side].team.id, name: data[side].team.name } : null);
  const lower = new Set(data?.lowerIsBetter ?? []);
  const rec = (r: { wins: number; losses: number; ties: number } | null) => (r ? `${r.wins}–${r.losses}${r.ties ? `–${r.ties}` : ''}` : '–');
  const wp = (r: { wins: number; losses: number; ties: number } | null) => (r ? (r.wins + r.ties / 2) / Math.max(1, r.wins + r.losses + r.ties) : null);
  return (
    <main className="stats-page">
      <StatsTrail crumbs={[{ href: '/stats', label: 'Stats' }, { href: '/stats/nfl', label: 'NFL' }, { label: 'Compare teams' }]} />
      <h1 className="stats-h1">Compare NFL teams</h1>
      <div className="cmp-pickers">
        <TeamPicker label={data ? 'Change the first team' : 'First team'} chosen={chosen('a')} onPick={(t) => { const s = sportOfTeam(t); const nfl = s === 'nfl'; go(t.id, nfl ? b : null, nfl, s); }} />
        <TeamPicker label={data ? 'Change the second team' : 'Second team'} chosen={chosen('b')} onPick={(t) => { const s = sportOfTeam(t); const nfl = s === 'nfl'; go(nfl ? a : null, t.id, nfl, s); }} />
      </div>
      {(!a || !b) && <p className="pubhome-muted">Pick two NFL teams to see them side by side.</p>}
      {a && b && a === b && <p className="error">Pick two different teams.</p>}
      {err && <p className="error">{err.startsWith('404') ? 'Pick two NFL teams.' : err}</p>}
      {a && b && a !== b && !data && !err && <p className="pubhome-muted">Loading…</p>}
      {data && (
        <>
          <SeasonSwitch st={st} set={setSt} />
          <div className="stats-tablewrap">
            <table className="cmp-table">
              <caption className="sr-only">{data.a.team.name} and {data.b.team.name}, per game</caption>
              <thead>
                <tr>
                  <th scope="col" className="cmp-side" style={themeVars(teamTheme(data.a.team.colors))}><Link href={`/teams/${data.a.team.id}`}>{data.a.team.name}</Link><span className="cmp-who">NFL</span></th>
                  <th scope="col"><span className="sr-only">Stat</span>{data.season} {st === 'postseason' ? 'playoffs' : 'season'}</th>
                  <th scope="col" className="cmp-side" style={themeVars(teamTheme(data.b.team.colors))}><Link href={`/teams/${data.b.team.id}`}>{data.b.team.name}</Link><span className="cmp-who">NFL</span></th>
                </tr>
              </thead>
              <tbody>
                <Row label="Record" a={rec(data.a.record)} b={rec(data.b.record)} av={wp(data.a.record)} bv={wp(data.b.record)} />
                <GamesRow a={data.a.games} b={data.b.games} />
                {data.columns.map((c) => {
                  const av = data.a.values[c.key] ?? null; const bv = data.b.values[c.key] ?? null;
                  const f = (v: number | null) => (c.key === 'to' && v !== null && v > 0 ? `+${v}` : fmtVal(v, c.digits));
                  return <Row key={c.key} label={c.label} a={f(av)} b={f(bv)} av={av} bv={bv} lower={lower.has(c.key)} note={lower.has(c.key) ? 'fewer is marked' : undefined} />;
                })}
              </tbody>
            </table>
          </div>
          <p className="stats-rule">{data.note} The larger number in each row is marked, or the smaller where it says so.</p>
          <ShareAndSave token={token} kind="teams" sport="nfl" a={data.a.team.id} b={data.b.team.id} title={`${data.a.team.name} vs ${data.b.team.name} on SharpFoxx`} />
        </>
      )}
    </main>
  );
}
