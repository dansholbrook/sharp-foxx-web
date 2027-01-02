'use client';

// PLAYOFF BRACKET CHALLENGE, the whole game on one page: where the fan stands, the picks one
// round at a time, the Big Game tiebreaker (not in Second Chance), the share picture, and once
// picks close the results, what the fan's score can still reach and the board.
//
// TWO NUMBERS, NEVER MIXED (award-words.ts): the BRACKET SCORE, and the POINTS a fan wins. Used by /bracket and by /contests/<id>
// for either bracket.
//
// TWO BRACKETS A SEASON, ONE PAGE: the bracket (13 games, picks close at the first Wild Card
// kickoff) and SECOND CHANCE (the 7 games from the Divisional round, open from the last Wild
// Card final to the first Divisional kickoff; the API makes it, nothing for staff to do). Once
// Second Chance exists, a tab switch picks which one is shown; each keeps its own picks.
//
// PICKING IS BUILT FOR A THUMB: one round per screen, two big buttons per game, and the next
// round fills from the fan's own picks (bracket-logic.ts, the NFL's reseeding). Changing a Wild
// Card pick drops only the later picks it knocks out. One save sends every pick and the
// tiebreaker; the first save enters the fan. Signed out, the picks wait in this tab
// (sessionStorage) while the fan joins, and are here when they come back.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { lookAgainMs, standingsTime } from './standings-time';
import {
  etDateTime, getNflBracket, getNflBracketCard, getNflBracketEntry, getNflBracketStandings, NflBracket, NflBracketMe,
  NflBracketStandings, NflBracketTeam, NflBracketView as NflBracketViewT, NflPickResult, saveNflBracket,
} from '../api';
import { AgeGateDeclinedError, useAgeGate } from '../age-gate';
import { useAuth } from '../auth-context';
import { BackLink } from '../back-link';
import { fanError } from '../fan-error';
import { joinHref } from '../safe-next';
import { awardRules, awardsLine, placeSentence, placeWord } from './award-words';
import { BIG_GAME, Picks, complete, matchups, pickedCount, prune, slotsIn } from './bracket-logic';
import { sharePicture, svgToPng } from './share-card';
import { BadgeMarks } from '../badges';

const DRAFT_KEY = 'sf-nfl-bracket-draft';
const REFRESH_MS = 60_000;
const num = (n: number) => n.toLocaleString('en-US');
const when = (iso: string | null) => (iso ? etDateTime(iso, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true }) : '');
const picksFrom = (m: Record<string, string>): Picks => Object.fromEntries(Object.entries(m).map(([k, v]) => [Number(k), v]));

