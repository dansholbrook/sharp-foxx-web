'use client';

// RESULTS REVIEW (admin): what the hourly Sidearm settle job could not enter by itself, and
// whether the job is working. Its count sits on Console (nav.tsx). Backend:
// GET /sports-data/sidearm-settle/status (sharp-foxx-api sidearm-settle.service.ts).
//
//   Awaiting a result   only one school reports the game. Its box score is already stored, so a
//                       Square Bingo card grades the moment the result is entered. The result
//                       is shown exactly as PATCH /events/:id/result takes it. "Enter this
//                       result" asks the API to enter the result it stored for that row
//                       (POST /sports-data/sidearm-settle/items/:id/enter): the same method as
//                       the PATCH route, the same graders. The API refuses if the game already
//                       has a final or is no longer waiting, so a stale page cannot overwrite
//                       one. The page sends only the row's id, with the signed-in admin's token.
//   Refused             a check failed; the reason says which.
//   Cannot be settled   a school the job cannot settle (no Sidearm site): one row per school.
//
// "Mark reviewed" records that a person looked, and takes the row off the count. It enters
// nothing and changes no game.
//
// Below the results: the daily schedule ingest's games missing from our schedule, grouped by the
// opponent's website (missing-games.tsx; GET /sports-data/sidearm-ingest/status). Same review
// list, same count on Console.

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { loginHrefHere } from '../safe-next';
import { useAuth } from '../auth-context';
import { AccessDenied } from '../nav';
import { canAccess } from '../roles';
import { MissingGames } from './missing-games';
import {
  etDateTime,
  getIngestStatus,
  IngestStatus,
  runIngestNow,
  getSettleStatus,
  reviewSettleItems,
  runSettleNow,
  SETTLE_REVIEW_CHANGED,
  SettleItem,
  SettleStatus,
  enterSettleResult,
} from '../api';

const day = (iso: string | null) => (iso ? etDateTime(iso, { weekday: 'short', month: 'short', day: 'numeric' }) || iso : '');
const moment = (iso: string) =>
  etDateTime(iso, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) || iso;
// A women's game plays quarters.
const quarter = (p: number) => (p <= 4 ? `Q${p}` : `OT${p - 4}`);
const half = (p: number) => (p === 1 ? '1st half' : p === 2 ? '2nd half' : `OT${p - 2}`);

const named = (i: SettleItem) => (i.gameWord ? `${i.gameWord}: ${i.title}` : i.title);

function waiting(iso: string): string {
  const hours = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return 'under an hour';
  if (hours < 24) return hours === 1 ? '1 hour' : `${hours} hours`;
  const days = Math.floor(hours / 24);
  return days === 1 ? '1 day' : `${days} days`;
}

