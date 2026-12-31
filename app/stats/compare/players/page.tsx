'use client';

// ============================================================================
// COMPARE PLAYERS (/stats/compare/players?a=&b=, 2026-12-30). Any two players: season
// averages, shooting, last 5, last 10, home and away. The larger number of each row is
// marked (turnovers: the smaller). Every block says how many games it is over. Two
// leagues: a note says the numbers don't compare directly. The URL is the share link.
// ============================================================================

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { notFound, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../auth-context';
import { getComparePlayers, StatsComparePlayers, StatsLine } from '../../../api';
import { gamesWord, one, pct, teamTheme, themeVars, useStatsHub } from '../../stats-data';
import { PlayerPicker, StatsTrail } from '../../stats-ui';
import { NflComparePlayers } from '../nfl-compare';
import { NhlComparePlayers } from '../nhl-compare';
import { AdvancedRows, GamesRow, Row, ShareAndSave } from '../compare-shared';

type SplitKey = 'season' | 'last5' | 'last10' | 'home' | 'away';
const SPLITS: { key: SplitKey; label: string }[] = [
  { key: 'season', label: 'Season' }, { key: 'last5', label: 'Last 5' }, { key: 'last10', label: 'Last 10' },
  { key: 'home', label: 'Home' }, { key: 'away', label: 'Away' },
];

function Block({ a, b }: { a: StatsLine; b: StatsLine }) {
  const s = (l: StatsLine, k: keyof StatsLine['perGame']) => l.perGame[k];
  return (
    <>
      <GamesRow a={a.games} b={b.games} />
      <Row label="Points" a={one(s(a, 'points'))} b={one(s(b, 'points'))} av={s(a, 'points')} bv={s(b, 'points')} />
      <Row label="Rebounds" a={one(s(a, 'rebounds'))} b={one(s(b, 'rebounds'))} av={s(a, 'rebounds')} bv={s(b, 'rebounds')} />
      <Row label="Assists" a={one(s(a, 'assists'))} b={one(s(b, 'assists'))} av={s(a, 'assists')} bv={s(b, 'assists')} />
      <Row label="Steals" a={one(s(a, 'steals'))} b={one(s(b, 'steals'))} av={s(a, 'steals')} bv={s(b, 'steals')} />
      <Row label="Blocks" a={one(s(a, 'blocks'))} b={one(s(b, 'blocks'))} av={s(a, 'blocks')} bv={s(b, 'blocks')} />
      <Row label="Threes made" a={one(s(a, 'threes'))} b={one(s(b, 'threes'))} av={s(a, 'threes')} bv={s(b, 'threes')} />
      <Row label="Turnovers" a={one(s(a, 'turnovers'))} b={one(s(b, 'turnovers'))} av={s(a, 'turnovers')} bv={s(b, 'turnovers')} lower note="fewer is marked" />
      <Row label="Minutes" a={one(s(a, 'minutes'))} b={one(s(b, 'minutes'))} av={s(a, 'minutes')} bv={s(b, 'minutes')} />
      <Row label="Field goal %" a={<>{pct(a.shooting.fg.pct)} <span className="cmp-sub">{a.shooting.fg.made}/{a.shooting.fg.attempted}</span></>} b={<>{pct(b.shooting.fg.pct)} <span className="cmp-sub">{b.shooting.fg.made}/{b.shooting.fg.attempted}</span></>} av={a.shooting.fg.pct} bv={b.shooting.fg.pct} />
      <Row label="Three-point %" a={<>{pct(a.shooting.threes.pct)} <span className="cmp-sub">{a.shooting.threes.made}/{a.shooting.threes.attempted}</span></>} b={<>{pct(b.shooting.threes.pct)} <span className="cmp-sub">{b.shooting.threes.made}/{b.shooting.threes.attempted}</span></>} av={a.shooting.threes.pct} bv={b.shooting.threes.pct} />
      <Row label="Free throw %" a={<>{pct(a.shooting.ft.pct)} <span className="cmp-sub">{a.shooting.ft.made}/{a.shooting.ft.attempted}</span></>} b={<>{pct(b.shooting.ft.pct)} <span className="cmp-sub">{b.shooting.ft.made}/{b.shooting.ft.attempted}</span></>} av={a.shooting.ft.pct} bv={b.shooting.ft.pct} />
      <Row label="True shooting %" a={pct(a.shooting.trueShootingPct)} b={pct(b.shooting.trueShootingPct)} av={a.shooting.trueShootingPct} bv={b.shooting.trueShootingPct} />
    </>
  );
}

function ComparePlayers() {
  const hub = useStatsHub();
  const { token } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const a = params.get('a'), b = params.get('b');
  const [data, setData] = useState<StatsComparePlayers | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [split, setSplit] = useState<SplitKey>('season');
  useEffect(() => {
    setData(null); setErr(null);
    if (!a || !b || a === b) return;
    let live = true;
    getComparePlayers(a, b).then((d) => { if (live) setData(d); }).catch((e) => { if (live) setErr(String(e?.message ?? e)); });
    return () => { live = false; };
  }, [a, b]);
  if (hub === null) notFound();
  const go = (na: string | null, nb: string | null) => {
    const q = new URLSearchParams(); if (na) q.set('a', na); if (nb) q.set('b', nb);
    router.replace(`/stats/compare/players?${q.toString()}`, { scroll: false });
  };
  const chosen = (side: 'a' | 'b') => (data ? { id: data[side].player.id, name: data[side].player.name } : null);
  return (
    <main className="stats-page">
      <StatsTrail crumbs={[{ href: '/stats', label: 'Stats' }, { label: 'Compare players' }]} />
      <h1 className="stats-h1">Compare players</h1>
      <div className="cmp-pickers">
        <PlayerPicker label={data ? 'Change the first player' : 'First player'} chosen={chosen('a')} onPick={(p) => (p.league === 'nfl' || p.league === 'nhl' ? router.replace(`/stats/compare/players?sport=${p.league}&a=${p.id}`, { scroll: false }) : go(p.id, b))} />
        <PlayerPicker label={data ? 'Change the second player' : 'Second player'} chosen={chosen('b')} onPick={(p) => (p.league === 'nfl' || p.league === 'nhl' ? router.replace(`/stats/compare/players?sport=${p.league}&b=${p.id}`, { scroll: false }) : go(a, p.id))} />
      </div>
      {(!a || !b) && <p className="pubhome-muted">Pick two players to see them side by side.</p>}
      {a && b && a === b && <p className="error">Pick two different players.</p>}
      {err && <p className="error">{err}</p>}
      {a && b && a !== b && !data && !err && <p className="pubhome-muted">Loading…</p>}
      {data && (
        <>
          {data.crossLeague && <p className="cmp-warn" role="note"><strong>Different leagues.</strong> {data.crossLeagueNote}</p>}
          <div className="stats-switch" role="tablist" aria-label="Which games">
            {SPLITS.map((s) => <button key={s.key} type="button" role="tab" aria-selected={split === s.key} className="stats-switch__tab" onClick={() => setSplit(s.key)}>{s.label}</button>)}
          </div>
          <div className="stats-tablewrap">
            <table className="cmp-table">
              <caption className="sr-only">{data.a.player.name} and {data.b.player.name}, {SPLITS.find((s) => s.key === split)!.label.toLowerCase()}, per game</caption>
              <thead>
                <tr>
                  <th scope="col" className="cmp-side" style={themeVars(teamTheme(data.a.colors))}><Link href={`/players/${data.a.player.id}`}>{data.a.player.name}</Link><span className="cmp-who">{[data.a.player.team?.name, data.a.sport.label].filter(Boolean).join(' · ')}</span></th>
                  <th scope="col"><span className="sr-only">Stat</span>{SPLITS.find((s) => s.key === split)!.label}, per game</th>
                  <th scope="col" className="cmp-side" style={themeVars(teamTheme(data.b.colors))}><Link href={`/players/${data.b.player.id}`}>{data.b.player.name}</Link><span className="cmp-who">{[data.b.player.team?.name, data.b.sport.label].filter(Boolean).join(' · ')}</span></th>
                </tr>
              </thead>
              <tbody>
                <Block a={data.a.splits[split]} b={data.b.splits[split]} />
                {/* Advanced figures are season figures: shown on the Season split only. */}
                {hub?.advanced && split === 'season' && (data.a.advanced || data.b.advanced) && (
                  <AdvancedRows defs={hub.advanced} keys={['effectiveFgPct', 'usagePct', 'reboundPct', 'turnoverPct']}
                    a={(k) => (data.a.advanced as Record<string, number | null> | null | undefined)?.[k]}
                    b={(k) => (data.b.advanced as Record<string, number | null> | null | undefined)?.[k]}
                    games={{ a: data.a.advanced?.games ?? 0, b: data.b.advanced?.games ?? 0 }} gamesLabel="Games with full box scores (usage, rebound %)" />
                )}
              </tbody>
            </table>
          </div>
          <p className="stats-rule">
            {data.a.season === data.b.season ? `${data.a.season} season` : `${data.a.player.name}: ${data.a.season}; ${data.b.player.name}: ${data.b.season}`}, regular season and postseason.
            {' '}{data.a.player.name}: {gamesWord(data.a.splits[split].games)}; {data.b.player.name}: {gamesWord(data.b.splits[split].games)}.
            {' '}The larger number in each row is marked (for turnovers, the smaller). Minutes are over games whose minutes add up. Neutral-site games count in the season but neither home nor away.
          </p>
          <ShareAndSave token={token} kind="players" a={data.a.player.id} b={data.b.player.id} title={`${data.a.player.name} vs ${data.b.player.name} on SharpFoxx`} />
        </>
      )}
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={<main className="stats-page"><p className="pubhome-muted">Loading…</p></main>}><Which /></Suspense>;
}

// ?sport=nfl or nhl: that league's Compare (nfl-compare.tsx, nhl-compare.tsx, 2026-12-30), its own reads and rows.
function Which() {
  const params = useSearchParams();
  const s = params.get('sport');
  return s === 'nfl' ? <NflComparePlayers /> : s === 'nhl' ? <NhlComparePlayers /> : <ComparePlayers />;
}
