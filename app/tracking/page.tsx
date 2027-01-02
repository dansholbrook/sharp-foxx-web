'use client';

// SIGN-UP LINKS (admin, 2027-01-01): make a tracked link and its QR code, and see what each one
// brought. Backend: /track/admin/* (admin only). With TRACKING_ENABLED off the API 404s and this
// page says so.
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  createTrackingCode, etDateTime, getPartyReport, getTrackingReport, PartyReport, TrackedLink, TRACKING_TYPES, TrackingCodeRow, TrackingCounts, TrackingReport, TrackingType, turnOffTrackingCode,
} from '../api';
import { useAuth } from '../auth-context';
import { AccessDenied } from '../nav';
import { canAccess } from '../roles';
import { loginHrefHere } from '../safe-next';

const TYPE: Record<TrackingType, string> = { founder: 'Founder', rep: 'Rep', school: 'School', sponsor: 'Sponsor', campaign: 'Campaign', game: 'Game', party: 'Party', invite: 'Invite a friend' };
// Pages a visitor can open without an account.
const PAGES = [['/join', 'Sign up'], ['/', 'Home'], ['/play', 'Play'], ['/games', 'Games'], ['/shot', 'Call Your Shot'], ['/survivor', 'Survivor']] as const;
const BUTTON: Record<string, string> = {
  'home-top': 'Join free, at the top', 'home-bingo': 'Get my free card', 'home-bracket': 'Playoff bracket', 'home-party': 'Host a party',
  'home-first': 'Join free, first 15,000', 'home-games': 'More free games', 'home-menu': 'Sign up, in the menu',
};
const n = (x: number) => x.toLocaleString('en-US');
const back = (k: number, of: number) => (of === 0 ? 'Too soon' : `${n(k)} of ${n(of)}`);

export default function TrackingPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { token, user } = useAuth();
  const allowed = canAccess(user?.roles ?? [], pathname);
  const [report, setReport] = useState<TrackingReport | null>(null);
  const [parties, setParties] = useState<PartyReport | null>(null);      // null while parties are off (404)
  const [type, setType] = useState<TrackingType | ''>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (token && allowed) getPartyReport(token).then(setParties, () => setParties(null)); }, [token, allowed]);
  const load = useCallback(async () => {
    if (!token || !allowed) return;
    try { setReport(await getTrackingReport(token, type || undefined)); setError(null); } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load'); }
  }, [token, allowed, type]);
  useEffect(() => { if (!token) router.replace(loginHrefHere()); }, [token, router]);
  useEffect(() => { load(); }, [load]);

  async function turnOff(c: TrackingCodeRow) {
    if (!token || !window.confirm(`Turn off ${c.name} (${c.code})? Its link keeps opening the same page, but new visits and sign-ups stop counting. This can't be undone.`)) return;
    try { await turnOffTrackingCode(token, c.code); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong'); }
  }

  if (!token) return null;
  if (!allowed) return <AccessDenied />;
  if (error?.startsWith('404')) return <main><h1>Sign-up links</h1><p className="muted">Tracked links are off on this server (TRACKING_ENABLED).</p></main>;
  return (
    <main className="trk">
      <h1>Sign-up links</h1>
      {error && <div className="error">{error}</div>}
      {report && <Goals report={report} />}
      <NewCode token={token} onMade={load} />
      {report && (
        <>
          <h2>By type</h2>
          <ul className="trk-rows">
            {report.byType.filter((t) => t.codes > 0).map((t) => (
              <li key={t.type}><p className="trk-name"><b>{TYPE[t.type]}</b> <span className="muted">{n(t.codes)} {t.codes === 1 ? 'code' : 'codes'}</span></p><Numbers c={t} /></li>
            ))}
            <li><p className="trk-name"><b>Unknown</b> <span className="muted">no code, or joined before codes</span></p><Numbers c={report.unknown} /></li>
            <li className="trk-total"><p className="trk-name"><b>Total</b></p><Numbers c={report.total} /></li>
          </ul>
          {!!report.byButton?.length && (
            <>
              <h2>Home page buttons</h2>
              <ul className="trk-rows">
                {report.byButton.map((b) => <li key={b.button}><p className="trk-name"><b>{BUTTON[b.button] ?? b.button}</b></p><Numbers c={b} /></li>)}
              </ul>
              <p className="muted">The button a new member used to sign up, whatever link first brought them.</p>
            </>
          )}
          {parties && <Parties report={parties} />}
          <div className="trk-head">
            <h2>By code</h2>
            <select aria-label="Show one type" value={type} onChange={(e) => setType(e.target.value as TrackingType | '')}>
              <option value="">All types</option>
              {TRACKING_TYPES.filter((t) => t !== 'invite' || type === 'invite' || report.byType.some((x) => x.type === 'invite' && x.codes > 0)).map((t) => <option key={t} value={t}>{TYPE[t]}</option>)}
            </select>
          </div>
          {!type && report.byType.some((t) => t.type === 'invite' && t.codes > 0) && <p className="muted">Members’ own invite links aren’t listed here. Choose Invite a friend to see them.</p>}
          {report.byCode.length === 0 && <p className="muted">No codes yet.</p>}
          <ul className="trk-rows">
            {report.byCode.map((c) => (
              <li key={c.code}>
                <p className="trk-name"><b>{c.name}</b> <span className="muted">{TYPE[c.type]} · {c.code} · opens {c.landingPath}{c.off ? ' · turned off' : ''}</span></p>
                <Numbers c={c} />
                <p className="trk-do">
                  {/* A gym sign prints from its own page, with the school and the game on it. */}
                  <Link href={c.landingPath === `/g/${c.code}` ? `/print/sign/${c.code}` : `/print/code/${c.code}`}>QR code</Link>
                  {!c.off && <button type="button" onClick={() => turnOff(c)}>Turn off</button>}
                </p>
              </li>
            ))}
          </ul>
          {report.codes > report.byCode.length && <p className="muted">Showing the top {n(report.byCode.length)} of {n(report.codes)} codes. The totals count them all.</p>}
          <p className="muted">A visit counts once per browser a day. A member counts once, for the first code they used in the 30 days before signing up. Came back means they opened the site on a later day, out of members who joined more than 7 (or 30) days ago. Known bots and staff are left out.</p>
        </>
      )}
    </main>
  );
}