export function NflBracketView({ onOff, start }: { onOff: () => void; start?: 'main' | 'second' }) {
  const { token } = useAuth();
  const [view, setView] = useState<NflBracketViewT | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tab, setTab] = useState<'main' | 'second' | null>(start ?? null);
  const off = useRef(onOff); off.current = onOff;
  const asked = useRef(0);

  const load = useCallback(async (quiet: boolean) => {
    const mine = ++asked.current;
    try {
      const v = await getNflBracket(token);
      if (mine !== asked.current) return;
      setView(v); setFailed(null);
    } catch (e) {
      if (mine !== asked.current) return;
      const m = e instanceof Error ? e.message : String(e);
      if (/^404\b/.test(m)) off.current();
      else if (!quiet) setFailed(m);
    }
  }, [token]);
  useEffect(() => { void load(false); }, [load]);
  // Reopen a closed tab at the right moment: the close and the results both move on their own.
  useEffect(() => {
    const go = () => { if (!document.hidden) void load(true); };
    const t = setInterval(go, REFRESH_MS);
    document.addEventListener('visibilitychange', go);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', go); };
  }, [load]);

  const main = view?.bracket ?? null; const second = view?.secondChance ?? null;
  // Which to show first: Second Chance while it takes picks, else the bracket.
  const shown = tab === 'second' && second ? second : tab === 'main' || !second ? main : second.status === 'open' || main?.status !== 'open' ? second : main;
  const sub = shown?.kind === 'second'
    ? 'Missed the first bracket, or want another go? Pick the last 7 games, from the Divisional round to the Big Game. It’s free.'
    : 'Pick all 13 playoff games, from the Wild Card round to the Big Game. It’s free.';
  return (
    <div className="pubhome play brk">
      <main className="pubhome-main">
        <div className="brk-back"><BackLink fallbackHref="/play" fallbackLabel="Play" className="link-btn" /></div>
        <header className="play-head">
          <h1 className="play-title">Playoff Bracket Challenge</h1>
          <p className="pubhome-hero-sub">{sub}</p>
          {shown && shown.status === 'open' && <p className="brk-win">{awardsLine(shown.awards)}</p>}
        </header>
        {!view && !failed && <p className="pubhome-muted" aria-live="polite">Loading the bracket…</p>}
        {!view && failed && (
          <div className="brk-stand"><p className="error" role="alert">{fanError(failed)}</p>
            <button type="button" className="pubhome-btn-ghost" onClick={() => void load(false)}>Try again</button></div>
        )}
        {view && !main && <div className="brk-stand"><h2>Coming soon</h2><p>{view.message}</p></div>}
        {main && second && (
          <div className="brk-tabs brk-kinds" role="tablist" aria-label="Which bracket">
            <button type="button" role="tab" aria-selected={shown === main} onClick={() => setTab('main')}>
              Bracket<small>{stateWord(main)}</small>
            </button>
            <button type="button" role="tab" aria-selected={shown === second} onClick={() => setTab('second')}>
              Second Chance<small>{stateWord(second)}</small>
            </button>
          </div>
        )}
        {shown && <OneBracket key={shown.id} b={shown} token={token} onView={setView} reload={() => load(true)} />}
      </main>
    </div>
  );
}

const stateWord = (b: NflBracket) => (b.status === 'open' ? (b.me ? 'Picked' : 'Open') : b.status === 'final' ? 'Final' : 'Playing');

