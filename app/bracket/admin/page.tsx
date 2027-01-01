'use client';

// NFL BRACKET: STAFF (2027-01-01). The seed check before the bracket opens, and the winner of a
// playoff game that is canceled for good.
//   * The job proposes the 14 seeds from our standings once the regular season is complete
//     and notifies staff (bracket_seeds_ready, which links here). Nothing opens until someone
//     confirms here. A seed can be changed first; the job stops refreshing the proposal then.
//   * Confirming opens the bracket when all six Wild Card games are in our schedule. If they
//     are not in yet, it says so and the job opens it when they arrive; or give a close time.
//   * Scoring (points a round, points for the top places and the top 10%) comes from the API's settings when
//     the bracket is made and shows here.
// Backend: GET /brackets/nfl/admin, POST /brackets/nfl/admin/seeds, POST /brackets/nfl/admin/:id/winner.
// With NFL_BRACKET_ENABLED off the API 404s and this says so.
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { confirmNflBracketSeeds, etDateTime, getNflBracketAdmin, NflBracketAdmin, NflSeed, setNflBracketWinner } from '../../api';
import { useAuth } from '../../auth-context';
import { AccessDenied } from '../../nav';
import { canAccess } from '../../roles';
import { loginHrefHere } from '../../safe-next';

const at = (iso: string | null | undefined) => (iso ? etDateTime(iso, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true }) : '—');

