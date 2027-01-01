'use client';

// NFL PLAYOFF BRACKET CHALLENGE, the whole game on one page: where the fan stands, the 13 picks
// one round at a time, the Big Game tiebreaker, the share picture, and once picks close the
// results, what the fan can still win and the board. Used by /bracket and by /contests/<id>
// for an NFL bracket.
//
// PICKING IS BUILT FOR A THUMB: one round per screen, two big buttons per game, and the next
// round fills from the fan's own picks (bracket-logic.ts, the NFL's reseeding). Changing a Wild
// Card pick drops only the later picks it knocks out. One save sends all 13 and the
// tiebreaker; the first save enters the fan. Signed out, the picks wait in this tab
// (sessionStorage) while the fan joins, and are here when they come back.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  etDateTime, getNflBracket, getNflBracketCard, getNflBracketEntry, getNflBracketStandings, NflBracket, NflBracketMe,
  NflBracketStandings, NflBracketTeam, NflPickResult, saveNflBracket,
} from '../api';
import { AgeGateDeclinedError, useAgeGate } from '../age-gate';
import { useAuth } from '../auth-context';
import { BackLink } from '../back-link';
import { fanError } from '../fan-error';
import { joinHref } from '../safe-next';
import { BIG_GAME, Picks, ROUND_OF, complete, matchups, pickedCount, prune, slotsIn } from './bracket-logic';
import { sharePicture, svgToPng } from './share-card';