function OneBracket({ b, token, onView, reload }: { b: NflBracket; token: string | null; onView: (v: NflBracketViewT) => void; reload: () => Promise<void> }) {
  const { runGated } = useAgeGate();
  const slots = useMemo(() => b.slots.map((s) => s.slot), [b.slots]);
  const rounds = b.rounds.map((r) => r.round);
  const first = rounds[0]; const last = rounds[rounds.length - 1];
  const info = (r: number) => b.rounds.find((x) => x.round === r)!;
  const draftKey = `${DRAFT_KEY}-${b.kind}`;
  const [picks, setPicks] = useState<Picks>({});
  const [total, setTotal] = useState('');
  const [round, setRound] = useState(first);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  // Start from the fan's saved bracket, else a draft kept while they joined.
  const me = b.me ?? null;
  const seeded = useRef<string | null>(null);
  useEffect(() => {
    if (seeded.current === `${b.id}:${me?.entryId ?? ''}`) return;
    seeded.current = `${b.id}:${me?.entryId ?? ''}`;
    if (me) { setPicks(picksFrom(me.picks)); setTotal(me.bigGameTotal === null ? '' : String(me.bigGameTotal)); return; }
    try {
      const d = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null');
      if (d && d.id === b.id) { setPicks(prune(b.teams, d.picks ?? {}, slots)); setTotal(d.total ?? ''); }
    } catch { /* a bad draft is just no draft */ }
  }, [b, me, slots, draftKey]);
  useEffect(() => {
    if (me || !pickedCount(picks, slots)) return;
    try { sessionStorage.setItem(draftKey, JSON.stringify({ id: b.id, picks, total })); } catch { /* private mode */ }
  }, [b.id, me, picks, total, slots, draftKey]);

  const picking = b.status === 'open' && (!me || editing);
  const tbValue = /^\d{1,3}$/.test(total) && Number(total) <= 200 ? Number(total) : null;
  const needsTotal = b.tiebreaker && tbValue === null;
  const ready = complete(picks, slots) && !needsTotal;

  function choose(slot: number, teamId: string) {
    setPicks((p) => prune(b.teams, { ...p, [slot]: teamId }, slots));
    setError(null); setSaved(false);
  }

  async function save() {
    if (!token || !ready || busy) return;
    setBusy(true); setError(null);
    try {
      const v = await runGated(() => saveNflBracket(token, b.id, {
        picks: Object.entries(picks).map(([slot, teamId]) => ({ slot: Number(slot), teamId })), ...(b.tiebreaker ? { bigGameTotal: tbValue! } : {}),
      }));
      onView(v); setEditing(false); setSaved(true);
      try { sessionStorage.removeItem(draftKey); } catch { /* fine */ }
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (!(e instanceof AgeGateDeclinedError)) setError(e instanceof Error ? e.message : String(e));
      await reload();
    }
    setBusy(false);
  }

  return (
    <>
      <Standing b={b} saved={saved} editing={editing} onEdit={b.status === 'open' && me ? () => { setEditing((x) => !x); setRound(first); setSaved(false); if (editing) { setPicks(picksFrom(me.picks)); setTotal(me.bigGameTotal === null ? '' : String(me.bigGameTotal)); } } : null} />
      {me && !picking && token && <ShareButton b={b} entryId={me.entryId} token={token} />}
      {picking && (
        <Picker b={b} slots={slots} picks={picks} round={round} setRound={setRound} onChoose={choose} total={total} setTotal={(v) => { setTotal(v); setSaved(false); }} />
      )}
      {picking && (
        <div className="brk-bar" role="region" aria-label="Your bracket">
          {error && <p className="error" role="alert">{fanError(error)}</p>}
          <p className="brk-bar__count" aria-live="polite">{pickedCount(picks, slots)} of {slots.length} picked{complete(picks, slots) && needsTotal ? ' · add the tiebreaker' : ''}</p>
          {round < last && slotsIn(round, slots).every((s) => picks[s])
            ? <button type="button" className="pubhome-btn-primary-lg" onClick={() => { setRound(round + 1); window.scrollTo({ top: 0 }); }}>Next: {info(round + 1).name}</button>
            : round === last && ready
              ? (token
                ? <button type="button" className="pubhome-btn-primary-lg" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : me ? 'Save changes' : 'Save my bracket'}</button>
                : <Link href={joinHref('/bracket')} className="pubhome-btn-primary-lg">Join free to save it</Link>)
              : <button type="button" className="pubhome-btn-primary-lg" disabled>{round === last && complete(picks, slots) ? 'Add your tiebreaker' : `Pick every ${info(round).name} game`}</button>}
        </div>
      )}
      {me && !picking && <MyResults b={b} me={me} />}
      {b.closed && <Board b={b} token={token} />}
      {b.closed && <RealGames b={b} />}
      <Rules b={b} />
    </>
  );
}

