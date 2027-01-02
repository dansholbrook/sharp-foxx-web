'use client';

// WEEKLY SURVIVOR, the whole game on one page: where the fan stands, this week's games to
// pick from, the teams they have used, who is still in, last week's results and the rules.
// Used by /survivor and by /contests/<id> for a weekly run (where notifications link).
//
// EVERYTHING SHOWN COMES FROM ONE READ (GET /contests/survivor/weekly). The server decides
// what may still be picked; this page also stops offering a game once its tip-off passes,
// so an open tab can't show a button that only fails.
//
// JOINING IS THE FIRST PICK: a fan who is not in yet chooses a team, and one button joins
// and picks. Signed out, the same button goes to sign-up and comes back here.
import { BadgeMarks } from '../badges';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  enterContest, etDateKey, etDateTime, getWeeklySurvivor, submitSurvivorPick, WeeklyGame, WeeklyRun, WeeklySide, WeeklySurvivor, withdrawContest,
} from '../api';
import { beingAdded, lookAgainMs } from '../bracket/standings-time';
import { AgeGateDeclinedError, useAgeGate } from '../age-gate';
import { useAuth } from '../auth-context';
import { BackLink } from '../back-link';
import { fanError } from '../fan-error';
import { joinHref } from '../safe-next';
import { fans, monthDay, nextWords, num, pickWords, tipWords } from './survivor-words';

const REFRESH_MS = 60_000;
interface Choice { eventId: string; teamId: string; team: string; opponent: string; at: string }

export function WeeklySurvivorView({ run: runId, onOff }: { run?: string; onOff: () => void }) {
  const { token } = useAuth();
  const { runGated } = useAgeGate();
  const [view, setView] = useState<WeeklySurvivor | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [choice, setChoice] = useState<Choice | null>(null);
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const off = useRef(onOff); off.current = onOff;
  const asked = useRef(0);

  // Only the newest answer counts: a slow refresh must not paint over a pick just made.
  const load = useCallback(async (quiet: boolean) => {
    const mine = ++asked.current;
    try {
      const v = await getWeeklySurvivor(token, runId);
      if (mine !== asked.current) return;
      setView(v); setFailed(null); setNow(Date.now());
    } catch (e) {
      if (mine !== asked.current) return;
      const m = e instanceof Error ? e.message : String(e);
      if (/^404\b/.test(m)) off.current();
      else if (!quiet) setFailed(m);
    }
  }, [token, runId]);
  useEffect(() => { void load(false); }, [load]);

  const playing = view?.run?.state === 'playing';
  useEffect(() => {
    const go = () => { if (!document.hidden) { setNow(Date.now()); if (playing) void load(true); } };
    const timer = setInterval(go, REFRESH_MS);
    document.addEventListener('visibilitychange', go);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', go); };
  }, [playing, load]);

  const run = view?.run ?? null;
  const me = run?.me ?? null;
  // A result is in and the standings are being redone: look again in a few seconds, for a minute at most.
  const tries = useRef(0);
  useEffect(() => {
    if (!run?.updating) { tries.current = 0; return; }
    const ms = lookAgainMs([{ closed: true, updatedAt: run.updatedAt, updating: true }], tries.current);
    if (ms === null) return;
    const timer = setTimeout(() => { tries.current += 1; void load(true); }, ms);
    return () => clearTimeout(timer);
  }, [view, run?.updating, run?.updatedAt, load]);
  const canPick = !!run && run.state === 'playing' && (me ? me.state === 'in' && !me.pick?.locked : run.entryOpen);
  const showGames = canPick && (!me?.pick || changing);
  const takes = (g: WeeklyGame) => g.open && Date.parse(g.scheduledAt) > now;
  // A chosen game that tips off while the fan is deciding is no longer a choice.
  const live = choice && run?.games.some((g) => g.eventId === choice.eventId && takes(g)) ? choice : null;

  async function save() {
    if (!token || !run || !live || busy) return;
    setBusy(true); setError(null);
    try {
      if (!me) await runGated(() => enterContest(token, run.contestId));
      await runGated(() => submitSurvivorPick(token, run.contestId, { round: run.week, eventId: live.eventId, teamId: live.teamId }));
      setChoice(null); setChanging(false);
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (!(e instanceof AgeGateDeclinedError)) setError(e instanceof Error ? e.message : String(e));
    }
    // Also after a failure: joining may have worked when the pick did not.
    await load(true);
    setBusy(false);
  }

  return (
    <div className="pubhome play surv">
      <main className="pubhome-main">
        <div className="surv-back"><BackLink fallbackHref="/play" fallbackLabel="Play" className="link-btn" /></div>
        <header className="play-head">
          <h1 className="play-title">Survivor</h1>
          <p className="pubhome-hero-sub">Men&rsquo;s college basketball. Pick one team to win each week, and be the last fan left.</p>
        </header>
        {!view && !failed && <p className="pubhome-muted" aria-live="polite">Loading Survivor…</p>}
        {!view && failed && (
          <div className="surv-stand"><p className="error" role="alert">{fanError(failed)}</p>
            <button type="button" className="pubhome-btn-ghost" onClick={() => void load(false)}>Try again</button></div>
        )}
        {view && (
          <>
            <Standing view={view} changing={changing} onChange={canPick && me?.pick ? () => { setChanging((c) => !c); setChoice(null); setError(null); } : null} />
            {showGames && run && <Games run={run} takes={takes} choice={live} onChoose={(c) => { setChoice(c); setError(null); }} />}
            {showGames && (live || error) && (
              <div className="surv-bar" role="region" aria-label="Your choice">
                {error && <p className="error" role="alert">{fanError(error)}</p>}
                {live && (token
                  ? <button type="button" className="pubhome-btn-primary-lg" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : me ? `Pick ${live.team}` : `Join and pick ${live.team}`}</button>
                  : <Link href={joinHref('/survivor')} className="pubhome-btn-primary-lg">Join free to pick {live.team}</Link>)}
                {live && <p>to beat {live.opponent}, {tipWords(live.at)}</p>}
              </div>
            )}
            {me && me.history.length > 0 && <UsedTeams run={run!} />}
            {run && run.entrants > 0 && <StillIn run={run} />}
            {run?.lastWeek && run.entrants > 0 && <LastWeek run={run} />}
            <Rules view={view} />
            {run && me?.state === 'in' && run.entryOpen && !me.pick?.locked && token && <Leave token={token} id={run.contestId} onLeft={() => { setChanging(false); void load(true); }} />}
            {view.previous && <p className="surv-prev"><Link href={`/contests/${view.previous.contestId}`} className="pubhome-inline-link">See the one that started {monthDay(view.previous.startsOn)}</Link></p>}
          </>
        )}
      </main>
    </div>
  );
}

