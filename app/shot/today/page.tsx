'use client';

// /shot/today -- THE DAY'S SHOTS (2026-12-31): the longest called, the longest hits, and the ones
// most fans said "No way" to. Public. The API sends a list only once three fans are on it, one
// shot each, with the display names their shot pages already show; a list it leaves out is not
// mentioned here. 404 while CALL_YOUR_SHOT_ENABLED is off.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { etDateTime, getShotsToday, ShotsToday, TodayShot } from '../../api';
import { phaseWords } from '../shot-words';
import { useShotRefresh } from '../use-shot-refresh';
import { teamTheme, themeVars } from '../../stats/stats-data';
import { BadgeMarks } from '../../badges';

const TITLE: Record<ShotsToday['lists'][number]['key'], string> = { called: 'Longest shots called', hits: 'Longest shots hit', doubted: 'Most “No way” replies' };

export default function TodayPage() {
  const [d, setD] = useState<ShotsToday | null>(null);
  const [state, setState] = useState<'ok' | 'off' | 'failed'>('ok');
  const load = useCallback(() => { setState('ok'); getShotsToday().then(setD).catch((e: Error) => setState(/^404\b/.test(e.message) ? 'off' : 'failed')); }, []);
  useEffect(load, [load]);
  useShotRefresh(d ? d.lists.flatMap((l) => l.rows) : [], () => { getShotsToday().then(setD).catch(() => { /* the last read stays up */ }); }, 60_000);
  if (state === 'off') notFound();
  return (
    <main className="shot-page">
      <header className="shot-head">
        <h1>Today’s shots</h1>
        {d && <p>Called on {etDateTime(`${d.day}T17:00:00Z`, { weekday: 'long' })}’s games. Tap one to say “No way” before it starts.</p>}
      </header>
      {state === 'failed' && <p className="shot-note" role="alert">The shots didn’t load. <button type="button" className="link-btn" onClick={load}>Try again</button></p>}
      {!d && state === 'ok' && <p className="shot-note">Loading…</p>}
      {d && d.lists.length === 0 && <p className="shot-note">It’s early. The longest shots show up here once a few fans have called theirs.</p>}
      {d?.lists.map((l) => (
        <section key={l.key} className="shot-day" aria-label={TITLE[l.key]}>
          <h2>{TITLE[l.key]}</h2>
          <ol className="shot-top">{l.rows.map((r) => <Row key={r.code} r={r} list={l.key} />)}</ol>
        </section>
      ))}
      <Link href="/shot" className="shot-call shot-top__go">Call your shot</Link>
    </main>
  );
}

function Row({ r, list }: { r: TodayShot; list: ShotsToday['lists'][number]['key'] }) {
  const how = r.state === 'hit' ? `Got ${r.value}` : r.state === 'miss' ? `Missed with ${r.value}` : `${phaseWords(r) ?? etDateTime(r.at, { hour: 'numeric', minute: '2-digit', zone: true })}${r.unofficial != null ? ` ${r.unofficial}, unofficial.` : ''}`;
  return (
    <li style={themeVars(teamTheme(r.colors))}>
      <Link href={`/shot/${r.code}`}>
        <span className="shot-top__what"><b>{r.name}</b> {r.words} {r.home ? 'vs' : 'at'} {r.opponent}</span>
        <span className="shot-top__n">{list === 'doubted' ? <><b>{r.noWays}</b> said no way</> : list === 'hits' ? <b>+{r.points}</b> : <>pays <b>{r.points}</b></>}</span>
        <span className="shot-top__by">{r.by}<BadgeMarks badges={r.badges} /> · {how}</span>
      </Link>
    </li>
  );
}