export default function ResultsReviewPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { token, user } = useAuth();
  const allowed = canAccess(user?.roles ?? [], pathname);
  const [status, setStatus] = useState<SettleStatus | null>(null);
  const [ingest, setIngest] = useState<IngestStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (t: string) => {
    const [s, i] = await Promise.all([getSettleStatus(t), getIngestStatus(t)]);
    setStatus(s);
    setIngest(i);
    // The header's count is a separate read; tell it to take another.
    window.dispatchEvent(new Event(SETTLE_REVIEW_CHANGED));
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
      // A refusal usually means the page was stale (say, the game got its final meanwhile):
      // show what is true now, with the message above it.
      await load(token).catch(() => {});
    } finally {
      setBusy(false);
    }
  }
  const mark = (items: SettleItem[], reviewed: boolean) =>
    act((t) => reviewSettleItems(t, items.map((i) => i.id), reviewed));
  const runNow = () => act((t) => runSettleNow(t));
  const runIngest = () => act((t) => runIngestNow(t));
  const enter = (i: SettleItem) => {
    if (!i.eventId || !i.patchBody) return;
    const b = i.patchBody;
    const ok = window.confirm(
      `Enter the final for ${named(i)}: ${b.awayScore}-${b.homeScore} (away-home)?\n\n`
      + 'This is the same as PATCH /events/:id/result. Picks, contests and Square Bingo cards on this game are graded from it.',
    );
    // On success the reload drops the row (the game is final); on a 409 the message says why.
    if (ok) act((t) => enterSettleResult(t, i.id));
  };

  if (!token) return null;
  if (!allowed) return <AccessDenied />;

  const open = status?.items.filter((i) => !i.reviewedAt) ?? [];
  const done = status?.items.filter((i) => i.reviewedAt) ?? [];
  const awaiting = open.filter((i) => i.kind === 'awaiting_result');
  const refused = open.filter((i) => i.kind === 'refused');
  const cannot = open.filter((i) => i.kind === 'cannot_settle');

  return (
    <main className="feed-home">
      <div className="masthead">
        <span className="masthead-kicker">Console</span>
        <h1 className="masthead-title">Results review</h1>
        <p className="masthead-standfirst">
          Every hour, games that both schools report the same way are entered automatically. A
          game only one school reports is listed here with the result to enter. Its box score
          is already stored, so cards grade as soon as you enter it.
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
            {!status.enabled && (
              <p className="ratings-review__line">
                The hourly job is off on this server (SIDEARM_SETTLE_ENABLED). You can still run it here.
              </p>
            )}
            <p className="ratings-review__line" role="status">
              {status.lastRun
                ? `Last run ${moment(status.lastRun.finishedAt)} ET (${status.lastRun.trigger === 'admin' ? 'by hand' : 'scheduled'}): ${status.lastRun.detail}`
                : 'No run has been recorded yet.'}
            </p>
            <button type="button" className="link-btn" disabled={busy} onClick={runNow}>
              {busy ? 'Working…' : 'Run now'}
            </button>
          </section>

          {open.length === 0 && (ingest?.items.filter((i) => !i.reviewedAt).length ?? 0) === 0 && (
            <div className="results-empty">
              <p className="results-empty__title">Nothing waiting on you</p>
              <p className="results-empty__hint">A game that needs you will show as a count on Console.</p>
            </div>
          )}

          {awaiting.length > 0 && (
            <section className="card">
              <div className="ratings-review__head">
                <h2>Awaiting a result ({awaiting.length})</h2>
              </div>
              <p className="muted">Only one school reports these games, so the job does not enter them. Check the box score, then enter it.</p>
              {awaiting.map((i) => (
                <article key={i.id} className="results-review__game">
                  <h3 className="results-review__title">{named(i)}<span className="ratings-review__sub">{day(i.scheduledAt)} · waiting {waiting(i.firstSeenAt)}</span></h3>
                  {i.patchBody && (
                    <p className="results-review__final">
                      Final {i.patchBody.awayScore}-{i.patchBody.homeScore} (away-home)
                      {i.patchBody.periodScores.length > 0 && (
                        <span className="ratings-review__sub">
                          {i.patchBody.periodScores.map((p) => `${(i.gameWord === "Women's" ? quarter : half)(p.period)} ${p.away}-${p.home}`).join(' · ')}
                        </span>
                      )}
                    </p>
                  )}
                  <p className="muted">{i.reason}</p>
                  <Sources item={i} />
                  {i.patchBody && i.eventId && (
                    <details>
                      <summary>PATCH body</summary>
                      <pre className="results-review__body">{`PATCH /events/${i.eventId}/result\n${JSON.stringify(i.patchBody, null, 2)}`}</pre>
                    </details>
                  )}
                  <div className="results-review__actions">
                    <button type="button" disabled={busy || !i.patchBody} onClick={() => enter(i)}>Enter this result</button>
                    <button type="button" className="link-btn" disabled={busy} onClick={() => mark([i], true)}>Mark reviewed</button>
                  </div>
                </article>
              ))}
            </section>
          )}

          {refused.length > 0 && (
            <section className="card">
              <div className="ratings-review__head">
                <h2>Refused ({refused.length})</h2>
                <button type="button" className="link-btn" disabled={busy} onClick={() => mark(refused, true)}>
                  {refused.length === 1 ? 'Mark reviewed' : `Mark all ${refused.length} reviewed`}
                </button>
              </div>
              <p className="muted">A check failed, so nothing was entered. The job tries again every hour; these clear by themselves once it succeeds.</p>
              <ItemTable rows={refused} busy={busy} onMark={(i) => mark([i], true)} />
            </section>
          )}

          {cannot.length > 0 && (
            <section className="card">
              <div className="ratings-review__head">
                <h2>Cannot be settled here ({cannot.length})</h2>
              </div>
              <p className="muted">The job cannot read a result for these schools’ home games. Enter them by hand. One row per school, however many games.</p>
              <ItemTable rows={cannot} busy={busy} onMark={(i) => mark([i], true)} />
            </section>
          )}

          {done.length > 0 && (
            <details className="card">
              <summary>Reviewed, and still open ({done.length})</summary>
              <p className="muted">Reviewing enters nothing. A row comes back if what the job finds changes.</p>
              <ItemTable rows={done} busy={busy} onMark={(i) => mark([i], false)} />
            </details>
          )}

          {ingest && (
            <MissingGames
              status={ingest} token={token} busy={busy} act={act} runNow={runIngest}
              mark={(ids, reviewed) => act((t) => reviewSettleItems(t, ids, reviewed))}
            />
          )}
        </>
      )}
    </main>
  );
}

function Sources({ item }: { item: SettleItem }) {
  if (item.sources.length === 0) return null;
  return (
    <p className="ratings-review__sub">
      {item.sources.map((s, n) => (
        <span key={s.url}>
          {n > 0 && ' · '}
          <a href={s.url} target="_blank" rel="noreferrer">{s.site} box score</a> {s.finalAway}-{s.finalHome}
        </span>
      ))}
    </p>
  );
}

function ItemTable({ rows, busy, onMark }: { rows: SettleItem[]; busy: boolean; onMark: (item: SettleItem) => void }) {
  return (
    <div className="ratings-review__scroll">
      <table className="report-table">
        <thead>
          <tr>
            <th>{rows[0].kind === 'cannot_settle' ? 'School' : 'Game'}</th>
            <th>Why</th>
            <th>{rows[0].reviewedAt ? 'Reviewed' : 'Waiting'}</th>
            <th><span className="sr-only">Action</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <tr key={i.id}>
              <td>
                {named(i)}
                <span className="ratings-review__sub">
                  {i.kind === 'cannot_settle'
                    ? `${i.eventIds.length} game${i.eventIds.length === 1 ? '' : 's'}`
                    : day(i.scheduledAt)}
                </span>
              </td>
              <td>{i.reason}<Sources item={i} /></td>
              <td>{i.reviewedAt ? `${day(i.reviewedAt)}, ${i.reviewedBy}` : waiting(i.firstSeenAt)}</td>
              <td>
                <button
                  type="button"
                  className="link-btn"
                  disabled={busy}
                  aria-label={`${i.reviewedAt ? 'Put back' : 'Mark reviewed'}: ${named(i)}`}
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