// ---- where the fan stands: one heading, one or two plain lines ----------------------
function Standing({ view, changing, onChange }: { view: WeeklySurvivor; changing: boolean; onChange: (() => void) | null }) {
  const { run, rules } = view; const me = run?.me ?? null;
  const next = nextWords(view.nextStart);
  let tone = ''; let head: string; let lines: string[];
  if (!run) {
    head = view.nextStart ? `Starts Monday, ${monthDay(view.nextStart.date)}` : 'Back next season';
    lines = view.nextStart ? ['Come back that morning to pick your first team. It’s free.'] : ['This season’s Survivor is over.'];
  } else if (me?.state === 'out') {
    tone = ' surv-stand--out';
    const p = me.history.find((x) => x.week === me.outWeek);
    head = 'You’re out';
    lines = [me.outReason === 'missed' || !p ? `You had no pick in week ${me.outWeek}.` : `${p.team} ${pickWords(p)} in week ${me.outWeek}.`, next];
  } else if (me?.state === 'won') {
    tone = ' surv-stand--won';
    const split = run.fans.length;
    head = split > 1 ? 'You made it to the end' : 'You won Survivor';
    lines = [split > 1 ? `You and ${fans(split - 1)} split the ${num(rules.points)} points.` : 'You’re the last fan left.',
      me.points ? `${num(me.points)} points added.` : 'Your points arrive about a day after the last game, in case a score is corrected.', next];
  } else if (run.state !== 'playing') {
    head = 'This one is over';
    lines = [run.noWinner ? `Nobody made it through week ${rules.firstWinWeek}, so no points were given.` : run.fans.length === 1 ? `${run.fans[0].name} was the last fan left.` : `${fans(run.fans.length)} finished together and split the points.`, next];
  } else if (!me) {
    if (run.entryOpen) {
      head = 'Pick a team to join';
      lines = [`It’s free, and the winner gets ${num(rules.points)} points.${run.entryClosesAt ? ` You can join until ${tipWords(run.entryClosesAt)}.` : ''}`];
    } else { head = `Week ${run.week} is on`; lines = ['This one is closed to new fans.', next]; }
  } else if (me.pick) {
    head = `Your pick: ${me.pick.team}`;
    lines = [
      me.pick.outcome === 'won' ? `They ${pickWords(me.pick)}. You’re through week ${run.week}.`
        : me.pick.outcome === 'safe' ? 'That game isn’t being played this week. You stay in, and the team counts as used.'
          : `${pickWords(me.pick).replace(/^vs/, 'Week ' + run.week + ', vs')}.`,
      ...(me.pick.outcome === 'pending' ? [me.pick.locked ? 'The game has started, so your pick is locked.' : 'You can change it until tip-off.'] : []),
    ];
  } else if (me.needsPick) {
    head = `Pick your week ${run.week} team`;
    lines = [me.excused ? 'A corrected score put you back in. You missed some games, so you’re safe this week even without a pick.'
      : `No pick means you’re out.${run.lastTip ? ` The last game tips off ${tipWords(run.lastTip)}.` : ''}`];
  } else {
    head = me.excused ? 'You’re still in' : `No pick for week ${run.week}`;
    lines = [me.excused ? 'A corrected score put you back in. You pick again next week.' : 'Every game has started, so you’ll be out when the week ends.'];
  }
  return (
    <section className={`surv-stand${tone}`} aria-live="polite">
      <h2>{head}</h2>
      {lines.map((l) => <p key={l}>{l}</p>)}
      {onChange && <button type="button" className="pubhome-btn-ghost" aria-expanded={changing} onClick={onChange}>{changing ? 'Keep my pick' : 'Change my pick'}</button>}
    </section>
  );
}

