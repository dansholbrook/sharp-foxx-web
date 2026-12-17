'use client';

// RATINGS REVIEW (admin): what the weekly Massey import found and did NOT apply, and
// whether the import itself is working. The count in the header and the band on /dashboard
// are this page's two doors. Backend: GET /rankings/massey/import-status.
//
// "Mark reviewed" records that a person looked, and takes the row off the count. It does
// not change a school, so the page says so and keeps reviewed rows listed below.

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { loginHrefHere } from '../safe-next';
import { useAuth } from '../auth-context';
import { AccessDenied } from '../nav';
import { canAccess } from '../roles';
import {
  etDateTime,
  getMasseyImportStatus,
  MASSEY_REVIEW_CHANGED,
  MasseyImportStatus,
  MasseyReviewItem,
  reviewMasseyItems,
  runMasseyImport,
} from '../api';

// In the order they matter: a team we rate may be wrong, then teams we leave out.
const KINDS: Array<{ kind: MasseyReviewItem['kind']; title: string; note: string }> = [
  { kind: 'held', title: 'Held', note: 'The Massey ID may now be a different school. Not rated until resolved.' },
  { kind: 'changed', title: 'Changed', note: 'Rated, but still shown with the old name, conference or organization.' },
  { kind: 'new', title: 'New schools', note: 'Not in our list, so not rated.' },
  { kind: 'gone', title: 'Gone', note: 'In our list, but no longer in Massey’s file.' },
];
const LEAGUE = { cb: 'Men', cbw: 'Women' } as const;

const day = (iso: string) => etDateTime(iso, { month: 'short', day: 'numeric' }) || iso;
const moment = (iso: string) =>
  etDateTime(iso, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) || iso;

function waiting(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days < 1 ? 'today' : days === 1 ? '1 day' : `${days} days`;
}

export default function RatingsReviewPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { token, user } = useAuth();
  const allowed = canAccess(user?.roles ?? [], pathname);
  const [status, setStatus] = useState<MasseyImportStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (t: string) => {
    setStatus(await getMasseyImportStatus(t));
    // The header's count is a separate read; tell it to take another.
    window.dispatchEvent(new Event(MASSEY_REVIEW_CHANGED));
  }, []);

  useEffect(() => {
    if (!token) {
      router.replace(loginHrefHere());
      return;
    }
    if (!allowed) return;
    load(token).catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'));
  }, [token, allowed, router, load]);

  async function act(fn: (t: string) => Promise<unknown>) {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await fn(token);
      await load(token);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }
  const mark = (items: MasseyReviewItem[], reviewed: boolean) =>
    act((t) => reviewMasseyItems(t, items.map((i) => i.id), reviewed));
  const checkNow = () =>
    act(async (t) => {
      // The reload says how it went: the last-check line, or a problem at the top.
      await runMasseyImport(t);
    });

  if (!token) return null;
  if (!allowed) return <AccessDenied />;

  const open = status?.items.filter((i) => !i.reviewedAt) ?? [];
  const done = status?.items.filter((i) => i.reviewedAt) ?? [];

  return (
    <main className="feed-home">
      <div className="masthead">
        <span className="masthead-kicker">Console</span>
        <h1 className="masthead-title">Ratings review</h1>
        <p className="masthead-standfirst">
          Massey’s file is checked every Tuesday morning. Ratings update by themselves. New
          schools and changed names, conferences or organizations are listed here and never
          applied automatically.
        </p>
      </div>

      {error && <div className="error" role="alert">{error}</div>}
      {!status && !error && <div className="card muted">Loading…</div>}

      {status && (
        <>
          {status.problems.map((p) => (
            <div key={p} className="error ratings-review__alert" role="alert">{p}</div>
          ))}

          <section className="card">
            <p className="ratings-review__line" role="status">
              {status.lastRun
                ? `Last check ${moment(status.lastRun.finishedAt)} ET: ${status.lastRun.detail}.`
                : 'No check has been recorded yet.'}
            </p>
            <button type="button" className="link-btn" disabled={busy} onClick={checkNow}>
              {busy ? 'Working…' : 'Check now'}
            </button>
          </section>

          {open.length === 0 && (
            <div className="results-empty">
              <p className="results-empty__title">Nothing waiting for review</p>
              <p className="results-empty__hint">New findings will show as a count on Console.</p>
            </div>
          )}

          {KINDS.map(({ kind, title, note }) => {
            const rows = open.filter((i) => i.kind === kind);
            if (rows.length === 0) return null;
            return (
              <section key={kind} className="card">
                <div className="ratings-review__head">
                  <h2>{title} ({rows.length})</h2>
                  <button type="button" className="link-btn" disabled={busy} onClick={() => mark(rows, true)}>
                    {rows.length === 1 ? 'Mark reviewed' : `Mark all ${rows.length} reviewed`}
                  </button>
                </div>
                <p className="muted">{note}</p>
                <ItemTable rows={rows} busy={busy} onMark={(i) => mark([i], true)} />
              </section>
            );
          })}

          {done.length > 0 && (
            <details className="card">
              <summary>Reviewed, and still true ({done.length})</summary>
              <p className="muted">
                Reviewing does not change a school. These come back to the list if Massey
                changes them again.
              </p>
              <ItemTable rows={done} busy={busy} onMark={(i) => mark([i], false)} />
            </details>
          )}
        </>
      )}
    </main>
  );
}

function ItemTable({ rows, busy, onMark }: {
  rows: MasseyReviewItem[];
  busy: boolean;
  onMark: (item: MasseyReviewItem) => void;
}) {
  return (
    <div className="ratings-review__scroll">
      <table className="report-table">
        <thead>
          <tr>
            <th>School</th>
            <th>What Massey says</th>
            <th>{rows[0].reviewedAt ? 'Reviewed' : 'Waiting'}</th>
            <th><span className="sr-only">Action</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <tr key={i.id}>
              <td>
                {i.school}
                <span className="ratings-review__sub">{LEAGUE[i.league]} · Massey {i.providerId}</span>
              </td>
              <td>{i.detail}</td>
              <td>{i.reviewedAt ? `${day(i.reviewedAt)}, ${i.reviewedBy}` : waiting(i.firstSeenAt)}</td>
              <td>
                <button
                  type="button"
                  className="link-btn"
                  disabled={busy}
                  aria-label={`${i.reviewedAt ? 'Put back' : 'Mark reviewed'}: ${i.school}, ${LEAGUE[i.league]}`}
                  onClick={() => onMark(i)}
                >
                  {i.reviewedAt ? 'Put back' : 'Mark reviewed'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
