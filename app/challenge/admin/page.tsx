'use client';

// THE FOUNDING FAN CHALLENGE, FOR AN ADMIN: its dates, the top 10, accounts that share a browser, and
// who can play but not win. Backend: /challenge/admin/* (admin only). Nothing here blocks a fan.
import { usePathname, useRouter } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  addChallengeRun, ChallengeAccount, ChallengeAdmin, ChallengeMark, etDateTime, getChallengeAdmin, markChallengeAccount, removeChallengeRun, reviewChallengeFlag, unmarkChallengeAccount,
} from '../../api';
import { useAuth } from '../../auth-context';
import { fanError } from '../../fan-error';
import { AccessDenied } from '../../nav';
import { canAccess } from '../../roles';
import { loginHrefHere } from '../../safe-next';
import { dates, MARK, PRIZES, TITLE } from '../words';

const at = (iso: string | null) => (iso ? etDateTime(iso, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true }) : 'not yet');
const day = (iso: string) => etDateTime(iso, { month: 'short', day: 'numeric', year: 'numeric' });
const STATE = { before: 'Coming up', on: 'On now', checking: 'Over, checking results', final: 'Final' } as const;

export default function ChallengeAdminPage() {
  const router = useRouter(); const pathname = usePathname(); const { token, user } = useAuth();
  const allowed = canAccess(user?.roles ?? [], pathname);
  const [s, setS] = useState<ChallengeAdmin | null>(null); const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { if (token && allowed) setS(await getChallengeAdmin(token)); }, [token, allowed]);
  useEffect(() => { if (!token) router.replace(loginHrefHere()); }, [token, router]);
  useEffect(() => { load().catch((e) => setError(e instanceof Error ? e.message : 'Failed to load')); }, [load]);

  async function act(fn: (t: string) => Promise<unknown>): Promise<boolean> {
    if (!token) return false;
    setBusy(true); setError(null);
    try { await fn(token); await load(); return true; } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong'); return false; } finally { setBusy(false); }
  }
  if (!token) return null;
  if (!allowed) return <AccessDenied />;
  if (!s) return <main><h1>{TITLE}</h1><p className="muted">{error?.startsWith('404') ? 'The Challenge is off on this server (FOUNDING_FAN_CHALLENGE_ENABLED).' : error ? fanError(error) : 'Loading…'}</p></main>;

  const waiting = s.flags.filter((f) => !f.reviewed); const seen = s.flags.filter((f) => f.reviewed);
  return (
    <main className="trk chal-admin">
      <h1>{TITLE}</h1>
      {error && <div className="error" role="alert">{fanError(error)}</div>}
      {!s.job.enabled && <div className="error">Standings are not updating here: {s.job.reason}</div>}
      {s.job.lastError && <div className="error">The last update of the standings failed: {s.job.lastError}</div>}

      <h2>Dates</h2>
      <ul className="trk-rows">
        {s.runs.map((r) => (
          <li key={r.id} className="chal-admin__row">
            <p><b>{dates(r)}</b><br /><span className="muted">{STATE[r.state]}{r.week && `, week ${r.week} of 4`}{r.refreshedAt && `. Standings updated ${at(r.refreshedAt)}`}</span></p>
            {r.state === 'before' && <button type="button" disabled={busy} onClick={() => { if (window.confirm(`Remove the Challenge that starts ${dates(r).split(' to ')[0]}?`)) void act((t) => removeChallengeRun(t, r.id)); }}>Remove</button>}
          </li>
        ))}
        {s.runs.length === 0 && <li><p className="muted">No dates yet. Fans see nothing until you add one.</p></li>}
      </ul>
      <NewRun busy={busy} onAdd={(d) => act((t) => addChallengeRun(t, d))} />

      <h2>Top 10</h2>
      {s.top.length === 0 ? <p className="muted">Nobody has points yet.</p> : (
        <div className="chal-scroll"><table>
          <thead><tr><th>Place</th><th>Fan</th><th>Points</th><th>Wins</th><th>Days</th><th>Reached it</th><th>Joined</th></tr></thead>
          <tbody>{s.top.map((t) => (
            <tr key={t.id}><td>{t.place}</td><td><b>{t.name}</b>{t.flagged && <span className="chal-flag">Shared device</span>}<br /><span className="muted">{t.email}</span></td><td><b>{t.score}</b></td><td>{t.wins}</td><td>{t.daysPlayed}</td><td>{at(t.reachedAt)}</td><td>{day(t.joined)}</td></tr>
          ))}</tbody>
        </table></div>
      )}
      <p className="muted">Only accounts that can win. {PRIZES} Phone check: not built yet, so nobody’s phone has been checked.</p>

      <h2>Shared devices</h2>
      <p className="muted">Accounts that signed in on the same browser and both have points. It can be a family computer or one person with two accounts, so check before you decide. Nobody is blocked, and sharing WiFi never puts anyone here.</p>
      {waiting.length === 0 && <p>Nothing to look at.</p>}
      {waiting.map((f) => <Flag key={f.accounts.map((a) => a.id).join()} f={f} busy={busy} act={act} />)}
      {seen.length > 0 && <details><summary>Looked at ({seen.length})</summary>{seen.map((f) => <Flag key={f.accounts.map((a) => a.id).join()} f={f} busy={busy} act={act} />)}</details>}

      <h2>Can play, can’t win</h2>
      <p className="muted">Staff and athlete accounts are left out on their own, and so are demo and test accounts. Mark founders, households, coaches, second accounts and anyone outside the US here.</p>
      <NewMark busy={busy} onAdd={(email, reason) => act((t) => markChallengeAccount(t, { email, reason }))} />
      <ul className="trk-rows">
        {s.marked.map((m) => (
          <li key={m.id} className="chal-admin__row">
            <p><b>{m.name}</b> <span className="muted">{m.email}</span><br /><span className="muted">{MARK[m.reason]}{m.by && `. Marked by ${m.by}`}, {day(m.at)}{m.score !== null && `. ${m.score} points`}</span></p>
            <button type="button" disabled={busy} onClick={() => void act((t) => unmarkChallengeAccount(t, m.id))}>Let them win</button>
          </li>
        ))}
      </ul>
    </main>
  );
}