const DRAFT_KEY = 'sf-nfl-bracket-draft';
const REFRESH_MS = 60_000;
const num = (n: number) => n.toLocaleString('en-US');
const when = (iso: string | null) => (iso ? etDateTime(iso, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true }) : '');
const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 >= 11 && n % 100 <= 13 ? 0 : Math.min(n % 10, 4) % 4] ?? 'th'}`;
const picksFrom = (m: Record<string, string>): Picks => Object.fromEntries(Object.entries(m).map(([k, v]) => [Number(k), v]));

export function NflBracketView({ onOff }: { onOff: () => void }) {
  const { token } = useAuth();
  const { runGated } = useAgeGate();
  const [b, setB] = useState<NflBracket | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [picks, setPicks] = useState<Picks>({});
  const [total, setTotal] = useState('');
  const [round, setRound] = useState(1);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const off = useRef(onOff); off.current = onOff;
  const asked = useRef(0);

  const load = useCallback(async (quiet: boolean) => {
    const mine = ++asked.current;
    try {
      const v = await getNflBracket(token);
      if (mine !== asked.current) return;
      setB(v.bracket); setMessage(v.message ?? null); setFailed(null);
    } catch (e) {
      if (mine !== asked.current) return;
      const m = e instanceof Error ? e.message : String(e);
      if (/^404\b/.test(m)) off.current();
      else if (!quiet) setFailed(m);
    }
  }, [token]);
  useEffect(() => { void load(false); }, [load]);

  // Start from the fan's saved bracket, else a draft kept while they joined.
  const me = b?.me ?? null;
  const seeded = useRef<string | null>(null);
  useEffect(() => {
    if (!b || seeded.current === `${b.id}:${me?.entryId ?? ''}`) return;
    seeded.current = `${b.id}:${me?.entryId ?? ''}`;
    if (me) { setPicks(picksFrom(me.picks)); setTotal(me.bigGameTotal === null ? '' : String(me.bigGameTotal)); return; }
    try {
      const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null');
      if (d && d.id === b.id) { setPicks(prune(b.teams, d.picks ?? {})); setTotal(d.total ?? ''); }
    } catch { /* a bad draft is just no draft */ }
  }, [b, me]);
  useEffect(() => {
    if (!b || me || !pickedCount(picks)) return;
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ id: b.id, picks, total })); } catch { /* private mode */ }
  }, [b, me, picks, total]);

  // Reopen a closed tab at the right moment: the close and the results both move on their own.
  useEffect(() => {
    const go = () => { if (!document.hidden) void load(true); };
    const t = setInterval(go, REFRESH_MS);
    document.addEventListener('visibilitychange', go);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', go); };
  }, [load]);

  const picking = !!b && b.status === 'open' && (!me || editing);
  const tbValue = /^\d{1,3}$/.test(total) && Number(total) <= 200 ? Number(total) : null;
  const ready = complete(picks) && tbValue !== null;

  function choose(slot: number, teamId: string) {
    if (!b) return;
    setPicks((p) => prune(b.teams, { ...p, [slot]: teamId }));
    setError(null); setSaved(false);
  }

  async function save() {
    if (!token || !b || !ready || busy) return;
    setBusy(true); setError(null);
    try {
      const v = await runGated(() => saveNflBracket(token, b.id, {
        picks: Object.entries(picks).map(([slot, teamId]) => ({ slot: Number(slot), teamId })), bigGameTotal: tbValue!,
      }));
      setB(v.bracket); setEditing(false); setSaved(true);
      try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* fine */ }
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (!(e instanceof AgeGateDeclinedError)) setError(e instanceof Error ? e.message : String(e));
      await load(true);
    }
    setBusy(false);
  }

  return (
    <div className="pubhome play brk">
      <main className="pubhome-main">
        <div className="brk-back"><BackLink fallbackHref="/play" fallbackLabel="Play" className="link-btn" /></div>
        <header className="play-head">
          <h1 className="play-title">NFL Playoff Bracket</h1>
          <p className="pubhome-hero-sub">Pick all 13 playoff games, from the Wild Card round to the Big Game. It&rsquo;s free.</p>
        </header>
        {!b && !failed && !message && <p className="pubhome-muted" aria-live="polite">Loading the bracket…</p>}
        {!b && failed && (
          <div className="brk-stand"><p className="error" role="alert">{fanError(failed)}</p>
            <button type="button" className="pubhome-btn-ghost" onClick={() => void load(false)}>Try again</button></div>
        )}
        {!b && message && <div className="brk-stand"><h2>Coming soon</h2><p>{message}</p></div>}
        {b && (
          <>
            <Standing b={b} saved={saved} editing={editing} onEdit={b.status === 'open' && me ? () => { setEditing((x) => !x); setRound(1); setSaved(false); if (editing) { setPicks(picksFrom(me.picks)); setTotal(me.bigGameTotal === null ? '' : String(me.bigGameTotal)); } } : null} />
            {me && !picking && token && <ShareButton b={b} entryId={me.entryId} token={token} />}
            {picking && (
              <Picker b={b} picks={picks} round={round} setRound={setRound} onChoose={choose} total={total} setTotal={(v) => { setTotal(v); setSaved(false); }} />
            )}
            {picking && (
              <div className="brk-bar" role="region" aria-label="Your bracket">
                {error && <p className="error" role="alert">{fanError(error)}</p>}
                <p className="brk-bar__count" aria-live="polite">{pickedCount(picks)} of 13 picked{complete(picks) && tbValue === null ? ' · add the tiebreaker' : ''}</p>
                {round < 4 && slotsIn(round).every((s) => picks[s])
                  ? <button type="button" className="pubhome-btn-primary-lg" onClick={() => { setRound(round + 1); window.scrollTo({ top: 0 }); }}>Next: {b.rounds[round].name}</button>
                  : round === 4 && ready
                    ? (token
                      ? <button type="button" className="pubhome-btn-primary-lg" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : me ? 'Save changes' : 'Save my bracket'}</button>
                      : <Link href={joinHref('/bracket')} className="pubhome-btn-primary-lg">Join free to save it</Link>)
                    : <button type="button" className="pubhome-btn-primary-lg" disabled>{round === 4 && complete(picks) ? 'Add your tiebreaker' : `Pick every ${b.rounds[round - 1].name} game`}</button>}
              </div>
            )}
            {me && !picking && <MyResults b={b} me={me} />}
            {b.closed && <Board b={b} token={token} />}
            {b.closed && <RealGames b={b} />}
            <Rules b={b} />
          </>
        )}
      </main>
    </div>
  );
}

// ---- where the fan stands ----------------------------------------------------------------
function Standing({ b, saved, editing, onEdit }: { b: NflBracket; saved: boolean; editing: boolean; onEdit: (() => void) | null }) {
  const me = b.me;
  const team = (id: string | undefined) => b.teams.find((t) => t.teamId === id);
  const champ = team(me?.picks[BIG_GAME]);
  let head: string; let lines: string[]; let tone = '';
  if (b.status === 'open') {
    if (!me) { head = 'Make your picks'; lines = [`Picks close at the first kickoff, ${when(b.closesAt)}.`, `${num(b.entries)} ${b.entries === 1 ? 'fan has' : 'fans have'} made a bracket.`]; }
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
    head = `${num(me.score ?? 0)} points`;
    lines = [
      b.status === 'final' ? 'Final.' : alive ? `Up to ${num(me.maxPoints!)} still possible.` : 'Nothing more to win on this bracket.',
      champ ? `Your Big Game pick: ${champ.name}${me.results[BIG_GAME] === 'out' ? ' (out)' : ''}.` : '',
    ].filter(Boolean);
    tone = b.status === 'final' ? ' brk-stand--won' : '';
  }
  return (
    <section className={`brk-stand${tone}`} aria-live="polite">
      <h2>{head}</h2>
      {lines.map((l) => <p key={l}>{l}</p>)}
      {onEdit && <button type="button" className="pubhome-btn-ghost" onClick={onEdit}>{editing ? 'Keep my bracket' : 'Change my picks'}</button>}
    </section>
  );
}

// ---- picking: one round per screen ---------------------------------------------------------
function Picker({ b, picks, round, setRound, onChoose, total, setTotal }: {
  b: NflBracket; picks: Picks; round: number; setRound: (r: number) => void; onChoose: (slot: number, teamId: string) => void; total: string; setTotal: (v: string) => void;
}) {
  const pairs = useMemo(() => matchups(b.teams, picks), [b.teams, picks]);
  const byId = useMemo(() => new Map(b.teams.map((t) => [t.teamId, t])), [b.teams]);
  const done = (r: number) => slotsIn(r).every((s) => picks[s]);
  const canOpen = (r: number) => r === 1 || [1, 2, 3].slice(0, r - 1).every(done);
  const topSeeds = b.teams.filter((t) => t.seed === 1);
  const regions = round === 4 ? [null] : (['AFC', 'NFC'] as const);
  return (
    <section className="brk-pick" aria-labelledby="brk-round">
      <nav className="brk-steps" aria-label="Rounds">
        {b.rounds.map((r) => (
          <button key={r.round} type="button" aria-current={r.round === round ? 'step' : undefined} disabled={!canOpen(r.round)}
            className={done(r.round) ? 'is-done' : ''} onClick={() => setRound(r.round)}>
            <span>{r.round === 3 ? 'Conference' : r.name}</span>
            <small>{slotsIn(r.round).filter((s) => picks[s]).length}/{slotsIn(r.round).length}</small>
          </button>
        ))}
      </nav>
      <h2 id="brk-round" className="pubhome-section-title">{b.rounds[round - 1].name} <span className="brk-pts">{b.rounds[round - 1].points} points a pick</span></h2>
      {round === 1 && <p className="brk-note">Top seeds rest this round: {topSeeds.map((t) => `${t.name} (${t.region})`).join(' and ')}.</p>}
      {round === 2 && <p className="brk-note">The top seed plays the lowest seed left, from your own picks.</p>}
      {regions.map((region) => (
        <div key={region ?? 'big'} className="brk-region">
          {region && <h3>{region}</h3>}
          <ul>
            {slotsIn(round).filter((s) => (region ? b.slots.find((x) => x.slot === s)?.region === region : true)).map((slot) => {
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
      {round === 4 && (
        <label className="brk-tb">
          <span><b>Tiebreaker</b> How many points will both teams score in the Big Game, together?</span>
          <input type="text" inputMode="numeric" pattern="[0-9]*" maxLength={3} placeholder="e.g. 47" value={total}
            onChange={(e) => setTotal(e.target.value.replace(/\D/g, '').slice(0, 3))} aria-describedby="brk-tb-help" />
          <small id="brk-tb-help">Closest to the real total wins a tie on points.</small>
        </label>
      )}
    </section>
  );
}

// The team's colour for the bar on its button; one too dark to see on the navy shows light.
function barColor(c: string | null): string | undefined {
  if (!c || !/^#?[0-9a-fA-F]{6}$/.test(c)) return undefined;
  const hex = c.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 60 ? '#8fa3bf' : `#${hex}`;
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
      {b.rounds.map((r) => slotsIn(r.round).map((slot) => {
        const t = byId.get(entry.picks[slot]); const res = entry.results[slot] ?? 'waiting';
        return (
          <li key={slot}>
            <span><b>{t ? `${t.name}` : '—'}</b><span>{r.name}{r.round < 4 ? `, ${b.slots.find((s) => s.slot === slot)?.region}` : ''} · {r.points} points</span></span>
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
      {open ? <PickList b={b} entry={me} /> : <button type="button" className="pubhome-btn-ghost" onClick={() => setOpen(true)}>Show all 13</button>}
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
    let live = true;
    getNflBracketStandings(token, b.id, { group: group ?? undefined }).then((x) => live && setS(x), (e) => live && setErr(e instanceof Error ? e.message : String(e)));
    return () => { live = false; };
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
          <p className="brk-count"><b>{num(s.entries)}</b> {s.entries === 1 ? 'bracket' : 'brackets'}</p>
          <ol className="brk-board">
            {s.rows.map((r) => (
              <li key={r.entryId} className={r.isMe ? 'is-me' : ''}>
                <span className="brk-board__place">{r.place}</span>
                <button type="button" className="brk-board__who" onClick={() => getNflBracketEntry(token, b.id, r.entryId).then(setSeeing, () => undefined)}>
                  <b>{r.displayName}{r.isMe ? ' (you)' : ''}</b>
                  <span>Big Game: {name(r.champion)}{b.status !== 'final' ? (r.canStillWin ? ` · up to ${num(r.maxPoints)}` : ' · can’t catch the leader') : r.bonus ? ` · +${num(r.bonus)} bonus` : ''}</span>
                </button>
                <span className="brk-board__pts">{num(r.score)}</span>
              </li>
            ))}
          </ol>
          {s.me && !s.rows.some((r) => r.isMe) && <p className="brk-fine">You: {ordinal(s.me.place)} with {num(s.me.score)} points.</p>}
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
              <span><b>{a.shortName} v {c.shortName}</b><span>{b.rounds[g.round - 1].name}{g.kickoff && !g.winner ? ` · ${when(g.kickoff)}` : ''}{g.decidedBy === 'admin' ? ' · not played; winner set by the league' : ''}</span></span>
              <span className="brk-mark">{g.winner ? `${byId.get(g.winner)!.shortName}${sa !== null && sc !== null && g.decidedBy === 'score' ? ` ${Math.max(sa, sc)}–${Math.min(sa, sc)}` : ''}` : g.status === 'live' ? 'Playing' : ''}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Rules({ b }: { b: NflBracket }) {
  const [wc, div, conf, big] = b.rounds.map((r) => r.points);
  const bonus = b.placeBonus.filter((p) => p > 0);
  return (
    <section className="pubhome-section brk-rules" aria-labelledby="brk-rules">
      <h2 id="brk-rules" className="pubhome-section-title">How it works</h2>
      <h3>Picking</h3>
      <ul>
        <li>Pick a winner for all 13 games: 6 Wild Card games, 4 Divisional, 2 Conference Championships and the Big Game.</li>
        <li>Each conference&rsquo;s top seed rests the first round. After it, the top seed plays the lowest seed left, so your later games follow from your own picks.</li>
        <li>Picks close at the first kickoff. You can change them until then.</li>
        <li>One bracket per fan. It also counts in any private group you join.</li>
      </ul>
      <h3>Points</h3>
      <ul>
        <li>A right pick is worth {wc} in the Wild Card round, {div} in the Divisional round, {conf} in the Conference Championships and {big} in the Big Game. A perfect bracket is {num(b.maxPoints)}.</li>
        <li>A pick counts when your team wins its game that round, whoever it plays.</li>
        {bonus.length > 0 && <li>The top {bonus.length === 1 ? 'fan gets' : `${bonus.length} fans get`} extra points: {bonus.map((p, i) => `${ordinal(i + 1)} ${num(p)}`).join(', ')}. A tie on points goes to whoever is closest to the Big Game&rsquo;s real total points. Fans still level share the extra points.</li>}
        <li>Your points are added about {b.payAfterHours === 24 ? 'a day' : `${b.payAfterHours} hours`} after the Big Game, once, in case a score is corrected.</li>
        <li>Free to play. Points have no cash value. 18 or older.</li>
      </ul>
    </section>
  );
}
