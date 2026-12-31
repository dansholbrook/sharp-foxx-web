'use client';

// FAN CREATIONS (admin, 2026-12-30): Share Studio's reports and what works.
//   * Reported creations, open reports first. Take one down (its link then says it was
//     taken down, and the picture stops), restore it, or dismiss the reports.
//   * By kind: how many were made, shared, opened, and the sign-ups they brought.
// Backend: GET /share/admin/reports, GET /share/admin/summary, POST /share/admin/creations/:id/*
// (admin only). With SHARE_STUDIO_ENABLED off the API 404s and this says so.
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  dismissShareReports, getShareAdminReports, getShareAdminSummary, restoreShare, ShareAdminReport, ShareAdminSummary, takeDownShare,
} from '../api';
import { useAuth } from '../auth-context';
import { AccessDenied } from '../nav';
import { canAccess } from '../roles';
import { loginHrefHere } from '../safe-next';

const KIND: Record<string, string> = {
  player: 'Player card', compare_players: 'Two players', compare_teams: 'Two teams', top5: 'Top 5', starting5: 'Starting five',
  leaderboard: 'Leaderboard', brag_bingo: 'Brag: bingo', brag_picks: 'Brag: picks', brag_puzzle: 'Brag: puzzle',
};

export default function ShareAdminPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { token, user } = useAuth();
  const allowed = canAccess(user?.roles ?? [], pathname);
  const [items, setItems] = useState<ShareAdminReport[] | null>(null);
  const [summary, setSummary] = useState<ShareAdminSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (t: string) => {
    const [r, s] = await Promise.all([getShareAdminReports(t), getShareAdminSummary(t)]);
    setItems(r.items); setSummary(s);
  }, []);
  useEffect(() => {
    if (!token) { router.replace(loginHrefHere()); return; }
    if (!allowed) return;
    load(token).catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'));
  }, [token, allowed, router, load]);

  async function act(fn: (t: string) => Promise<unknown>) {
    if (!token) return;
    setBusy(true); setError(null);
    try { await fn(token); await load(token); } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong'); } finally { setBusy(false); }
  }

  if (!token) return null;
  if (!allowed) return <AccessDenied />;
  return (
    <main>
      <h1>Fan creations</h1>
      <p className="muted">Share Studio: what fans reported, and what gets shared. Taking one down stops its link at once and its picture within a minute (phones may hold a picture that long); the fan sees it marked in their list. A link preview a social site already fetched stays on that site.</p>
      {error && <div className="error">{error.startsWith('404') ? 'Share Studio is off (SHARE_STUDIO_ENABLED).' : error}</div>}

      <h2>Reported</h2>
      {items === null ? <p className="muted">Loading…</p> : items.length === 0 ? <p className="muted">No reports.</p> : (
        <table className="queue-table">
          <thead><tr><th>Creation</th><th>Made by</th><th>Reports</th><th>Status</th><th /></tr></thead>
          <tbody>
            {items.map((x) => (
              <tr key={x.id}>
                <td><Link href={`/s/${x.code}`} target="_blank">{x.title}</Link><br /><span className="muted">{KIND[x.kind] ?? x.kind} · {new Date(x.createdAt).toLocaleDateString()}</span></td>
                <td>{x.by}</td>
                <td>{x.reports} ({x.openReports} open)<br /><span className="muted">{x.reasons.join(', ')}</span></td>
                <td>{x.takenDownAt ? <>Taken down<br /><span className="muted">{x.takedownReason}</span></> : 'Up'}</td>
                <td>
                  {x.takenDownAt
                    ? <button type="button" disabled={busy} onClick={() => act((t) => restoreShare(t, x.id))}>Restore</button>
                    : <>
                        <button type="button" disabled={busy} onClick={() => {
                          const reason = window.prompt('Why is it coming down? (kept with it, not shown to fans)', x.reasons.includes('offensive') ? 'Offensive' : 'Breaks the rules');
                          if (reason?.trim()) act((t) => takeDownShare(t, x.id, reason.trim()));
                        }}>Take down</button>{' '}
                        {x.openReports > 0 && <button type="button" disabled={busy} onClick={() => act((t) => dismissShareReports(t, x.id))}>Dismiss reports</button>}
                      </>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>What works</h2>
      {summary && (
        <>
          <table className="queue-table">
            <thead><tr><th>Kind</th><th>Made</th><th>Shares</th><th>Link opens</th><th>Sign-ups</th></tr></thead>
            <tbody>{summary.byKind.map((k) => <tr key={k.kind}><td>{KIND[k.kind] ?? k.kind}</td><td>{k.made}</td><td>{k.shares}</td><td>{k.opens}</td><td>{k.signups}</td></tr>)}</tbody>
          </table>
          <p className="muted">Shares count the share menu, Copy link and Save picture. Opens and shares count once per device per day. A sign-up counts when a fan new in the last two hours joined from a creation&apos;s page.</p>
          <h3>Most opened</h3>
          <ol>{summary.top.map((t) => <li key={t.code}><Link href={`/s/${t.code}`} target="_blank">{t.title}</Link> · {t.opens} opens · {t.signups} sign-ups</li>)}</ol>
        </>
      )}
    </main>
  );
}