// ---- where the fan stands ----------------------------------------------------------------
function Standing({ b, saved, editing, onEdit }: { b: NflBracket; saved: boolean; editing: boolean; onEdit: (() => void) | null }) {
  const me = b.me;
  const team = (id: string | undefined) => b.teams.find((t) => t.teamId === id);
  const champ = team(me?.picks[BIG_GAME]);
  let head: string; let lines: string[]; let tone = ''; let won: number | null = null;
  if (b.status === 'open') {
    if (!me) { head = 'Make your picks'; lines = [`Picks close at the first ${b.kind === 'second' ? 'Divisional ' : ''}kickoff, ${when(b.closesAt)}.`, `${num(b.entries)} ${b.entries === 1 ? 'fan has' : 'fans have'} made a bracket.`]; }
    else if (editing) { head = 'Changing your bracket'; lines = ['Nothing changes until you save.']; }
    else {
      tone = ' brk-stand--in';
      head = saved ? 'Your bracket is in' : 'Your bracket';
      lines = [champ ? `You have the ${champ.name} winning the Big Game.` : '', `You can change it until ${when(b.closesAt)}.`].filter(Boolean);
    }
  } else if (!me) {
    head = b.status === 'final' ? 'The bracket is over' : 'Picks are closed';
    lines = [b.status === 'final' ? 'See how everyone did below.' : 'The playoffs are on. See how everyone is doing below.'];
  } else {
    const alive = me.maxPoints !== null && me.score !== null && me.maxPoints > me.score;
    head = `Bracket score: ${num(me.score ?? 0)}`;
    won = b.status === 'final' ? me.won ?? 0 : null;
    lines = [
      b.status === 'final' || me.maxPoints === null ? '' : alive ? `It can still reach ${num(me.maxPoints!)}.` : 'It can’t go any higher.',
      b.status === 'final' ? '' : `Points are won by the top brackets, and added about ${b.payAfterHours === 24 ? 'a day' : `${b.payAfterHours} hours`} after the Big Game.`,
      champ ? `Your Big Game pick: ${champ.name}${me.results[BIG_GAME] === 'out' ? ' (out)' : ''}.` : '',
    ].filter(Boolean);
    tone = won ? ' brk-stand--won' : '';
  }
  return (
    <section className={`brk-stand${tone}`} aria-live="polite">
      {won !== null && won > 0 && <p className="brk-stand__won"><b>You won {num(won)} points</b></p>}
      <h2>{head}</h2>
      {won === 0 && <p>No points won this time.</p>}
      {lines.map((l) => <p key={l}>{l}</p>)}
      {onEdit && <button type="button" className="pubhome-btn-ghost" onClick={onEdit}>{editing ? 'Keep my bracket' : 'Change my picks'}</button>}
    </section>
  );
}