export default function NflBracketAdminPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { token, user } = useAuth();
  const allowed = canAccess(user?.roles ?? [], pathname);
  const [s, setS] = useState<NflBracketAdmin | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [seeds, setSeeds] = useState<NflSeed[]>([]);
  const [closesAt, setClosesAt] = useState('');

  const load = useCallback(async (t: string) => {
    const x = await getNflBracketAdmin(t);
    setS(x);
    setSeeds(x.bracket?.teams.map((t) => ({ region: t.region, seed: t.seed, teamId: t.teamId })) ?? x.proposal?.seeds ?? []);
  }, []);
  useEffect(() => {
    if (!token) { router.replace(loginHrefHere()); return; }
    if (!allowed) return;
    load(token).catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'));
  }, [token, allowed, router, load]);

  async function act(fn: (t: string) => Promise<NflBracketAdmin>) {
    if (!token) return;
    setBusy(true); setError(null); setNote(null);
    try {
      const r = await fn(token);
      setNote(r.opened ? 'Confirmed. The bracket is open.' : r.notOpenedBecause ? `Confirmed. Not open yet: ${r.notOpenedBecause}` : 'Saved.');
      await load(token);
    } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong'); } finally { setBusy(false); }
  }

  const b = s?.bracket ?? null;
  const name = useMemo(() => new Map((s?.standings ?? []).map((t) => [t.teamId, t.name])), [s]);
  const canEdit = !b || b.status === 'draft';
  const dup = new Set(seeds.map((x) => x.teamId)).size !== seeds.length;

  if (!token) return null;
  if (!allowed) return <AccessDenied />;
  return (
    <main>
      <h1>Playoff Bracket Challenge</h1>
      <p className="muted">The 14 seeds come from our standings. Check them here before the bracket opens. Picks close at the first Wild Card kickoff in our schedule.</p>
      {error && <div className="error">{error.startsWith('404') ? 'The Playoff Bracket is off (NFL_BRACKET_ENABLED).' : error}</div>}
      {note && <p role="status"><b>{note}</b></p>}
      {!s && !error && <p className="muted">Loading…</p>}
      {s && (
        <>
          <p className="muted">Job: {s.job.allowed ? 'on' : `off (${s.job.reason})`} · Season {s.season ?? '—'}</p>
          {b ? (
            <p>
              <b>{b.title}</b> · {b.status}{b.status === 'draft' && b.seedsConfirmedAt ? ' (confirmed, waiting to open)' : ''} · {b.entries} brackets ·
              closes {at(b.closesAt)}{b.closesAtByAdmin ? ' (set here)' : ''} · Wild Card games found {b.firstRoundGamesFound}/6
            </p>
          ) : <p className="muted">No bracket yet for this season.{s.proposal && !s.proposal.complete ? ' The regular season is not over in our standings.' : ''}</p>}
          <p className="muted">
            <b>Second Chance</b> (the last 7 games, nothing to do here): {s.secondChance
              ? <>{s.secondChance.status} · {s.secondChance.entries} brackets · closes {at(s.secondChance.closesAt)}.</>
              : 'opens by itself once the last Wild Card game is final and the Divisional games are in our schedule.'}
            {' '}A winner you set below counts in both brackets.
          </p>
          {b && <p className="muted">Bracket score: {b.rounds.map((r) => `${r.name} ${r.points}`).join(' · ')} (perfect {b.maxPoints}) · Points won: places {b.awards.places.join(' / ') || 'none'}, top {b.awards.topPercent}% {b.awards.topPoints}{b.awards.payScore ? ', and every fan’s own score' : ''} · paid {b.payAfterHours}h after the Big Game</p>}

          {(b?.problems.length ?? 0) + (s.proposal?.problems.length ?? 0) > 0 && (
            <div className="error"><b>Check these:</b><ul>{[...(b?.problems ?? []), ...(b ? [] : s.proposal?.problems ?? [])].map((p) => <li key={p}>{p}</li>)}</ul></div>
          )}

          <h2>Seeds</h2>
          {seeds.length === 0 ? <p className="muted">Nothing to check yet.</p> : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24 }}>
              {(['AFC', 'NFC'] as const).map((region) => (
                <table key={region} className="queue-table">
                  <thead><tr><th colSpan={2}>{region}</th></tr></thead>
                  <tbody>
                    {seeds.filter((x) => x.region === region).sort((p, q) => p.seed - q.seed).map((x) => (
                      <tr key={x.seed}>
                        <td>{x.seed}</td>
                        <td>
                          {canEdit ? (
                            <select value={x.teamId} disabled={busy} onChange={(e) => setSeeds((all) => all.map((y) => (y.region === region && y.seed === x.seed ? { ...y, teamId: e.target.value } : y)))}>
                              {(s.standings ?? []).filter((t) => t.conference === region).map((t) => (
                                <option key={t.teamId} value={t.teamId}>{t.name} ({t.record}{t.rank ? `, ${t.rank}` : ''})</option>
                              ))}
                            </select>
                          ) : name.get(x.teamId) ?? b?.teams.find((t) => t.teamId === x.teamId)?.name ?? x.teamId}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </div>
          )}
          {canEdit && seeds.length === 14 && (
            <div style={{ marginTop: 16 }}>
              <label>Close at (only if the Wild Card games are not in our schedule): <input type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} /></label>
              <div style={{ marginTop: 12 }}>
                <button type="button" disabled={busy || dup} onClick={() => void act((t) => confirmNflBracketSeeds(t, {
                  ...(b ? { contestId: b.id } : { season: s.season ?? undefined }), seeds,
                  ...(closesAt ? { closesAt: new Date(closesAt).toISOString() } : {}),
                }))}>{busy ? 'Saving…' : b?.seedsConfirmedAt ? 'Save and try to open' : 'Confirm seeds and open'}</button>
                {dup && <span className="error"> A team is in two places.</span>}
              </div>
            </div>
          )}

          {b && b.status !== 'draft' && <CanceledGames s={s} busy={busy} act={act} />}
        </>
      )}
    </main>
  );
}

// A playoff game canceled for good: staff say who goes through. A final score always wins over this.
function CanceledGames({ s, busy, act }: { s: NflBracketAdmin; busy: boolean; act: (fn: (t: string) => Promise<NflBracketAdmin>) => Promise<void> }) {
  const b = s.bracket!;
  const team = (id: string | null) => b.teams.find((t) => t.teamId === id)?.name ?? '—';
  const open = b.games.filter((g) => g.teams[0] && g.teams[1] && (!g.winner || g.decidedBy === 'admin'));
  const [reason, setReason] = useState('');
  return (
    <>
      <h2>Games still to be decided</h2>
      <p className="muted">Only for a game that will not be played. A final score in the feed always counts instead.</p>
      {open.length === 0 ? <p className="muted">None.</p> : (
        <table className="queue-table">
          <thead><tr><th>Game</th><th>Status</th><th>Kickoff</th><th>Winner</th></tr></thead>
          <tbody>
            {open.map((g) => (
              <tr key={g.slot}>
                <td>{team(g.teams[0])} v {team(g.teams[1])}</td>
                <td>{g.status ?? 'not in schedule'}{g.decidedBy === 'admin' ? ' · set here' : ''}</td>
                <td>{at(g.kickoff)}</td>
                <td>
                  {[0, 1].map((i) => (
                    <button key={i} type="button" disabled={busy || reason.trim().length < 3 || g.winner === g.teams[i]}
                      onClick={() => void act((t) => setNflBracketWinner(t, b.id, { winnerTeamId: g.teams[i]!, loserTeamId: g.teams[1 - i]!, reason: reason.trim() }))}>
                      {team(g.teams[i])}
                    </button>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {open.length > 0 && <label style={{ display: 'block', marginTop: 8 }}>Reason (shown in the log): <input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="e.g. League canceled the game" /></label>}
      {b.overrides.length > 0 && <p className="muted">Set here: {b.overrides.map((o) => `${team(o.winnerTeamId)} over ${team(o.loserTeamId)} (${o.reason})`).join('; ')}</p>}
    </>
  );
}
