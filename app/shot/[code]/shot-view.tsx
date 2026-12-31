'use client';

// ONE CALLED SHOT. Signed out: the shot and how to say "No way". Signed in: your side of it and
// your running record against each other. After the game: what happened, on the same picture.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { etDateTime, getShotPage, sayNoWay, ShotPage } from '../../api';
import { useAgeGate } from '../../age-gate';
import { useAuth } from '../../auth-context';
import { fanError } from '../../fan-error';
import { ShareActions } from '../../s/share-actions';
import { joinHref } from '../../safe-next';
import { teamTheme, themeVars } from '../../stats/stats-data';
import { CHECKING, phaseOf, shotTitle, unitOf, voidWords } from '../shot-words';
import { useShotRefresh } from '../use-shot-refresh';

export function ShotView({ code }: { code: string }) {
  const { token } = useAuth();
  const { runGated } = useAgeGate();
  const [s, setS] = useState<ShotPage | null>(null);
  const [state, setState] = useState<'ok' | 'gone' | 'failed'>('ok');
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    setState('ok');
    getShotPage(code, token).then(setS).catch((e: Error) => setState(/^404\b/.test(e.message) ? 'gone' : 'failed'));
  }, [code, token]);
  useEffect(load, [load]);

  useShotRefresh(s ? [s] : [], () => { getShotPage(code, token).then(setS).catch(() => { /* the last read stays up */ }); }, 20_000);

  if (state === 'gone') notFound();
  if (state === 'failed' && !s) return <main className="shot-page"><p className="shot-note" role="alert">The shot didn’t load. <button type="button" className="link-btn" onClick={load}>Try again</button></p></main>;
  if (!s) return <main className="shot-page"><p className="shot-note">Loading…</p></main>;

  async function no() {
    if (!token) return;
    setBusy(true); setNote(null);
    try { setS(await runGated(() => sayNoWay(token, code))); }
    catch (e) { setNote(fanError(e instanceof Error ? e.message : String(e))); }
    finally { setBusy(false); }
  }
  const settled = s.state === 'hit' || s.state === 'miss'; const mine = s.noWay.mine; const phase = phaseOf(s); const alone = s.noWay.count === 0 && s.state !== 'void';
  return (
    <main className="shot-page shot-page--dial" style={themeVars(teamTheme(s.team.colors))}>
      <header className="shot-who">
        <Link href="/shot" className="shot-back">All games</Link>
        <h1>{s.name}</h1>
        <p>{s.own ? 'You' : s.by} called it · {s.home ? 'vs' : 'at'} {s.opponent} · {etDateTime(s.at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true })}</p>
      </header>

      <section className="shot-hero" aria-label="The shot">
        <p className={s.number > 99 ? 'shot-num shot-num--3' : 'shot-num'}><span>{s.number}</span><small>{s.number === 1 ? `${s.one} or more` : <>or more<br />{s.noun}</>}</small></p>
        <Strip s={s} />
      </section>

      {(phase === 'on' || phase === 'checking' || phase === 'off') && <Now s={s} />}

      {!settled && s.state !== 'void' && (
        <section className="shot-facts">
          <p className="shot-count"><b>{s.hits}</b> of {s.games} games<small>this season</small></p>
          <p className="shot-pays">pays <b>{s.points}</b><small>points to {s.own ? 'you' : s.by} if it happens</small></p>
        </section>
      )}

      {settled && <Result s={s} />}
      {s.state === 'void' && <section className="shot-result"><h2>Void</h2><p>{voidWords(s)}</p></section>}

      <div className="shot-go">
        {note && <p className="shot-note" role="alert">{note}</p>}
        {s.own ? (s.open && <p className="shot-send">{alone ? 'Nobody has taken the other side yet. Send it to someone who doubts you before it starts.' : 'Send it to someone who doubts you.'}</p>)
          : mine && s.state === 'open' ? <p className="shot-side">You said no way<small>{mine.points} points to you if it doesn’t happen. It’s locked in.</small></p>
          : s.open ? (
            <>
              {token ? <button type="button" className="shot-call" disabled={busy || s.noWay.left === 0} onClick={no}>{busy ? 'Locking it in…' : s.noWay.left === 0 ? 'No more today' : 'No way'}</button>
                : <Link className="shot-call" href={joinHref(`/shot/${s.code}`)}>Sign up free to say no way</Link>}
              <p className="shot-fine">{s.noWay.points} points to you if it doesn’t happen. Costs nothing if it does.{s.noWay.left === null ? '' : ` ${s.noWay.left} left today.`}</p>
            </>
          ) : null}
        {!s.open && alone && <p className="shot-takers shot-takers--none">Nobody took the other side before the start.</p>}
        {s.own && s.state !== 'void' && <ShareActions code={s.code} title={shotTitle(s)} token={token} base="shot" big={s.open} primary={s.state === 'hit'} />}
      </div>

      {s.noWay.count > (mine ? 1 : 0) && <p className="shot-takers">{names(s)} said no way.</p>}

      {s.headToHead.length > 0 && (
        <section className="shot-h2h" aria-label="Head to head">
          <h2>Head to head</h2>
          <ul>{s.headToHead.map((h) => <li key={h.them}><span>You</span><b>{h.a}</b><b>{h.b}</b><span>{h.them}</span></li>)}</ul>
        </section>
      )}
      <Record r={s.record} who={s.own ? 'Your' : `${s.by}’s`} />
      {!s.own && <Link className="pubhome-btn-ghost shot-own" href="/shot">Call your own shot</Link>}
    </main>
  );
}