function NewRun({ busy, onAdd }: { busy: boolean; onAdd: (d: string) => Promise<boolean> }) {
  const [d, setD] = useState('');
  const monday = d !== '' && new Date(`${d}T12:00:00Z`).getUTCDay() === 1;
  return (
    <form className="trk-form" onSubmit={(e: FormEvent) => { e.preventDefault(); if (monday) void onAdd(d).then((ok) => { if (ok) setD(''); }); }}>
      <label>Start date, a Monday<input type="date" required value={d} onChange={(e) => setD(e.target.value)} />{d && !monday && <span className="error">Pick a Monday.</span>}</label>
      <button type="submit" disabled={busy || !monday}>Add a Challenge</button>
    </form>
  );
}

const Reasons = ({ value, onChange, label }: { value: ChallengeMark; onChange: (r: ChallengeMark) => void; label: string }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as ChallengeMark)}>{(Object.keys(MARK) as ChallengeMark[]).map((r) => <option key={r} value={r}>{MARK[r]}</option>)}</select>
);
function NewMark({ busy, onAdd }: { busy: boolean; onAdd: (email: string, reason: ChallengeMark) => Promise<boolean> }) {
  const [email, setEmail] = useState(''); const [reason, setReason] = useState<ChallengeMark>('founder');
  return (
    <form className="trk-form" onSubmit={(e: FormEvent) => { e.preventDefault(); void onAdd(email.trim(), reason).then((ok) => { if (ok) setEmail(''); }); }}>
      <label>Their email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>Why<Reasons label="Why" value={reason} onChange={setReason} /></label>
      <button type="submit" disabled={busy}>Mark as can’t win</button>
    </form>
  );
}

function Flag({ f, busy, act }: { f: ChallengeAdmin['flags'][number]; busy: boolean; act: (fn: (t: string) => Promise<unknown>) => Promise<boolean> }) {
  return (
    <section className="chal-shared" aria-label={`Shared by ${f.accounts.map((a) => a.name).join(', ')}`}>
      <p className="muted">{f.accounts.length} accounts on {f.devices === 1 ? 'one browser' : `${f.devices} browsers`}, last seen {at(f.lastSeen)}</p>
      <ul className="trk-rows">{f.accounts.map((a) => <Account key={a.id} a={a} busy={busy} act={act} />)}</ul>
      {!f.reviewed && <button type="button" disabled={busy} onClick={() => void act((t) => reviewChallengeFlag(t, f.accounts.map((a) => a.id)))}>I’ve looked at this</button>}
    </section>
  );
}
function Account({ a, busy, act }: { a: ChallengeAccount; busy: boolean; act: (fn: (t: string) => Promise<unknown>) => Promise<boolean> }) {
  const [reason, setReason] = useState<ChallengeMark>('second_account');
  return (
    <li className="chal-admin__row">
      <p><b>{a.name}</b> <span className="muted">{a.email}</span><br /><span className="muted">{a.score === null ? 'Not playing' : `${a.score} points`}{a.place && `, place ${a.place}`}. Joined {day(a.joined)}{a.why && `. Can’t win: ${a.why === 'test' ? 'Test account' : MARK[a.why]}`}</span></p>
      {!a.why && <span className="chal-markit"><Reasons label={`Why ${a.name} can’t win`} value={reason} onChange={setReason} /><button type="button" disabled={busy} onClick={() => void act((t) => markChallengeAccount(t, { userId: a.id, reason }))}>Mark</button></span>}
    </li>
  );
}
