'use client';

// THE DIAL. The number is the hero. His real games stand behind it as columns, and a line sits
// at the number: every game that reached it is lit. Drag the tape under the number (or the
// buttons, or the arrow keys) and the line, the lit games, the count and the points move
// together. Every price came from the server in one read, so moving it asks for nothing.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { callShot, etDateTime, getShotDial, MyShot, MyShots, ShotDial } from '../api';
import { useAgeGate } from '../age-gate';
import { useAuth } from '../auth-context';
import { fanError } from '../fan-error';
import { joinHref } from '../safe-next';
import { shortDate, teamTheme, themeVars } from '../stats/stats-data';
import { ShareActions } from '../s/share-actions';
import { leftWords, shotHref } from './board';
import { phaseOf, phaseWords, whyWords } from './shot-words';

const day = (ymd: string) => etDateTime(`${ymd}T17:00:00Z`, { month: 'short', day: 'numeric' });
const STOP_PX = 14;   // how far the tape moves for one number

export function Dial({ event, who, mine, onMine }: { event: string; who: string; mine: MyShots | null; onMine: (m: MyShots) => void }) {
  const { token } = useAuth();
  const { runGated } = useAgeGate();
  const [d, setD] = useState<ShotDial | null>(null);
  const [i, setI] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback((stat?: string, n?: number) => {
    setErr(null);
    return getShotDial(event, who, stat).then((r) => {
      const at = r.stops.findIndex((s) => s.x === n);
      setD(r); setI(at >= 0 ? at : r.stops.findIndex((s) => s.x === r.start));
    }).catch((e: Error) => setErr(fanError(e.message)));
  }, [event, who]);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    void load(q.get('stat') ?? undefined, Number(q.get('n')) || undefined);
  }, [load]);

  const stop = d?.stops[i] ?? null;
  // The address keeps up once the fan rests on a number.
  useEffect(() => {
    if (!d || !stop) return;
    const t = setTimeout(() => window.history.replaceState(window.history.state, '', `${shotHref(event, who, d.stat.key)}&n=${stop.x}`), 250);
    return () => clearTimeout(t);
  }, [d, stop, event, who]);

  if (err && !d) return <main className="shot-page"><p className="shot-note" role="alert">{err}</p><Link className="pubhome-btn-ghost" href="/shot">See the games</Link></main>;
  if (!d || !stop) return <main className="shot-page"><p className="shot-note">Loading…</p></main>;

  const isHome = d.who.team.id === d.event.home.id; const opp = isHome ? d.event.away : d.event.home;
  const team = d.who.kind === 'team'; const unit = stop.x === 1 ? d.stat.one : d.stat.noun;
  const called = mine?.shots.find((s) => s.eventId === event && s.who === who && s.stat === d.stat.key && s.state !== 'void') ?? null;
  const why = whyWords(d, stop);
  const go = (n: number) => { setNote(null); setI(Math.max(0, Math.min(d.stops.length - 1, n))); };

  async function call() {
    if (!token || !d || !stop || stop.points === null) return;
    setBusy(true); setNote(null);
    const shot = { eventId: event, who, stat: d.stat.key, number: stop.x, points: stop.points };
    try { onMine(await runGated(() => callShot(token, shot))); }
    catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      if (/now pays/.test(m)) await load(d.stat.key, stop.x);
      setNote(fanError(m));
    } finally { setBusy(false); }
  }

  return (
    <main className="shot-page shot-page--dial" style={themeVars(teamTheme(d.who.team.colors))}>
      <header className="shot-who">
        <Link href={`/shot?sport=${d.sport}`} className="shot-back">All games</Link>
        <h1>{d.who.name}</h1>
        <p>{isHome ? 'vs' : 'at'} {opp.name} · {etDateTime(d.event.at, { weekday: 'short', hour: 'numeric', minute: '2-digit', zone: true })}</p>
        {d.who.injury && <p className="shot-injury">Listed as {d.who.injury.toLowerCase()}. If he doesn’t play, you get the shot back.</p>}
      </header>

      {d.stats.length > 1 && (
        <div className="shot-tabs" role="group" aria-label="Stat">
          {d.stats.map((s) => <button key={s.key} type="button" className="shot-tab" aria-pressed={s.key === d.stat.key} onClick={() => { setNote(null); void load(s.key); }}>{s.label}</button>)}
        </div>
      )}

      {called ? <Called s={called} mine={mine} token={token} /> : (
        <>
          <section className="shot-hero" aria-label="Your number">
            <p className={stop.x > 99 ? 'shot-num shot-num--3' : 'shot-num'}><span>{stop.x}</span><small>{stop.x === 1 ? `${unit} or more` : <>or more<br />{unit}</>}</small></p>
            <Games d={d} x={stop.x} />
            <Tape d={d} i={i} onMove={go} />
          </section>

          <section className="shot-facts" aria-live="polite">
            <p className="shot-count"><b>{stop.hits}</b> of {d.games.length} games<small>{team ? 'this season' : 'he’s played this season'}</small></p>
            {stop.points === null
              ? <p className="shot-pays shot-pays--no">Too easy<small>go higher to call it</small></p>
              : <p className="shot-pays">pays <b>{stop.points}</b><small>points if {team ? 'they do' : 'he does'}</small></p>}
          </section>

          {why && <p className="shot-tilt">{why}</p>}

          <div className="shot-go">
            {note && <p className="shot-note" role="alert">{note}</p>}
            {!d.event.open ? <p className="shot-note">This game has started, so shots are closed.</p>
              : !token ? <Link className="shot-call" href={joinHref(`${shotHref(event, who, d.stat.key)}&n=${stop.x}`)}>Sign up free to call it</Link>
                : mine?.left === 0 ? <><p className="shot-spent">No shots left today. {mine.aDay} more at midnight ET.</p><Link className="shot-call" href="/shot">See today’s shots</Link></>
                  : <button type="button" className="shot-call" disabled={busy || stop.points === null} onClick={call}>{busy ? 'Calling it…' : `Call ${stop.x} or more`}</button>}
            {mine?.left !== 0 && <p className="shot-fine">{leftWords(mine, 3)}. A miss costs nothing.</p>}
          </div>
        </>
      )}

      <details className="shot-how">
        <summary>How the points work</summary>
        <p>Every shot is worth about {d.formula.perShot} points on average. One that happens one time in ten pays about {d.formula.perShot * 10}; one time in five, about {d.formula.perShot * 5}.</p>
        <p>We start with how often {team ? 'they have' : 'he has'} done it, then lean on {team ? 'their' : 'his'} average, because a few games can fool you, and on who {team ? 'they’re' : 'he’s'} playing tonight and where. Never having done it doesn’t make it impossible.</p>
        <p>Regular season and playoffs only, through {shortDate(d.formula.asOf)}. If {team ? 'the game is postponed' : 'he doesn’t play or the game is postponed'}, you get the shot back.</p>
      </details>
    </main>
  );
}

