'use client';

// ============================================================================
// COMPARE TEAMS (/stats/compare/teams?a=&b=, 2026-12-30). Record,
// scoring for and against, shooting, rebounds, turnovers, and every final between them we
// hold. The larger number of each row is marked (points allowed, turnovers and the
// opponents' shooting and rebounds: the smaller). Facts only, never a pick.
// ============================================================================

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { notFound, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../auth-context';
import { getCompareTeams, getEvent, StatsCompareTeams, StatsTeamRow, StatsWL } from '../../../api';
import { one, pct, shortDate, teamTheme, themeVars, useStatsHub, wl } from '../../stats-data';
import { sportOfTeam, StatsTrail, TeamPicker } from '../../stats-ui';
import { NflCompareTeams } from '../nfl-compare';
import { NhlCompareTeams } from '../nhl-compare';
import { AdvancedRows, GamesRow, Row, ShareAndSave } from '../compare-shared';

const winPct = (r: { wins: number; losses: number } | undefined) => (r && r.wins + r.losses > 0 ? r.wins / (r.wins + r.losses) : null);

// Records are the provider's season records (2026-12-30 follow-up); W-L counts over only the
// finals we hold (last 10, home, away) are no longer shown.
function Facts({ a, b, ra, rb }: { a: StatsTeamRow | null; b: StatsTeamRow | null; ra: StatsWL | null; rb: StatsWL | null }) {
  const A = a ?? undefined, B = b ?? undefined;
  return (
    <>
      <Row label="Record" a={ra ? wl(ra) : '–'} b={rb ? wl(rb) : '–'} av={winPct(ra ?? undefined)} bv={winPct(rb ?? undefined)} note="by win %" />
      <GamesRow a={A?.record.games ?? 0} b={B?.record.games ?? 0} label="Games with box scores" />
      <Row label="Points for" a={one(A?.scoring.pointsFor)} b={one(B?.scoring.pointsFor)} av={A?.scoring.pointsFor} bv={B?.scoring.pointsFor} />
      <Row label="Points against" a={one(A?.scoring.pointsAgainst)} b={one(B?.scoring.pointsAgainst)} av={A?.scoring.pointsAgainst} bv={B?.scoring.pointsAgainst} lower note="fewer is marked" />
      <Row label="Margin" a={one(A?.scoring.margin)} b={one(B?.scoring.margin)} av={A?.scoring.margin} bv={B?.scoring.margin} />
      <GamesRow a={A?.box.games ?? 0} b={B?.box.games ?? 0} label="Games with box scores" />
      <Row label="Field goal %" a={pct(A?.box.fg.pct)} b={pct(B?.box.fg.pct)} av={A?.box.fg.pct} bv={B?.box.fg.pct} />
      <Row label="Three-point %" a={pct(A?.box.threes.pct)} b={pct(B?.box.threes.pct)} av={A?.box.threes.pct} bv={B?.box.threes.pct} />
      <Row label="Free throw %" a={pct(A?.box.ft.pct)} b={pct(B?.box.ft.pct)} av={A?.box.ft.pct} bv={B?.box.ft.pct} />
      <Row label="Rebounds" a={one(A?.box.reboundsPerGame)} b={one(B?.box.reboundsPerGame)} av={A?.box.reboundsPerGame} bv={B?.box.reboundsPerGame} />
      <Row label="Offensive rebounds" a={one(A?.box.offensiveReboundsPerGame)} b={one(B?.box.offensiveReboundsPerGame)} av={A?.box.offensiveReboundsPerGame} bv={B?.box.offensiveReboundsPerGame} />
      <Row label="Turnovers" a={one(A?.box.turnoversPerGame)} b={one(B?.box.turnoversPerGame)} av={A?.box.turnoversPerGame} bv={B?.box.turnoversPerGame} lower note="fewer is marked" />
      <Row label="Opponents' field goal %" a={pct(A?.box.opponentFg.pct)} b={pct(B?.box.opponentFg.pct)} av={A?.box.opponentFg.pct} bv={B?.box.opponentFg.pct} lower note="lower is marked" />
      <Row label="Opponents' rebounds" a={one(A?.box.opponentReboundsPerGame)} b={one(B?.box.opponentReboundsPerGame)} av={A?.box.opponentReboundsPerGame} bv={B?.box.opponentReboundsPerGame} lower note="fewer is marked" />
      <Row label="Turnovers forced" a={one(A?.box.opponentTurnoversPerGame)} b={one(B?.box.opponentTurnoversPerGame)} av={A?.box.opponentTurnoversPerGame} bv={B?.box.opponentTurnoversPerGame} />
    </>
  );
}

function CompareTeams() {
  const hub = useStatsHub();
  const { token } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const a = params.get('a'), b = params.get('b');
  const eventId = params.get('event');
  const [data, setData] = useState<StatsCompareTeams | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // ?event=<id>: a game's two teams (from a Who Wins? pick), away first.
  useEffect(() => {
    if (!eventId || (a && b)) return;
    let live = true;
    getEvent(token, eventId).then((e) => {
      if (!live) return;
      if (e.awayTeamId && e.homeTeamId) router.replace(`/stats/compare/teams?a=${e.awayTeamId}&b=${e.homeTeamId}`, { scroll: false });
      else setErr('This game has no two teams to compare yet.');
    }).catch((x) => { if (live) setErr(String(x?.message ?? x)); });
    return () => { live = false; };
  }, [eventId, a, b, token, router]);
  useEffect(() => {
    setData(null); setErr(null);
    if (!a || !b || a === b) return;
    let live = true;
    getCompareTeams(a, b).then((d) => { if (live) setData(d); }).catch((e) => { if (live) setErr(String(e?.message ?? e)); });
    return () => { live = false; };
  }, [a, b]);
  if (hub === null) notFound();
  const go = (na: string | null, nb: string | null) => {
    const q = new URLSearchParams(); if (na) q.set('a', na); if (nb) q.set('b', nb);
    router.replace(`/stats/compare/teams?${q.toString()}`, { scroll: false });
  };
  const chosen = (side: 'a' | 'b') => (data ? data[side].team : null);
  return (
    <main className="stats-page">
      <StatsTrail crumbs={[{ href: '/stats', label: 'Stats' }, { label: 'Compare teams' }]} />
      <h1 className="stats-h1">Compare teams</h1>
      <div className="cmp-pickers">
        <TeamPicker label={data ? 'Change the first team' : 'First team'} chosen={chosen('a')} onPick={(t) => { const s = sportOfTeam(t); return s === 'nfl' || s === 'nhl' ? router.replace(`/stats/compare/teams?sport=${s}&a=${t.id}`, { scroll: false }) : go(t.id, b); }} />
        <TeamPicker label={data ? 'Change the second team' : 'Second team'} chosen={chosen('b')} onPick={(t) => { const s = sportOfTeam(t); return s === 'nfl' || s === 'nhl' ? router.replace(`/stats/compare/teams?sport=${s}&b=${t.id}`, { scroll: false }) : go(a, t.id); }} />
      </div>
      {(!a || !b) && !eventId && <p className="pubhome-muted">Pick two teams to see them side by side.</p>}
      {a && b && a === b && <p className="error">Pick two different teams.</p>}
      {err && <p className="error">{err}</p>}
      {a && b && a !== b && !data && !err && <p className="pubhome-muted">Loading…</p>}
      {data && (
        <>
          {data.crossLeague && <p className="cmp-warn" role="note"><strong>Different leagues.</strong> {data.crossLeagueNote}</p>}
          <div className="stats-tablewrap">
            <table className="cmp-table">
              <caption className="sr-only">{data.a.team.name} and {data.b.team.name}, this season</caption>
              <thead>
                <tr>
                  <th scope="col" className="cmp-side" style={themeVars(teamTheme(data.a.facts?.colors))}><Link href={`/teams/${data.a.team.id}`}>{data.a.team.name}</Link><span className="cmp-who">{data.a.facts?.conference?.name ?? data.a.sport.label}</span></th>
                  <th scope="col"><span className="sr-only">Stat</span>{data.a.season} season</th>
                  <th scope="col" className="cmp-side" style={themeVars(teamTheme(data.b.facts?.colors))}><Link href={`/teams/${data.b.team.id}`}>{data.b.team.name}</Link><span className="cmp-who">{data.b.facts?.conference?.name ?? data.b.sport.label}</span></th>
                </tr>
              </thead>
              <tbody>
                <Facts a={data.a.facts} b={data.b.facts} ra={data.a.seasonRecord ?? null} rb={data.b.seasonRecord ?? null} />
                {hub?.advanced && (data.a.facts?.advanced || data.b.facts?.advanced) && (
                  <AdvancedRows defs={hub.advanced} keys={['pace', 'offensiveRating', 'defensiveRating', 'netRating', 'effectiveFgPct', 'trueShootingPct', 'reboundPct', 'turnoverPct']}
                    a={(k) => (data.a.facts?.advanced as Record<string, number | null> | null | undefined)?.[k]}
                    b={(k) => (data.b.facts?.advanced as Record<string, number | null> | null | undefined)?.[k]}
                    games={{ a: data.a.facts?.advanced?.games ?? 0, b: data.b.facts?.advanced?.games ?? 0 }} gamesLabel="Games with both box scores (advanced)" />
                )}
              </tbody>
            </table>
          </div>
          <p className="stats-rule">Records from SportsDataIO; the rest per game from the box scores we have. The larger number in each row is marked, or the smaller where it says so.</p>

          <section className="stats-card" aria-labelledby="meet-h">
            <h2 id="meet-h" className="stats-h2">Past meetings</h2>
            <p className="stats-dim">{data.meetingsNote}</p>
            {data.meetings.length > 0 && (
              <ul className="stats-games">
                {data.meetings.map((m) => (
                  <li key={m.eventId} className="stats-game">
                    <span className="stats-dim">{shortDate(m.date)}</span>
                    <Link href={`/games/${m.eventId}`} className="stats-game__teams">
                      <span className={m.winner === 'a' ? 'stats-strong' : undefined}>{data.a.team.name} {m.aScore}</span>
                      <span className="stats-dim">{m.site === 'neutral' ? 'vs' : m.site === 'a-home' ? 'vs' : 'at'}</span>
                      <span className={m.winner === 'b' ? 'stats-strong' : undefined}>{data.b.team.name} {m.bScore}</span>
                    </Link>
                    <span className="stats-dim">{m.site === 'neutral' ? 'Neutral site' : m.site === 'a-home' ? `at ${data.a.team.name}` : `at ${data.b.team.name}`}</span>
                    <Link className="stats-game__box" href={`/games/${m.eventId}#box-score`}>Box score</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <ShareAndSave token={token} kind="teams" a={data.a.team.id} b={data.b.team.id} title={`${data.a.team.name} vs ${data.b.team.name} on SharpFoxx`} />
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
  return s === 'nfl' ? <NflCompareTeams /> : s === 'nhl' ? <NhlCompareTeams /> : <CompareTeams />;
}