// From the start until it settles: what is happening, and his total if we hold one that isn't official.
function Now({ s }: { s: ShotPage }) {
  const phase = phaseOf(s); const v = s.unofficial ?? null;
  return (
    <section className="shot-now" role="status">
      <h2>{phase === 'on' ? 'Game on' : phase === 'off' ? 'The game is off' : CHECKING}</h2>
      {phase === 'checking' && v !== null && <p className="shot-now__n"><b>{v}</b> {unitOf(s, v)} <span>Unofficial</span></p>}
      <p>{phase === 'on' ? 'Sides are closed. It settles after the final.' : phase === 'off' ? 'Everyone gets their shot back.' : v !== null ? 'This can still change. The shot settles on the official number.' : 'This usually takes a few minutes. The result shows up here.'}</p>
    </section>
  );
}

function names(s: ShotPage): string {
  const n = s.noWay.names; const more = s.noWay.count - n.length;
  const all = more > 0 ? [...n, `${more} more`] : n;
  return all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}`;
}

function Result({ s }: { s: ShotPage }) {
  const hit = s.state === 'hit'; const v = s.value!; const mine = s.noWay.mine;
  const title = s.own ? (hit ? 'You called it' : 'Missed') : mine ? (hit ? `${s.by} called it` : 'You were right') : hit ? 'Called it' : 'Missed';
  const got = s.own ? (hit ? s.points : 0) : mine?.state === 'won' ? mine.points : 0;
  return (
    <section className={(s.own && hit) || mine?.state === 'won' || (!s.own && !mine && hit) ? 'shot-result shot-result--won' : 'shot-result'} role="status">
      <h2>{title}</h2>
      <p>{s.name} finished with <b>{v}</b> {unitOf(s, v)}{hit ? '.' : <>, <b>{s.number - v} short</b> of {s.number}.</>}</p>
      {!hit && got === 0 && <p className="shot-result__pts shot-result__pts--miss">{v} <small>of {s.number}</small></p>}
      {got > 0 ? <p className="shot-result__pts">+{got} <small>points</small></p> : (s.own || mine) && <p>It cost you nothing.</p>}
      {s.corrected && <p className="shot-result__fix">The box score was corrected after the game{s.corrected.value === null ? '' : `: now ${s.corrected.value} ${unitOf(s, s.corrected.value)}`}. Points stay as they were paid.</p>}
    </section>
  );
}

// The season's games when the shot was called; after the game, the night itself on the right.
function Strip({ s }: { s: ShotPage }) {
  const top = Math.max(...s.values, s.number, s.value ?? 0, 1) * 1.08; const h = (v: number) => `${Math.max(1.5, (v / top) * 100)}%`;
  return (
    <div className="shot-cols shot-cols--page" role="img" aria-label={`${s.hits} of ${s.games} games reached ${s.number}`}>
      {s.values.map((v, i) => <i key={i} className={v >= s.number ? 'on' : undefined} style={{ height: h(v) }} />)}
      {s.value !== null && <i className={s.value >= s.number ? 'tonight on' : 'tonight'} style={{ height: h(s.value) }}><b>{s.value}</b></i>}
      <span className="shot-line" style={{ bottom: `${Math.min(100, (s.number / top) * 100)}%` }} />
    </div>
  );
}

export function Record({ r, who }: { r: ShotPage['record']; who: string }) {
  const done = r.hits + r.misses;
  return (
    <section className="shot-record" aria-label={`${who} record`}>
      <h2>{who} record</h2>
      <dl>
        <div><dt>Shots called</dt><dd>{r.called}</dd></div>
        <div><dt>Hit rate</dt><dd>{done ? `${Math.round((r.hits / done) * 100)}%` : '–'}{done > 0 && <small>{r.hits} of {done}</small>}</dd></div>
      </dl>
      <p>Longest shot hit: {r.longest ? <Link href={`/shot/${r.longest.code}`}>{r.longest.words}, paid {r.longest.points}</Link> : 'none yet'}</p>
    </section>
  );
}