function Called({ s, mine, token }: { s: MyShot; mine: MyShots | null; token: string | null }) {
  const before = phaseOf(s) === 'before'; const short = s.state === 'miss' && s.number !== undefined ? `, ${s.number - s.value!} short` : '';
  const now = s.state === 'miss' ? `Missed. Finished with ${s.value}${short}` : s.state === 'hit' ? `You called it. Finished with ${s.value}` : phaseWords(s);
  return (
    <section className="shot-called" role="status">
      <p className="shot-called__tag">{now ?? 'Shot called'}</p>
      <p className="shot-called__what">{s.name} {s.words} {s.home ? 'vs' : 'at'} {s.opponent}</p>
      <p className="shot-called__pays">{s.state === 'miss' ? 'It cost you nothing.' : <>{s.state === 'hit' ? 'paid' : 'pays'} <b>{s.points}</b></>}</p>
      <p className="shot-called__fine">Done it in {s.hits} of {s.games} games. It’s locked in, and a miss costs nothing.</p>
      {before && <p className="shot-send">Send it to someone who doubts you.</p>}
      <ShareActions code={s.code} title={`${s.name} ${s.words} ${s.home ? 'vs' : 'at'} ${s.opponent}`} token={token} base="shot" big={before} primary={false} />
      <p className="shot-called__fine"><Link href={`/shot/${s.code}`}>See your shot’s page</Link></p>
      <Link className="pubhome-btn-ghost" href="/shot">{mine && mine.left > 0 ? `Call another (${mine.left} left)` : 'See your shots'}</Link>
    </section>
  );
}