function Parties({ report: { total, parties } }: { report: PartyReport }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <h2>Parties</h2>
      <ul className="trk-rows">
        <li className="trk-total"><p className="trk-name"><b>All parties</b> <span className="muted">{n(total.people)} {total.people === 1 ? 'person' : 'people'} in all, each counted once</span></p>
          <dl className="trk-nums trk-nums--4">
            <div><dt>Parties</dt><dd>{n(total.parties)}</dd></div><div><dt>Hosts</dt><dd>{n(total.hosts)}</dd></div>
            <div><dt>Guests</dt><dd>{n(total.guests)}</dd></div><div><dt>New sign-ups</dt><dd>{n(total.newSignups)}</dd></div>
          </dl></li>
        {parties.slice(0, all ? parties.length : 10).map((p) => (
          <li key={p.id}><p className="trk-name"><b>{p.name}</b> <span className="muted">{p.undecided ? 'The Big Game, teams to be decided' : `${p.away} at ${p.home}`}, {etDateTime(p.scheduledAt, { month: 'short', day: 'numeric' })}{p.closed ? ' · closed' : ''}</span></p>
            <dl className="trk-nums trk-nums--4"><div className="trk-wide"><dt>Host</dt><dd>{p.host}</dd></div><div><dt>Guests</dt><dd>{n(p.guests)}</dd></div><div><dt>New sign-ups</dt><dd>{n(p.newSignups)}</dd></div></dl></li>
        ))}
      </ul>
      {parties.some((p) => p.undecided) && <p><Link href="/party/admin">Big Game parties</Link></p>}
      {!all && parties.length > 10 && <button type="button" onClick={() => setAll(true)}>Show {n(parties.length)} parties</button>}
      <p className="muted">A guest counts whatever link first brought them here. A new sign-up is a guest at their first party who made their account for it, in the hour before or from a party’s link, and counts at that party only. {total.otherCode > 0 && `${n(total.otherCode)} of them first used another code, so “By type” credits that code.`}</p>
    </>
  );
}

function Goals({ report }: { report: TrackingReport }) {
  return (
    <section className="trk-goals">
      <p><b>{n(report.members)}</b> {report.members === 1 ? 'member' : 'members'}</p>
      <ul>
        {report.goals.map((g) => (
          <li key={g.goal}>
            <span>{n(g.goal)}</span>
            <progress max={g.goal} value={Math.min(report.members, g.goal)} aria-label={`${n(report.members)} of ${n(g.goal)} members`} />
            <span>{g.left === 0 ? 'Reached' : `${n(g.left)} to go`}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Numbers({ c }: { c: TrackingCounts }) {
  return (
    <dl className="trk-nums">
      <div><dt>Visits</dt><dd>{c.visits === null ? '–' : n(c.visits)}</dd></div>
      <div><dt>Sign-ups</dt><dd>{n(c.signups)}</dd></div>
      <div><dt>Played</dt><dd>{n(c.played)}</dd></div>
      <div><dt>Back in 7 days</dt><dd>{back(c.back7, c.of7)}</dd></div>
      <div><dt>Back in 30 days</dt><dd>{back(c.back30, c.of30)}</dd></div>
    </dl>
  );
}

function NewCode({ token, onMade }: { token: string; onMade: () => void }) {
  const [name, setName] = useState('');
  const [type, setType] = useState<TrackingType>('campaign');
  const [page, setPage] = useState<string>('/join');
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<(TrackedLink & { name: string }) | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      // A whole address pasted from this site is fine: keep its page.
      const raw = other.trim(); const landingPath = page === 'other' ? (raw.startsWith(window.location.origin) ? raw.slice(window.location.origin.length) || '/' : raw) : page;
      const link = await createTrackingCode(token, { name: name.trim(), type, landingPath });
      setMade({ ...link, name: name.trim() }); setName(''); onMade();
    } catch (err) { setError(err instanceof Error ? err.message : 'Something went wrong'); } finally { setBusy(false); }
  }

  return (
    <>
      <h2>New code</h2>
      <form className="trk-form" onSubmit={submit}>
        <label>Name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required placeholder="Student section flyer" /></label>
        <label>Type<select value={type} onChange={(e) => setType(e.target.value as TrackingType)}>{TRACKING_TYPES.filter((t) => t !== 'invite').map((t) => <option key={t} value={t}>{TYPE[t]}</option>)}</select></label>
        <label>Page it opens
          <select value={page} onChange={(e) => setPage(e.target.value)}>
            {PAGES.map(([href, label]) => <option key={href} value={href}>{label} ({href})</option>)}
            <option value="other">Another page</option>
          </select>
        </label>
        {page === 'other' && <label>Page address<input value={other} onChange={(e) => setOther(e.target.value)} required placeholder="/schools/..." /></label>}
        <button type="submit" disabled={busy || !name.trim()}>{busy ? 'Making it…' : 'Make the code'}</button>
      </form>
      {error && <div className="error">{error}</div>}
      {made && <p className="trk-made" role="status"><b>{made.name}</b> is ready: <span className="trk-url">{made.url ?? made.path}</span> <Link href={`/print/code/${made.code}`}>Get the QR code</Link></p>}
    </>
  );
}
