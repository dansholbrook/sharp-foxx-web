'use client';

// BETA REPORT (admin, 2027-01-01): the founders' weekly review. Backend: GET /admin/beta-report, and
// PUT /admin/beta-report/links/:code/group for a link's group (admin only; every definition is
// written at the top of the API's beta-report.service.ts). With
// BETA_REPORT_ENABLED off the API 404s and this page says so. GROUP NUMBERS ONLY: no names.
// SMALL NUMBERS STAY HONEST: every percentage shows its counts, and one out of fewer than 20 says so.
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BetaBingoGroup, BetaGroup, BetaLeftOut, BetaLink, BetaReport, BetaShare, getBetaReport, setBetaLinkGroup } from '../api';
import { useAuth } from '../auth-context';
import { AccessDenied } from '../nav';
import { canAccess } from '../roles';
import { loginHrefHere } from '../safe-next';

const SMALL = 20;
// Cy's own names for his groups.
const CY: Record<BetaGroup, string> = {
  fanplay: 'Men’s and women’s basketball Fanplay', contests: 'Pick’em, Squares and other contests', campus: 'College and campus promotions',
  social: 'Social media, founders and referrals', web: 'Streaming and general website registration', jobs: 'Employment and recruiting campaigns',
};
const CY_ORDER = Object.keys(CY) as BetaGroup[];
// Our link types. A type this page doesn't know yet shows its own name.
const TYPE: Record<string, string> = { founder: 'Founders', rep: 'Reps', school: 'Schools', sponsor: 'Sponsors', campaign: 'Campaigns', game: 'Game signs', party: 'Parties', invite: 'Friend invites', none: 'No link' };
const typeName = (t: string) => TYPE[t] ?? t.charAt(0).toUpperCase() + t.slice(1);
const GROUP: Record<BetaBingoGroup, string> = { mens: 'Men’s college', womens: 'Women’s college', nba: 'NBA', nfl: 'NFL', nhl: 'NHL' };
const LEFT_OUT: Record<BetaLeftOut, string> = { staff: 'staff', demo: 'demo', test: 'test', bot: 'bots', inactive: 'not active', norole: 'no fan role' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const n = (x: number) => x.toLocaleString('en-US');
const day = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}`;
const span = (a: string, b: string) => (a === b ? day(a) : a.slice(5, 7) === b.slice(5, 7) ? `${day(a)}–${Number(b.slice(8, 10))}` : `${day(a)} – ${day(b)}`);
// "33% (1 of 3)", and never a percentage of nobody.
const pct = (yes: number, of: number) => (of === 0 ? '0 of 0' : `${Math.round((100 * yes) / of)}% (${n(yes)} of ${n(of)})`);
// The same, large: the percentage big and its counts right beside it.
const Big = ({ yes, of }: { yes: number; of: number }) => (of === 0 ? <span className="beta-big">0 of 0</span>
  : <span className="beta-big">{Math.round((100 * yes) / of)}% <small>{n(yes)} of {n(of)}</small></span>);

export default function BetaReportPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { token, user } = useAuth();
  const allowed = canAccess(user?.roles ?? [], pathname);
  const [report, setReport] = useState<BetaReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token || !allowed) return;
    try { setReport(await getBetaReport(token)); setError(null); } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load'); }
  }, [token, allowed]);
  useEffect(() => { if (!token) router.replace(loginHrefHere()); }, [token, router]);
  useEffect(() => { load(); }, [load]);

  if (!token) return null;
  if (!allowed) return <AccessDenied />;
  if (error?.startsWith('404')) return <main><h1>Beta report</h1><p className="muted">The beta report is off on this server (BETA_REPORT_ENABLED).</p></main>;
  return (
    <main className="trk beta">
      <h1>Beta report</h1>
      {error && <div className="error">{error}</div>}
      {!report && !error && <p className="muted">Counting…</p>}
      {report && !report.ready && <Problems list={report.problems} />}
      {report?.ready && <Report r={report} token={token} reload={load} />}
    </main>
  );
}

function Problems({ list }: { list: string[] }) {
  return list.length ? <div className="beta-problems" role="status">{list.map((p) => <p key={p}>{p}</p>)}</div> : null;
}

function Report({ r, token, reload }: { r: BetaReport; token: string; reload: () => Promise<void> }) {
  const week = r.weeks.length;
  const left = (Object.keys(LEFT_OUT) as BetaLeftOut[]).filter((k) => r.leftOut[k] > 0).map((k) => `${LEFT_OUT[k]} ${n(r.leftOut[k])}`).join(', ');
  return (
    <>
      <p className="beta-when">{r.today < r.start! ? `Starts ${day(r.start!)}` : `Week ${week} · started ${day(r.start!)}`} · counted {day(r.today)} (Eastern)</p>
      <CopySummary text={r.summary} />
      <Problems list={r.problems} />
      <p className="muted">Members only. Left out: {n(r.leftOut.total)} {r.leftOut.total === 1 ? 'account' : 'accounts'}{left && ` (${left})`}. Group numbers only, no names.</p>

      <h2>New members</h2>
      <section className="trk-goals">
        <p><b>{n(r.total.newMembers)}</b> of {n(r.total.goal)} since {day(r.start!)}</p>
        <progress max={r.total.goal} value={Math.min(r.total.newMembers, r.total.goal)} aria-label={`${n(r.total.newMembers)} of ${n(r.total.goal)} new members`} />
      </section>
      <table className="beta-table">
        <thead><tr><th>Month</th><th>Days</th><th>New members</th><th>Goal</th><th>Of goal</th></tr></thead>
        <tbody>{r.months.map((m) => (
          <tr key={m.month} className={m.started ? undefined : 'is-later'}><td>Month {m.month}</td><td>{span(m.from, m.to)}</td><td>{m.started ? n(m.newMembers) : '–'}{m.started && !m.over && <small> so far</small>}</td><td>{n(m.goal)}</td><td>{m.started ? pct(m.newMembers, m.goal) : 'Not started'}</td></tr>
        ))}</tbody>
      </table>
      <p className="muted">{n(r.members.beforeBeta)} members joined before the beta and count toward no goal; {n(r.members.all)} members in all.</p>

      <h2>Each week</h2>
      <table className="beta-table">
        <thead><tr><th>Week</th><th>Days</th><th>New members</th><th>Goal</th><th>Running total</th><th>Active</th></tr></thead>
        <tbody>{[...r.weeks].reverse().map((w) => (
          <tr key={w.week}><td>{w.week}</td><td>{span(w.from, w.to)}{w.partial && <small> so far</small>}</td><td>{n(w.newMembers)}</td><td>{w.goal === null ? '–' : n(w.goal)}</td><td>{n(w.total)}</td><td>{n(w.active)}</td></tr>
        ))}</tbody>
      </table>
      <p className="muted">A week’s goal is its days’ share of each month’s goal. Active: members, old or new, who played something that week. Signing in alone doesn’t count.</p>

      <h2>New members by Cy’s groups</h2>
      <table className="beta-table">
        <thead><tr><th>Group</th><th>New members</th><th>Target</th><th>Of target</th><th>Share</th></tr></thead>
        <tbody>{r.groups.map((g) => (
          <tr key={g.group}><td>{CY[g.group]}</td><td>{n(g.members)}</td><td>{n(g.target)}</td><td>{pct(g.members, g.target)}</td><td>{pct(g.members, r.total.newMembers)}</td></tr>
        ))}</tbody>
        <tfoot><tr><th>All new members</th><th>{n(r.groups.reduce((a, g) => a + g.members, 0))}</th><th>{n(r.groups.reduce((a, g) => a + g.target, 0))}</th><th>{pct(r.total.newMembers, r.total.goal)}</th><th></th></tr></tfoot>
      </table>
      <p className="muted">Each new member counts once, in the group of the first link they used. A friend a member invited always counts with social media, founders and referrals. Members with no link count as general website registration. Change a link’s group under Link groups, below.</p>

      <h3>By our link types</h3>
      <table className="beta-table">
        <thead><tr><th>Link type</th><th>New members</th><th>Share</th><th>Goes to</th></tr></thead>
        <tbody>{r.types.filter((t) => t.members > 0 || t.type === 'none').map((t) => (
          <tr key={t.type}><td>{typeName(t.type)}</td><td>{n(t.members)}</td><td>{pct(t.members, r.total.newMembers)}</td><td className="muted">{t.type === 'none' ? CY.web : t.type === 'invite' ? CY.social : linkTypeGroups(r.links, t.type)}</td></tr>
        ))}</tbody>
      </table>

      <h3>Party goal</h3>
      <table className="beta-table">
        <thead><tr><th></th><th>So far</th><th>Goal</th><th>Of goal</th></tr></thead>
        <tbody>
          <tr><td>Hosts</td><td>{n(r.parties.hosts)}</td><td>{n(r.parties.hostsTarget)}</td><td>{pct(r.parties.hosts, r.parties.hostsTarget)}</td></tr>
          <tr><td>New guest members</td><td>{n(r.parties.newMembers)}</td><td>{n(r.parties.newMembersTarget)}</td><td>{pct(r.parties.newMembers, r.parties.newMembersTarget)}</td></tr>
        </tbody>
      </table>
      <p className="muted">Inside the {n(r.total.goal)}, not on top of it: a new guest member is already counted in a group above.</p>
      <p className="muted">This can differ from Parties in the link types above, which counts party links: someone can sign up by a party link and never join the party, or make their account at a party through another link or none.</p>

      <h2>Playing</h2>
      <ul className="beta-shares">
        <li><b>Played at least once</b><Big yes={r.played.played} of={r.played.newMembers} /><span className="muted">{n(r.played.neverPlayed)} new {r.played.neverPlayed === 1 ? 'member hasn’t' : 'members haven’t'} played yet</span></li>
        <ShareRow title="Came back within 30 days" s={r.cameBack} what="played again on a later day" />
        <ShareRow title="Played more than one kind of game" s={r.manyKinds} what="played two or more kinds" />
      </ul>
      <p className="muted">Of new members who have played. Each is judged 30 days after their first game; anyone more recent is too early to judge and counts in neither number. Time on site: not measured.</p>

      <h2>Bingo players</h2>
      <table className="beta-table">
        <thead><tr><th>Games</th><th>Games played</th><th>Players</th><th>Players a game</th></tr></thead>
        <tbody>{r.bingo.groups.map((g) => (
          <tr key={g.group}><td>{GROUP[g.group]}</td><td>{n(g.games)}</td><td>{n(g.players)}</td><td>{g.games ? n(Math.round(g.players / g.games)) : '–'}</td></tr>
        ))}</tbody>
      </table>
      {r.bingo.games.length > 0 && (
        <details className="beta-more">
          <summary>Each game ({r.bingo.gamesAll > r.bingo.gamesListed ? `newest ${n(r.bingo.gamesListed)} of ${n(r.bingo.gamesAll)}` : n(r.bingo.gamesAll)})</summary>
          <table className="beta-table">
            <thead><tr><th>Day</th><th>Game</th><th>Kind</th><th>Players</th></tr></thead>
            <tbody>{r.bingo.games.map((g) => <tr key={g.eventId}><td>{day(g.day)}</td><td>{g.name}</td><td>{GROUP[g.group]}</td><td>{n(g.players)}</td></tr>)}</tbody>
          </table>
        </details>
      )}
      <p className="muted">Cards held by members, for games since the beta started. Men’s and women’s college are counted apart.</p>

      <h2>Parties</h2>
      <dl className="trk-nums beta-nums">
        <div><dt>Parties</dt><dd>{n(r.parties.parties)}</dd></div><div><dt>Hosts</dt><dd>{n(r.parties.hosts)}</dd></div>
        <div><dt>Guests</dt><dd>{n(r.parties.guests)}</dd></div><div><dt>New members from parties</dt><dd>{n(r.parties.newMembers)}</dd></div>
      </dl>
      <p className="muted">People, not rows: a guest at three parties is one guest. A new member from a party joined since the beta started and made their account for their first party, in the hour before joining or from its link.{r.parties.leftOutParties > 0 && ` ${n(r.parties.leftOutParties)} ${r.parties.leftOutParties === 1 ? 'party' : 'parties'} hosted by a left-out account aren’t counted.`}</p>

      <h2>Messages from the home page</h2>
      <table className="beta-table">
        <thead><tr><th>Form</th><th>Week of {span(r.messages.week.from, r.messages.week.to)}</th><th>In all</th></tr></thead>
        <tbody>
          <tr><td>Help us build SharpFoxx</td><td>{n(r.messages.feedback.week)}</td><td>{n(r.messages.feedback.total)}</td></tr>
          <tr><td>Work with us</td><td>{n(r.messages.work.week)}</td><td>{n(r.messages.work.total)}</td></tr>
        </tbody>
      </table>
      <p className="muted">Counts only; read them on Messages.{r.messages.suspect > 0 && ` ${n(r.messages.suspect)} that looked like spam aren’t counted.`}</p>

      <h2>Time on site</h2>
      <p>Not measured. Nothing records it.</p>

      <LinkGroups r={r} token={token} reload={reload} />
    </>
  );
}

function ShareRow({ title, s, what }: { title: string; s: BetaShare; what: string }) {
  const target = Math.round(s.target * 100);
  const met = s.judged > 0 && s.yes / s.judged >= s.target;
  return (
    <li>
      <b>{title}</b>
      {s.judged === 0 ? <span className="beta-big">Too early</span> : <Big yes={s.yes} of={s.judged} />}
      <span className={met ? 'beta-met' : 'muted'}>Target {target}%{s.judged > 0 && (met ? ', met' : ', not yet')}{s.judged > 0 && s.judged < SMALL && ' · a small group, so this can swing'}</span>
      {s.tooEarly > 0 && <span className="muted">Too early: {n(s.tooEarly)} ({n(s.tooEarlyYes)} already {what})</span>}
    </li>
  );
}

// Plain text for an email. The clipboard can refuse (an old browser, no permission): the text is
// then shown selected, to copy by hand.
function CopySummary({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (state === 'manual') box.current?.select(); }, [state]);
  async function copy() {
    try { await navigator.clipboard.writeText(text); setState('copied'); setTimeout(() => setState('idle'), 3000); } catch { setState('manual'); }
  }
  return (
    <div className="beta-copy">
      <button type="button" onClick={copy}>Copy weekly summary</button>
      <span role="status">{state === 'copied' ? 'Copied. Paste it into an email.' : ''}</span>
      {state === 'manual' && <textarea ref={box} readOnly value={text} rows={text.split('\n').length + 2} aria-label="Weekly summary" />}
    </div>
  );
}

// "College and campus promotions", or every group a type's links go to when an admin moved some.
function linkTypeGroups(links: BetaLink[], type: string): string {
  const mine = links.filter((l) => l.type === type && l.members > 0);
  const groups = CY_ORDER.filter((g) => mine.some((l) => l.group === g));
  return groups.length ? groups.map((g) => CY[g]).join(', ') : '–';
}

// Which of Cy's groups each tracked link counts toward. Its type gives a default; an admin can choose
// another (a "Work in sports" campaign: Employment and recruiting), or put it back.
function LinkGroups({ r, token, reload }: { r: BetaReport; token: string; reload: () => Promise<void> }) {
  const [find, setFind] = useState('');
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const q = find.trim().toLowerCase();
  const shown = r.links.filter((l) => !q || l.name.toLowerCase().includes(q) || l.code.toLowerCase().includes(q) || typeName(l.type).toLowerCase().includes(q));
  async function choose(l: BetaLink, value: string) {
    setSaving(l.code); setError(null);
    try { await setBetaLinkGroup(token, l.code, value === '' ? null : (value as BetaGroup)); await reload(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not save'); }
    finally { setSaving(null); }
  }
  return (
    <section className="beta-links">
      <h2>Link groups</h2>
      <p className="muted">Which of Cy’s groups each link’s new members count toward. Its type sets the default; choose another for a link, and its members move with it. {r.linksAll > r.links.length ? `The ${n(r.links.length)} links with the most new members, of ${n(r.linksAll)}.` : `${n(r.linksAll)} ${r.linksAll === 1 ? 'link' : 'links'}.`}</p>
      {error && <div className="error">{error}</div>}
      <label className="beta-find">Find a link <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Name, code or type" /></label>
      <table className="beta-table">
        <thead><tr><th>Link</th><th>Code</th><th>Type</th><th>New members</th><th>Counts toward</th></tr></thead>
        <tbody>{shown.map((l) => (
          <tr key={l.code}>
            <td>{l.name}</td><td><code>{l.code}</code></td><td>{typeName(l.type)}</td><td>{n(l.members)}</td>
            <td>
              <select value={l.chosen ? l.group : ''} disabled={saving === l.code} onChange={(e) => choose(l, e.target.value)} aria-label={`Group for ${l.name}`}>
                <option value="">{CY[l.defaultGroup]} (default)</option>
                {CY_ORDER.filter((g) => g !== l.defaultGroup).map((g) => <option key={g} value={g}>{CY[g]}</option>)}
              </select>
              {l.chosen && <small className="beta-chosen"> changed</small>}
            </td>
          </tr>
        ))}</tbody>
      </table>
      {shown.length === 0 && <p className="muted">No link matches.</p>}
    </section>
  );
}