// One column a game, oldest on the left. The line is the number.
function Games({ d, x }: { d: ShotDial; x: number }) {
  const top = Math.max(...d.games.map((g) => g.value), d.start) * 1.08;
  const at = Math.min(100, (x / top) * 100);
  const lit = d.games.filter((g) => g.value >= x);
  const last = lit[lit.length - 1];
  return (
    <figure className="shot-chart">
      <div className="shot-cols" role="img" aria-label={`${lit.length} of ${d.games.length} games reached ${x}`}>
        {d.games.map((g, n) => <i key={n} className={g.value >= x ? 'on' : undefined} style={{ height: `${Math.max(1.5, (g.value / top) * 100)}%` }} title={`${shortDate(g.day)} ${g.home ? 'vs' : 'at'} ${g.opponent}: ${g.value}`} />)}
        <span className="shot-line" style={{ bottom: `${at}%` }} />
      </div>
      <figcaption>{last ? <>Last time: <b>{last.value}</b> {last.home ? 'vs' : 'at'} {last.opponent}, {day(last.day)}</> : <>Not yet this season. {d.who.kind === 'team' ? 'Their' : 'His'} best is <b>{Math.max(...d.games.map((g) => g.value))}</b></>}</figcaption>
    </figure>
  );
}

// The tape slides under a fixed needle. Pointer, buttons, and the keyboard as a real slider.
function Tape({ d, i, onMove }: { d: ShotDial; i: number; onMove: (n: number) => void }) {
  const from = useRef<{ x: number; i: number } | null>(null);
  const [pull, setPull] = useState(0);
  const stops = d.stops; const every = useMemo(() => (stops.length > 14 ? 5 : 1), [stops.length]);
  const gap = stops.length > 14 ? STOP_PX : STOP_PX * 3;
  const down = (e: React.PointerEvent) => { from.current = { x: e.clientX, i }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: React.PointerEvent) => {
    if (!from.current) return;
    const gone = (from.current.x - e.clientX) / gap; const n = Math.max(0, Math.min(stops.length - 1, Math.round(from.current.i + gone)));
    setPull((from.current.i + gone - n) * gap); if (n !== i) onMove(n);
  };
  const up = () => { from.current = null; setPull(0); };
  const key = (e: React.KeyboardEvent) => {
    const by = ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5, Home: -999, End: 999 } as Record<string, number>)[e.key];
    if (by) { e.preventDefault(); onMove(i + by); }
  };
  const now = stops[i];
  return (
    <div className="shot-tape">
      <button type="button" aria-label="Lower" disabled={i === 0} onClick={() => onMove(i - 1)}>−</button>
      <div className="shot-tape__win" role="slider" tabIndex={0} aria-label={`${d.stat.label}, this many or more`} aria-valuemin={stops[0].x} aria-valuemax={stops[stops.length - 1].x} aria-valuenow={now.x}
        aria-valuetext={`${now.x} or more, ${now.hits} of ${d.games.length} games, ${now.points === null ? 'too easy to call' : `pays ${now.points}`}`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}>
        <div className={from.current ? 'shot-tape__roll' : 'shot-tape__roll shot-tape__roll--rest'} style={{ transform: `translateX(${-(i * gap) - Math.max(-gap, Math.min(gap, pull))}px)` }}>
          {stops.map((s, n) => <span key={s.x} className={`${s.points === null ? 'easy' : ''}${n === i ? ' at' : ''}`} style={{ left: n * gap }}>{(every === 1 || (s.x / d.stat.step) % every === 0) && <b>{s.x}</b>}</span>)}
        </div>
        <span className="shot-tape__needle" />
      </div>
      <button type="button" aria-label="Higher" disabled={i === stops.length - 1} onClick={() => onMove(i + 1)}>+</button>
    </div>
  );
}