// ---- picking: one round per screen ---------------------------------------------------------
function Picker({ b, slots, picks, round, setRound, onChoose, total, setTotal }: {
  b: NflBracket; slots: number[]; picks: Picks; round: number; setRound: (r: number) => void; onChoose: (slot: number, teamId: string) => void; total: string; setTotal: (v: string) => void;
}) {
  const pairs = useMemo(() => matchups(b.teams, picks, slots), [b.teams, picks, slots]);
  const byId = useMemo(() => new Map(b.teams.map((t) => [t.teamId, t])), [b.teams]);
  const done = (r: number) => slotsIn(r, slots).every((s) => picks[s]);
  const canOpen = (r: number) => b.rounds.filter((x) => x.round < r).every((x) => done(x.round));
  const info = b.rounds.find((x) => x.round === round)!;
  const topSeeds = b.teams.filter((t) => t.seed === 1);
  const regions = round === 4 ? [null] : (['AFC', 'NFC'] as const);
  return (
    <section className="brk-pick" aria-labelledby="brk-round">
      <nav className="brk-steps" aria-label="Rounds">
        {b.rounds.map((r) => (
          <button key={r.round} type="button" aria-current={r.round === round ? 'step' : undefined} disabled={!canOpen(r.round)}
            className={done(r.round) ? 'is-done' : ''} onClick={() => setRound(r.round)}>
            <span>{r.round === 3 ? 'Conference' : r.name}</span>
            <small>{slotsIn(r.round, slots).filter((s) => picks[s]).length}/{slotsIn(r.round, slots).length}</small>
          </button>
        ))}
      </nav>
      <h2 id="brk-round" className="pubhome-section-title">{info.name} <span className="brk-pts">{round === 4 ? 'adds' : 'each adds'} {info.points} to your score</span></h2>
      {round === 1 && <p className="brk-note">Top seeds rest this round: {topSeeds.map((t) => `${t.name} (${t.region})`).join(' and ')}.</p>}
      {round === 2 && <p className="brk-note">{b.kind === 'second' ? 'These are the real Divisional games: the 8 teams still in.' : 'The top seed plays the lowest seed left, from your own picks.'}</p>}
      {regions.map((region) => (
        <div key={region ?? 'big'} className="brk-region">
          {region && <h3>{region}</h3>}
          <ul>
            {slotsIn(round, slots).filter((s) => (region ? b.slots.find((x) => x.slot === s)?.region === region : true)).map((slot) => {
              const [a, c] = pairs.get(slot)!;
              return (
                <li key={slot} className="brk-game">
                  <TeamButton team={a ? byId.get(a) : undefined} on={!!a && picks[slot] === a} onPick={() => a && onChoose(slot, a)} />
                  <span className="brk-vs">v</span>
                  <TeamButton team={c ? byId.get(c) : undefined} on={!!c && picks[slot] === c} onPick={() => c && onChoose(slot, c)} />
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {round === 4 && b.tiebreaker && (
        <label className="brk-tb">
          <span><b>Tiebreaker</b> How many points will both teams score in the Big Game, together?</span>
          <input type="text" inputMode="numeric" pattern="[0-9]*" maxLength={3} placeholder="e.g. 47" value={total}
            onChange={(e) => setTotal(e.target.value.replace(/\D/g, '').slice(0, 3))} aria-describedby="brk-tb-help" />
          <small id="brk-tb-help">Closest to the real total wins a tie on score.</small>
        </label>
      )}
    </section>
  );
}

// The team's own colour for the bar on its button. Every bar has a thin light edge (globals.css,
// button.brk-team::before), so a colour as dark as the navy, like the Patriots', still shows.
function barColor(c: string | null): string | undefined {
  return c && /^#?[0-9a-fA-F]{6}$/.test(c) ? `#${c.replace('#', '')}` : undefined;
}

function TeamButton({ team, on, onPick }: { team: NflBracketTeam | undefined; on: boolean; onPick: () => void }) {
  if (!team) return <span className="brk-team brk-team--tbd">Pick the earlier game first</span>;
  return (
    <button type="button" className="brk-team" aria-pressed={on} onClick={onPick} style={{ ['--team' as string]: barColor(team.color) }}>
      <small>{team.region} {team.seed}</small>
      <span>{team.shortName}</span>
    </button>
  );
}

// ---- after saving: the share picture --------------------------------------------------------
function ShareButton({ b, entryId, token }: { b: NflBracket; entryId: string; token: string }) {
  const [busy, setBusy] = useState(false); const [note, setNote] = useState<string | null>(null);
  const go = async () => {
    setBusy(true); setNote(null);
    try {
      const { svg, filename } = await getNflBracketCard(token, b.id, entryId);
      const done = await sharePicture(await svgToPng(svg), filename, `My ${b.seasonLabel} bracket. Make yours: sharpfoxx.com/bracket`);
      if (done === 'downloaded') setNote('Saved to your downloads.');
    } catch (e) { setNote(fanError(e instanceof Error ? e.message : String(e))); }
    setBusy(false);
  };
  return (
    <div className="brk-share">
      <button type="button" className="pubhome-btn-ghost" disabled={busy} onClick={() => void go()}>{busy ? 'Making your picture…' : 'Share my bracket'}</button>
      {note && <p className="brk-fine" role="status">{note}</p>}
    </div>
  );
}

// ---- after the close ---------------------------------------------------------------------------
const MARK: Record<NflPickResult, string> = { right: 'Right', wrong: 'Wrong', out: 'Out', waiting: '' };
function PickList({ b, entry }: { b: NflBracket; entry: NflBracketMe }) {
  const byId = new Map(b.teams.map((t) => [t.teamId, t]));
  return (
    <ul className="brk-rows">
      {b.rounds.map((r) => slotsIn(r.round, b.slots.map((s) => s.slot)).map((slot) => {
        const t = byId.get(entry.picks[slot]); const res = entry.results[slot] ?? 'waiting';
        return (
          <li key={slot}>
            <span><b>{t ? `${t.name}` : '—'}</b><span>{r.name}{r.round < 4 ? `, ${b.slots.find((s) => s.slot === slot)?.region}` : ''} · adds {r.points}</span></span>
            <span className={`brk-mark brk-mark--${res}`}>{MARK[res] || (b.closed ? 'Waiting' : '')}</span>
          </li>
        );
      }))}
    </ul>
  );
}

function MyResults({ b, me }: { b: NflBracket; me: NflBracketMe }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="pubhome-section" aria-labelledby="brk-mine">
      <h2 id="brk-mine" className="pubhome-section-title">Your picks</h2>
      {open ? <PickList b={b} entry={me} /> : <button type="button" className="pubhome-btn-ghost" onClick={() => setOpen(true)}>Show all {b.slots.length}</button>}
      {me.bigGameTotal !== null && <p className="brk-fine">Your tiebreaker: {me.bigGameTotal} points in the Big Game.</p>}
    </section>
  );
}

function Board({ b, token }: { b: NflBracket; token: string | null }) {
  const [group, setGroup] = useState<string | null>(null);
  const [s, setS] = useState<NflBracketStandings | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [seeing, setSeeing] = useState<NflBracketMe | null>(null);
  useEffect(() => {
    let live = true; let timer: ReturnType<typeof setTimeout> | undefined;
    const load = (tries: number) => getNflBracketStandings(token, b.id, { group: group ?? undefined }).then((x) => {
      if (!live) return;
      setS(x); setErr(null);
      const soon = lookAgainMs([x], tries);
      if (soon !== null) timer = setTimeout(() => void load(tries + 1), soon);
    }, (e) => { if (live) setErr(e instanceof Error ? e.message : String(e)); });
    void load(0);
    return () => { live = false; clearTimeout(timer); };
  }, [token, b.id, group, b.games]);
  const name = (id: string | null) => b.teams.find((t) => t.teamId === id)?.shortName ?? '—';
  return (
    <section className="pubhome-section" aria-labelledby="brk-board">
      <h2 id="brk-board" className="pubhome-section-title">{b.status === 'final' ? 'Final standings' : 'Standings'}</h2>
      {b.groups.length > 0 && (
        <div className="brk-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={group === null} onClick={() => setGroup(null)}>Everyone</button>
          {b.groups.map((g) => <button key={g.id} type="button" role="tab" aria-selected={group === g.id} onClick={() => setGroup(g.id)}>{g.name}</button>)}
        </div>
      )}
      {err && <p className="error" role="alert">{fanError(err)}</p>}
      {s && (
        <>
          {s.updatedAt !== null && <p className="brk-count"><b>{num(s.entries)}</b> {s.entries === 1 ? 'bracket' : 'brackets'}</p>}
          {standingsTime(s) && <p className="brk-fine" role="status">{standingsTime(s)}</p>}
          {s.rows.length > 0 && <p className="brk-board__head" aria-hidden="true">Bracket score</p>}
          <ol className="brk-board">
            {s.rows.map((r) => (
              <li key={r.entryId} className={r.isMe ? 'is-me' : ''}>
                <span className="brk-board__place" aria-label={placeSentence(r)}>{placeWord(r)}</span>
                <button type="button" className="brk-board__who" onClick={() => getNflBracketEntry(token, b.id, r.entryId).then(setSeeing, () => undefined)}>
                  <b>{r.displayName}{r.isMe ? ' (you)' : ''}<BadgeMarks badges={r.badges} /></b>
                  <span>Big Game: {name(r.champion)}{b.status !== 'final' ? (r.canStillWin ? ` · can reach ${num(r.maxPoints)}` : ' · can’t catch the leader') : ''}</span>
                  {r.won ? <span className="brk-board__won">Won {num(r.won)} points</span> : null}
                </button>
                <span className="brk-board__pts">{num(r.score)}</span>
              </li>
            ))}
          </ol>
          {s.me && !s.rows.some((r) => r.isMe) && <p className="brk-fine">You: {placeSentence(s.me)}, bracket score {num(s.me.score)}.{s.me.won ? ` You won ${num(s.me.won)} points.` : ''}</p>}
        </>
      )}
      {seeing && (
        <div className="brk-seeing" role="dialog" aria-label={`${seeing.displayName}’s bracket`}>
          <div className="brk-seeing__head"><h3>{seeing.displayName}&rsquo;s bracket</h3><button type="button" className="pubhome-btn-ghost" onClick={() => setSeeing(null)}>Close</button></div>
          <PickList b={b} entry={seeing} />
        </div>
      )}
    </section>
  );
}

function RealGames({ b }: { b: NflBracket }) {
  const byId = new Map(b.teams.map((t) => [t.teamId, t]));
  const played = b.games.filter((g) => g.teams[0] && g.teams[1]);
  return (
    <section className="pubhome-section" aria-labelledby="brk-real">
      <h2 id="brk-real" className="pubhome-section-title">The real games</h2>
      <ul className="brk-rows">
        {played.map((g) => {
          const [a, c] = g.teams.map((id) => byId.get(id!)!);
          const aHome = g.homeTeamId === a.teamId;
          const sa = aHome ? g.homeScore : g.awayScore; const sc = aHome ? g.awayScore : g.homeScore;
          return (
            <li key={g.slot}>
              <span><b>{a.shortName} v {c.shortName}</b><span>{b.rounds.find((r) => r.round === g.round)?.name}{g.kickoff && !g.winner ? ` · ${when(g.kickoff)}` : ''}{g.decidedBy === 'admin' ? ' · not played; winner set by the league' : ''}</span></span>
              <span className="brk-mark">{g.winner ? `${byId.get(g.winner)!.shortName}${sa !== null && sc !== null && g.decidedBy === 'score' ? ` ${Math.max(sa, sc)}–${Math.min(sa, sc)}` : ''}` : g.status === 'live' ? 'Playing' : ''}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Rules({ b }: { b: NflBracket }) {
  const pts = (r: number) => b.rounds.find((x) => x.round === r)?.points;
  const second = b.kind === 'second';
  return (
    <section className="pubhome-section brk-rules" aria-labelledby="brk-rules">
      <h2 id="brk-rules" className="pubhome-section-title">How it works</h2>
      <h3>Picking</h3>
      <ul>
        {second ? <>
          <li>Pick a winner for the last 7 games: 4 Divisional, 2 Conference Championships and the Big Game.</li>
          <li>It opens when the last Wild Card game is final, with the 8 teams still in, and closes at the first Divisional kickoff. You can change your picks until then.</li>
          <li>Anyone can play, whether or not you made the first bracket. It has its own standings.</li>
        </> : <>
          <li>Pick a winner for all 13 games: 6 Wild Card games, 4 Divisional, 2 Conference Championships and the Big Game.</li>
          <li>Each conference&rsquo;s top seed rests the first round. After it, the top seed plays the lowest seed left, so your later games follow from your own picks.</li>
          <li>Picks close at the first kickoff. You can change them until then.</li>
          <li>Missed it? Second Chance opens after the Wild Card round, for the last 7 games.</li>
        </>}
        <li>One bracket per fan. It also counts in any private group you join.</li>
        <li>Nobody can see anyone else&rsquo;s picks until picks close.</li>
      </ul>
      <h3>Your bracket score</h3>
      <ul>
        <li>A right pick adds {second ? '' : `${pts(1)} in the Wild Card round, `}{pts(2)} in the Divisional round, {pts(3)} in the Conference Championships and {pts(4)} in the Big Game. A perfect bracket scores {num(b.maxPoints)}.</li>
        <li>A pick counts when your team wins its game that round, whoever it plays.</li>
        <li>The score decides the standings.</li>
      </ul>
      <h3>Points you can win</h3>
      <ul>
        {awardRules(b.awards).map((l) => <li key={l}>{l}</li>)}
        <li>Points are added about {b.payAfterHours === 24 ? 'a day' : `${b.payAfterHours} hours`} after the Big Game, once, in case a score is corrected.</li>
        <li>Free to play. Points have no cash value. 18 or older.</li>
      </ul>
      <h3>Ties</h3>
      <ul>
        {!b.tiebreaker ? <li>There&rsquo;s no tiebreaker. Fans with the same score are tied and share the place.</li> : <>
        <li>Same score? The fan whose Big Game guess is closest to the real total points (both teams together) goes ahead.</li>
        <li>Still level? The bracket saved first wins. We use the time you last changed your picks or your guess, so saving again without a change keeps your time.</li>
        <li>Every place goes to one fan. Nothing is shared.</li>
        </>}
      </ul>
    </section>
  );
}