// ---- this week's games, by day ----------------------------------------------------------
function Games({ run, takes, choice, onChoose }: { run: WeeklyRun; takes: (g: WeeklyGame) => boolean; choice: Choice | null; onChoose: (c: Choice) => void }) {
  const used = new Map((run.me?.history ?? []).filter((p) => p.week !== run.week).map((p) => [p.teamId, p.week]));
  const open = run.games.filter(takes);
  const days = [...new Set(open.map((g) => etDateKey(g.scheduledAt)))];
  const side = (g: WeeklyGame, s: WeeklySide, other: WeeklySide) => {
    const week = s.teamId ? used.get(s.teamId) : undefined;
    const current = run.me?.pick?.teamId === s.teamId && run.me?.pick?.eventId === g.eventId;
    const on = choice ? choice.teamId === s.teamId && choice.eventId === g.eventId : current;
    return (
      <button type="button" className="surv-team" aria-pressed={on} disabled={!s.teamId || week !== undefined || current}
        onClick={() => s.teamId && onChoose({ eventId: g.eventId, teamId: s.teamId, team: s.name, opponent: other.name, at: g.scheduledAt })}>
        <span className="surv-team__name">{s.rank !== null && <small aria-label={`Rated number ${s.rank}`}>{s.rank}</small>}{s.name}</span>
        {week !== undefined && <span className="surv-team__note">Used in week {week}</span>}
        {current && <span className="surv-team__note">Your pick now</span>}
      </button>
    );
  };
  return (
    <section className="pubhome-section" aria-labelledby="surv-games">
      <h2 id="surv-games" className="pubhome-section-title">Week {run.week} games</h2>
      {days.length === 0 && <p className="pubhome-muted">Every game this week has started.</p>}
      {days.map((d) => (
        <div key={d} className="surv-day">
          <h3>{etDateTime(open.find((g) => etDateKey(g.scheduledAt) === d)!.scheduledAt, { weekday: 'long', month: 'short', day: 'numeric' })}</h3>
          <ul>
            {open.filter((g) => etDateKey(g.scheduledAt) === d).map((g) => (
              <li key={g.eventId}>
                <span className="surv-time">{etDateTime(g.scheduledAt, { hour: 'numeric', minute: '2-digit', zone: true })}</span>
                <div className="surv-sides">{side(g, g.away, g.home)}<span className="surv-at">at</span>{side(g, g.home, g.away)}</div>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {days.length > 0 && <p className="surv-fine">The small number is the team&rsquo;s Massey rating among Division I teams, top 25 only.</p>}
    </section>
  );
}

const MARK = { won: 'Won', lost: 'Lost', safe: 'Not played', pending: 'Picked' } as const;
function UsedTeams({ run }: { run: WeeklyRun }) {
  return (
    <section className="pubhome-section" aria-labelledby="surv-used">
      <h2 id="surv-used" className="pubhome-section-title">Teams you&rsquo;ve used</h2>
      <ul className="surv-rows">
        {run.me!.history.map((p) => (
          <li key={p.week}>
            <span><b>{p.team}</b><span>Week {p.week}, {p.outcome === 'safe' ? 'game wasn’t played' : pickWords(p)}</span></span>
            <span className={`surv-mark surv-mark--${p.outcome}`}>{MARK[p.outcome]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const SHOWN = 12;
function StillIn({ run }: { run: WeeklyRun }) {
  const [all, setAll] = useState(false);
  const over = run.state !== 'playing';
  const rows = all ? run.fans : run.fans.slice(0, SHOWN);
  if (over && run.fans.length === 0) return null;
  return (
    <section className="pubhome-section" aria-labelledby="surv-in">
      <h2 id="surv-in" className="pubhome-section-title">{over ? 'Who won' : 'Who’s still in'}</h2>
      {!over && <p className="surv-count"><b>{num(run.stillIn)}</b> of {fans(run.entrants)}</p>}
      {run.updating && run.updatedAt && <p className="surv-fine" aria-live="polite">{beingAdded(run.updatedAt)}</p>}
      <ul className="surv-rows">
        {rows.map((f, i) => (
          <li key={i}>
            <span><b>{f.name}{f.me ? ' (you)' : ''}<BadgeMarks badges={f.badges} /></b></span>
            {!over && <span className="surv-mark">{f.team ?? (f.picked ? 'Pick is in' : 'No pick yet')}</span>}
          </li>
        ))}
      </ul>
      {!all && run.fans.length > SHOWN && <button type="button" className="pubhome-btn-ghost surv-more" onClick={() => setAll(true)}>Show more</button>}
      {all && run.stillIn > run.fans.length && !over && <p className="surv-fine">And {fans(run.stillIn - run.fans.length)} more.</p>}
      {!over && <p className="surv-fine">Teams show once every game this week has started.</p>}
    </section>
  );
}

function LastWeek({ run }: { run: WeeklyRun }) {
  const w = run.lastWeek!;
  return (
    <section className="pubhome-section" aria-labelledby="surv-last">
      <h2 id="surv-last" className="pubhome-section-title">Week {w.week} results</h2>
      <p className="surv-count"><b>{num(w.through)}</b> through, <b>{num(w.out)}</b> out</p>
      <ul className="surv-rows">
        {w.picks.map((p) => (
          <li key={`${p.team}${p.opponent}`}>
            <span><b>{p.team}</b><span>{p.outcome === 'safe' ? 'Game wasn’t played' : `${p.outcome === 'lost' ? 'Lost to' : 'Beat'} ${p.opponent ?? 'their opponent'}${p.teamScore !== null ? ` ${p.teamScore}–${p.opponentScore}` : ''}`}. Picked by {fans(p.fans)}.</span></span>
            <span className={`surv-mark surv-mark--${p.outcome}`}>{p.outcome === 'lost' ? 'Out' : 'Through'}</span>
          </li>
        ))}
        {w.noPick > 0 && <li><span><b>No pick</b><span>{fans(w.noPick)}</span></span><span className="surv-mark surv-mark--lost">Out</span></li>}
      </ul>
    </section>
  );
}

function Rules({ view }: { view: WeeklySurvivor }) {
  const r = view.rules; const w = r.firstWinWeek;
  const before = w === 3 ? 'the first two weeks' : `the first ${w - 1} weeks`;
  return (
    <section className="pubhome-section surv-rules" aria-labelledby="surv-rules">
      <h2 id="surv-rules" className="pubhome-section-title">How it works</h2>
      <h3>Each week</h3>
      <ul>
        <li>Pick one team to win. If they win, you&rsquo;re in next week. If they lose, you&rsquo;re out.</li>
        <li>You can use each team once.</li>
        <li>Your pick locks when that game tips off. You can change it until then.</li>
        <li>No pick that week means you&rsquo;re out.</li>
        <li>If your team&rsquo;s game is postponed or canceled, you stay in and the team counts as used.</li>
      </ul>
      <h3>Winning</h3>
      <ul>
        <li>Nobody can win in {before}. If everyone is out by then, no points are given and a new one starts the next Monday, as long as {r.minWeeksLeft} weeks of the season are left.</li>
        <li>If only one fan is left before week {w} ends, they keep playing. They win by getting through week {w}. If they go out first, no points are given.</li>
        <li>From week {w} on, the last fan left wins {num(r.points)} points.</li>
        <li>If the last fans go out in the same week, or several are still in when the season ends on {monthDay(r.seasonEnd)}, they split the points.</li>
      </ul>
      <h3>Joining</h3>
      <ul>
        <li>It&rsquo;s free. You can join until the last game of week 1 tips off.</li>
        <li>Points are added about a day after the last game. If a score is corrected before then, who&rsquo;s in and out is corrected too.</li>
        <li>Points have no cash value. 18 or older.</li>
      </ul>
    </section>
  );
}

function Leave({ token, id, onLeft }: { token: string; id: string; onLeft: () => void }) {
  const [asking, setAsking] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true); setError(null);
    try { await withdrawContest(token, id); setAsking(false); onLeft(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  return (
    <div className="surv-leave">
      {error && <p className="error" role="alert">{fanError(error)}</p>}
      {asking
        ? <><p>Leave Survivor? Your pick goes too. You can join again until week 1&rsquo;s last game.</p>
          <button type="button" className="pubhome-btn-ghost" disabled={busy} onClick={() => void go()}>{busy ? 'Leaving…' : 'Leave'}</button>
          <button type="button" className="pubhome-btn-ghost" disabled={busy} onClick={() => setAsking(false)}>Stay in</button></>
        : <button type="button" className="surv-link" onClick={() => setAsking(true)}>Leave Survivor</button>}
    </div>
  );
}
