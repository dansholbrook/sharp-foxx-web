'use client';

// The SQUARES surface for /contests/[id] when type==='squares'. A squares
// contest IS a contest (the chassis owns enter/leaderboard, shared with pick'em),
// but its body is the GRID — the whole reason this surface exists — rather than a
// pick sheet. This component owns the boards read, the tap-to-claim /
// tap-to-release gameplay, the digit reveal at lock, and the per-period prize
// table with its live win treatment.
//
// v2 — MULTI-BOARD. A contest runs UNLIMITED boards that fill STRICTLY ONE AT A
// TIME: board 2 accepts nothing until board 1's 100 squares are gone, and filling
// square #100 spawns the next board. So the surface gains a BOARD SWITCHER, and
// the single most important thing the UI has to make obvious is WHICH BOARD YOUR
// TAP LANDS ON — only the 'filling' board's cells are tappable, it is labelled
// "← you are here", and switching to a full/locked board puts the grid in a
// read-only mode with an explicit note. The client never sends a board id (the
// server routes claims to the filling board); the switcher is pure navigation.
//
// At game start every board locks AS-IS. A partially-filled board plays with its
// holes and SHARPFOXX OWNS the unclaimed squares — rendered with a subtle fox
// mark. If an SF-owned square wins a period, the prize is DEDICATED TO THE NEXT
// PROMOTION: shown as such in the results, paid to nobody, never kept.
//
// POINTS ONLY: entering is FREE (the chassis entry row is just leaderboard
// presence); each claimed square spends config.squareCost through the ledger, so
// the ⚡ chip moves on claim and release, never on enter. Mobile-first — the grid
// is a phone activity, so cells are thumb-sized and the whole 11-column board
// fits a 390px screen (scrolling only as a last resort), and the switcher wraps.

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../auth-context';
import { useAgeGate } from '../../age-gate';
import { usePoints } from '../../points-context';
import { EntryAdvisoryNotice } from '../../entry-advisory';
import {
  entryRefusal,
  getSquaresGrid,
  claimSquare,
  releaseSquare,
  enterContest,
  points,
  squaresPeriodLabel,
  etDateTime,
  ContestDetail,
  SquaresGrid,
  SquaresBoard as SquaresBoardData,
  SquaresBoardRow,
  SquaresPrizeRow,
  SquaresClaim,
  startLabel,
} from '../../api';
import { fanError } from '../../fan-error';

// Poll the grid on the same cadence the pick'em scorecard uses while the game is
// LIVE — scores and freshly-landed winning squares both move courtside, so a
// gentle refresh keeps the board honest without a socket. 30s: cheap.
const LIVE_POLL_MS = 30_000;
// How many boards the list starts with, and adds each time the fan scrolls to its end.
const LIST_STEP = 30;
const LIST_MAX = 1500;   // the API's own limit

// Match the app's ET date+time treatment used across the game/contest surfaces.
// Labelled: kickoff is when the grid locks and the numbers get drawn.
function formatWhen(iso: string): string {
  return (
    etDateTime(iso, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      zone: true,
    }) || iso
  );
}

// A short badge for a claimed square: app/initials.ts (the header's avatar uses it too).
export { initials } from '../../initials';
import { initials } from '../../initials';

const key = (row: number, col: number) => `${row},${col}`;

// The switcher's status word for a board. 'filling' is the only claimable state,
// and it is the one the fan needs to spot instantly.
function boardStatusLabel(b: SquaresBoardRow): string {
  switch (b.status) {
    case 'filling':
      return 'Filling';
    case 'full':
      return 'Full';
    case 'locked':
      return 'Locked';
    case 'settled':
      return 'Settled';
    default:
      return '';
  }
}

// ---------------------------------------------------------------------------
// The per-period prize table row (for ONE board)
// ---------------------------------------------------------------------------

function PrizeRow({ row, meId }: { row: SquaresPrizeRow; meId: string | undefined }) {
  const label = squaresPeriodLabel(row.period);

  if (row.status === 'pending') {
    return (
      <li className="sqprize__row">
        <span className="sqprize__period">{label}</span>
        <span className="sqprize__pool">{points(row.prospectivePool)} pts</span>
        <span className="sqprize__status sqprize__status--pending">Pending</span>
      </li>
    );
  }

  // Graded: 'won' (a fan owned the winning square) or 'dedicated' (it landed on a
  // SharpFoxx square, so the prize goes to the next promotion — never paid out,
  // never kept).
  const won = row.status === 'won';
  const mineWon = won && row.winner?.userId === meId;
  return (
    <li
      className={`sqprize__row${won ? ' sqprize__row--won' : ''}${
        !won ? ' sqprize__row--dedicated' : ''
      }`}
    >
      <span className="sqprize__period">{label}</span>
      <span className="sqprize__pool">
        {won ? `${points(row.pointsPaid)} pts` : `${points(row.basePoints)} pts`}
        <span className="sqprize__digits">
          {' '}
          · {row.awayDigit}–{row.homeDigit}
        </span>
      </span>
      {won ? (
        <span className="sqprize__status sqprize__status--won">
          {mineWon ? 'You won' : row.winner?.displayName ?? 'Winner'}
        </span>
      ) : (
        <span className="sqprize__status sqprize__status--dedicated">
          <span className="sqprize__fox" aria-hidden="true">
            🦊
          </span>
          {/* Plain words (2026-12-29); the server's note said "dedicated to the next promotion". */}
          SharpFoxx square, no points paid
        </span>
      )}
    </li>
  );
}

// ---------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------

export function SquaresBoard({ contest, onMatchup }: {
  contest: ContestDetail;
  // Tells the page the two teams' short names once the grid has loaded, so its title
  // reads "San Diego State at UCLA" rather than the stored contest title (2026-12-29).
  // The page heading's words: the short matchup, and one line under it (2026-12-29).
  onMatchup?: (m: { away: string; home: string; lede: string | null }) => void;
}) {
  const { token, user } = useAuth();
  const { runGated } = useAgeGate();
  const { applyBalance } = usePoints();

  const [grid, setGrid] = useState<SquaresGrid | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Which board the switcher is showing. null = "follow the contest" (the filling
  // board, or the last board once everything has locked). A fan who has
  // deliberately switched to look at board 1 keeps that view across polls.
  const [viewBoard, setViewBoard] = useState<number | null>(null);

  // Entering is transparent: the first claim enters the contest if we haven't,
  // so one tap never errors with "not entered". Seed from the detail read.
  const [entered, setEntered] = useState(contest.myEntry != null);

  // Per-cell transient UI. claimingCells: which squares have a claim in flight
  // (disabled + spinner). shakeCell: the square that a 409 revealed was taken by
  // someone else (a one-shot shake). pendingRelease: a two-step release confirm.
  // All three are keyed by BOARD + cell, so switching boards mid-flight can't
  // paint a spinner on the wrong grid.
  const [claimingCells, setClaimingCells] = useState<Set<string>>(new Set());
  const [shakeCell, setShakeCell] = useState<string | null>(null);
  const [pendingRelease, setPendingRelease] = useState<{ row: number; col: number } | null>(
    null,
  );
  const [releasing, setReleasing] = useState(false);
  // A board-level message bar for the outcomes that don't belong on one cell:
  // insufficient points, "square taken", a release refund note, a board fill.
  const [notice, setNotice] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);

  const shakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ONE BOARD AT A TIME (2027-01-02): each read brings the board on screen and the start of
  // the list. Boards already opened are kept, so going back to one is instant.
  const listSize = useRef(LIST_STEP);
  // The board every read asks for; the one on screen once its answer is in. null follows the action.
  const want = useRef<number | null>(null);
  const asked = useRef(0);
  const [opening, setOpening] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);

  // Only the newest answer counts: a slow one must not paint over what came after it.
  const load = useCallback(async () => {
    if (!token) return;
    const me = ++asked.current;
    const n = want.current;
    const g = await getSquaresGrid(token, contest.id, listSize.current, n);
    if (me !== asked.current) return;
    setGrid((was) => {
      const got = new Set(g.boards.map((b) => b.boardNumber));
      const kept = was?.contestId === g.contestId ? was.boards.filter((b) => !got.has(b.boardNumber)) : [];
      return { ...g, boards: [...kept, ...g.boards] };
    });
    setViewBoard(n);
  }, [token, contest.id]);

  // Silent reload (no loading flash) — used by the live poll and after a "taken"
  // 409, so the cell flips to its real owner.
  const refresh = useCallback(async () => {
    try {
      await load();
    } catch {
      /* keep the prior grid; a transient read failure isn't worth blanking it */
    }
  }, [load]);

  // Initial load.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    load()
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load grid');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      asked.current += 1;
    };
  }, [token, load]);

  // A tap in the list: fetch that board, then show it.
  const top = useRef<HTMLDivElement | null>(null);
  const openBoard = useCallback(async (n: number) => {
    setPendingRelease(null);
    setNotice(null);
    setOpening(n);
    const was = want.current;
    want.current = n;
    try {
      await load();
      top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } catch (err) {
      want.current = was;
      setNotice({ kind: 'error', text: fanError(err instanceof Error ? err.message : 'Could not open that board') });
    } finally {
      setOpening((o) => (o === n ? null : o));
    }
  }, [load]);

  const listed = grid?.list?.length ?? 0;
  const more = !!grid?.list && listed < Math.min(grid.totalBoards, LIST_MAX);
  const addBoards = useCallback(async () => {
    if (adding) return;
    const was = listSize.current;
    setAdding(true);
    listSize.current = Math.min(LIST_MAX, was + LIST_STEP);
    try {
      await load();
    } catch {
      listSize.current = was;
    } finally {
      setAdding(false);
    }
  }, [adding, load]);

  // The end of the list coming into view asks for more. It is a button too, for a keyboard.
  const listBox = useRef<HTMLUListElement | null>(null);
  const listEnd = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!more || !listEnd.current || !listBox.current) return;
    const seen = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) void addBoards(); }, { root: listBox.current, rootMargin: '80px' });
    seen.observe(listEnd.current);
    return () => seen.disconnect();
  }, [more, listed, addBoards]);

  const shortAway = grid?.event?.awayShort ?? grid?.event?.awayTeam ?? null;
  const shortHome = grid?.event?.homeShort ?? grid?.event?.homeTeam ?? null;
  // One line: when, the price and what the final pays -- the stored description said it in three.
  const ledeEv = grid?.event;
  const ledeFinal = grid?.prizeTable.find((p) => String(p.period) === 'final')?.points ?? null;
  const lede = grid
    ? [ledeEv?.status === 'final' ? 'Final' : ledeEv?.status === 'live' ? 'Live now' : ledeEv ? startLabel(ledeEv.scheduledAt, ledeEv.startTimeTba, formatWhen) : null,
      grid.squareCost > 0 ? `${points(grid.squareCost)} pts a square` : 'Free',
      ledeFinal != null ? `the final score wins ${points(ledeFinal)}` : null].filter(Boolean).join(' · ')
    : null;
  useEffect(() => {
    if (shortAway && shortHome) onMatchup?.({ away: shortAway, home: shortHome, lede });
  }, [shortAway, shortHome, lede, onMatchup]);

  // Live poll — only while the contest is LIVE (open boards change only on the
  // fan's own taps; final boards are settled), mirroring the scorecard.
  const live = grid?.status === 'live';
  useEffect(() => {
    if (!live || !token) return;
    const timer = setInterval(() => void refresh(), LIVE_POLL_MS);
    return () => clearInterval(timer);
  }, [live, token, refresh]);

  useEffect(
    () => () => {
      if (shakeTimer.current) clearTimeout(shakeTimer.current);
    },
    [],
  );

  // The board on screen. Default (viewBoard null) follows the action: the board
  // that's filling, or — once the contest locks and nothing is filling — the last
  // board, which is the partially-filled one everybody wants to see.
  const boards = grid?.boards ?? [];
  const defaultBoardNumber =
    grid?.currentBoardNumber ?? grid?.shownBoardNumber ?? (boards.length ? boards[boards.length - 1].boardNumber : null);
  const shownNumber = viewBoard ?? defaultBoardNumber;
  const board = boards.find((b) => b.boardNumber === shownNumber) ?? boards[0] ?? null;

  // Claims on the SHOWN board indexed for O(1) cell lookup.
  const claimMap = useMemo(() => {
    const m = new Map<string, SquaresClaim>();
    if (board) for (const c of board.claimed) m.set(key(c.row, c.col), c);
    return m;
  }, [board]);

  // Winning squares on the SHOWN board. 'won' rows get the green treatment;
  // 'dedicated' rows (SharpFoxx's square hit) get their own, so a fan can see the
  // digits landed there without it reading as somebody's payday.
  const winMap = useMemo(() => {
    const m = new Map<string, { dedicated: boolean; winnerId?: string }>();
    if (board) {
      for (const p of board.prizeTable) {
        if (p.status === 'won') {
          m.set(key(p.winningSquare.row, p.winningSquare.col), {
            dedicated: false,
            winnerId: p.winner?.userId,
          });
        } else if (p.status === 'dedicated') {
          m.set(key(p.winningSquare.row, p.winningSquare.col), { dedicated: true });
        }
      }
    }
    return m;
  }, [board]);

  // The caller's total winnings across EVERY board — a fan can hold squares on
  // several, and the header callout is their whole take from this contest.
  const myWinnings = useMemo(() => {
    if (!grid || !user) return 0;
    if (grid.myWinnings != null) return grid.myWinnings;
    let sum = 0;
    for (const b of grid.boards) {
      for (const p of b.prizeTable) {
        if (p.status === 'won' && p.winner?.userId === user.id) sum += p.pointsPaid;
      }
    }
    return sum;
  }, [grid, user]);

  // A squares board IS one game, so the conflict refusal closes the whole grid
  // rather than any subset of it — there is no partial version of this on this
  // surface the way there is on a parlay slate.
  //
  // GUARDS THE GRID, NOT THE FIELD. This sits above the `if (!grid) return null`
  // below (it has to — hooks ordering), so on every mount there is a beat where
  // there is no payload at all. That is "not loaded yet" and it is nothing like
  // "the server didn't send the advisory"; passing `grid?.entry` flattened the
  // two into one `undefined` and made the second one unreportable. No grid, no
  // advisory to have an opinion about — say so here, and let entryRefusal treat
  // everything it does receive as a payload that owes it a field.
  const covering = grid ? entryRefusal(grid.entry, 'GET /contests/:id/squares') : null;

  // Claims land on the FILLING board, whatever the switcher is showing. Tapping is
  // therefore allowed only when the shown board IS that board.
  //
  // FOLDED IN HERE, AT THE ONE SWITCH, rather than at the cell: `claimable` already
  // drives `sqgrid--readonly`, every cell's `disabled`, and the "tap to claim" half
  // of each cell's aria-label. Adding the term here means the grid greys, goes
  // untappable and stops PROMISING a tap in its accessible names, all from one
  // edit — and a fan on a screen reader isn't invited to do something the board
  // will refuse.
  const claimable =
    grid?.status === 'open' && board?.isCurrent === true && covering === null;

  const cellKey = useCallback(
    (row: number, col: number) => `${board?.boardNumber ?? 0}:${key(row, col)}`,
    [board?.boardNumber],
  );

  const onCellTap = useCallback(
    async (row: number, col: number) => {
      if (!token || !grid || !board || !claimable) return;
      const k = key(row, col);
      const ck = cellKey(row, col);
      const existing = claimMap.get(k);

      // Tapping my own square opens the release confirm; someone else's is inert.
      if (existing) {
        if (existing.mine) {
          setNotice(null);
          setPendingRelease({ row, col });
        }
        return;
      }
      if (claimingCells.has(ck)) return;

      const boardNumber = board.boardNumber;

      // Optimistic: paint the square as mine at once so the tap feels instant.
      setClaimingCells((s) => new Set(s).add(ck));
      setShakeCell(null);
      setNotice(null);
      const patchBoard = (
        g: SquaresGrid,
        fn: (b: SquaresBoardData) => SquaresBoardData,
      ): SquaresGrid => ({
        ...g,
        boards: g.boards.map((b) => (b.boardNumber === boardNumber ? fn(b) : b)),
      });
      const listMine = (g: SquaresGrid, by: number) =>
        g.list?.map((b) => (b.boardNumber === boardNumber ? { ...b, myClaimCount: Math.max(0, b.myClaimCount + by) } : b));
      // The board's count AND the grid's (the "You own" stat reads the grid's, across boards).
      setGrid((g) =>
        g
          ? { ...patchBoard(g, (b) => ({
              ...b,
              claimed: [...b.claimed, { row, col, displayName: null, mine: true }],
              claimedCount: b.claimedCount + 1,
              myClaimCount: b.myClaimCount + 1,
            })), myClaimCount: g.myClaimCount + 1, list: listMine(g, 1) }
          : g,
      );

      // Enter the contest transparently — free, so the wallet doesn't move.
      // Tolerant of a stale "already entered" (our seed flag can lag reality).
      const ensureEntered = async () => {
        if (entered) return;
        try {
          await enterContest(token, contest.id);
        } catch (e) {
          if (!/already entered/i.test(e instanceof Error ? e.message : '')) throw e;
        }
        setEntered(true);
      };

      try {
        // THE WHOLE LADDER goes through the 18+ gate, not just the claim: the
        // first gated call here is the transparent enterContest inside
        // ensureEntered, so wrapping claimSquare alone would let the 403 escape
        // as a generic error. Re-running the ladder after an attestation is
        // safe — ensureEntered tolerates an "already entered" 409. The
        // optimistic square stays painted while the prompt is open.
        const res = await runGated(async () => {
          await ensureEntered();
          try {
            return await claimSquare(token, contest.id, { row, col });
          } catch (e) {
            // Belt-and-braces: if the claim 403s for a missing entry (our flag was
            // wrong), enter and retry once so a first tap never dead-ends.
            if (/enter the contest/i.test(e instanceof Error ? e.message : '')) {
              await enterContest(token, contest.id).catch(() => {});
              setEntered(true);
              return await claimSquare(token, contest.id, { row, col });
            }
            throw e;
          }
        });
        if (res.balance != null) applyBalance(res.balance);
        setGrid((g) =>
          g ? patchBoard(g, (b) => ({ ...b, myClaimCount: res.myClaimCount })) : g,
        );

        // THE FILL: this claim took square #100 and spawned the next board. Refresh
        // to pick the new board up, follow it, and say so — the fan just closed a
        // board out, which is the most satisfying moment the game has.
        if (res.nextBoardNumber != null) {
          setNotice({
            kind: 'info',
            text: `You filled board ${res.boardNumber}! Board ${res.nextBoardNumber} is now open.`,
          });
          setViewBoard(null); // follow the action onto the new filling board
          want.current = null;
          void refresh();
        }
      } catch (err) {
        // Roll back the optimistic square (its (row,col) was unclaimed before, so
        // it's unique to this tap).
        setGrid((g) =>
          g
            ? { ...patchBoard(g, (b) => ({
                ...b,
                claimed: b.claimed.filter((c) => !(c.row === row && c.col === col)),
                claimedCount: Math.max(0, b.claimedCount - 1),
                myClaimCount: Math.max(0, b.myClaimCount - 1),
              })), myClaimCount: Math.max(0, g.myClaimCount - 1), list: listMine(g, -1) }
            : g,
        );
        const msg = err instanceof Error ? err.message : 'Could not claim that square';
        if (/taken|already/i.test(msg)) {
          // Beaten to it — reload to show the real owner, shake the cell, note it.
          setShakeCell(ck);
          if (shakeTimer.current) clearTimeout(shakeTimer.current);
          shakeTimer.current = setTimeout(() => setShakeCell(null), 600);
          setNotice({ kind: 'info', text: 'That square was just taken — try another.' });
          void refresh();
        } else {
          // Insufficient points, contest locking under the fan, max squares, etc.
          setNotice({ kind: 'error', text: msg });
        }
      } finally {
        setClaimingCells((s) => {
          const n = new Set(s);
          n.delete(ck);
          return n;
        });
      }
    },
    [
      token, grid, board, claimable, claimMap, claimingCells, cellKey, entered,
      contest.id, applyBalance, refresh, runGated,
    ],
  );

  const onConfirmRelease = useCallback(async () => {
    if (!token || !pendingRelease || releasing || !board) return;
    const { row, col } = pendingRelease;
    const boardNumber = board.boardNumber;
    setReleasing(true);
    try {
      const res = await releaseSquare(token, contest.id, { row, col });
      if (res.balance != null) applyBalance(res.balance);
      setGrid((g) =>
        g
          ? {
              ...g,
              myClaimCount: Math.max(0, g.myClaimCount - 1),
              list: g.list?.map((b) => (b.boardNumber === boardNumber ? { ...b, myClaimCount: Math.max(0, b.myClaimCount - 1) } : b)),
              boards: g.boards.map((b) =>
                b.boardNumber === boardNumber
                  ? {
                      ...b,
                      claimed: b.claimed.filter((c) => !(c.row === row && c.col === col)),
                      claimedCount: Math.max(0, b.claimedCount - 1),
                      myClaimCount: Math.max(0, b.myClaimCount - 1),
                    }
                  : b,
              ),
            }
          : g,
      );
      setNotice({
        kind: 'info',
        text: `Square released — ${points(grid?.squareCost ?? 0)} pts refunded.`,
      });
      setPendingRelease(null);
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Could not release' });
      setPendingRelease(null);
      void refresh();
    } finally {
      setReleasing(false);
    }
  }, [token, pendingRelease, releasing, board, contest.id, applyBalance, grid?.squareCost, refresh]);

  if (loading) return <div className="card muted">Loading the grid…</div>;
  if (loadError) return <div className="error">{fanError(loadError)}</div>;
  if (!grid || !board) return null;

  const ev = grid.event;
  // Short names (2026-12-29): "UCLA", not "University of California-Los Angeles
  // Basketball (M)". An older API without them falls back to the raw names.
  const home = ev?.homeShort ?? ev?.homeTeam ?? 'Home';
  const away = ev?.awayShort ?? ev?.awayTeam ?? 'Away';
  // Digits belong to THIS board — each board is randomized independently.
  const revealed = board.rowDigits != null && board.colDigits != null;
  const hasScore = ev?.homeScore != null && ev?.awayScore != null;
  // A locked board that never filled: its empty squares are SharpFoxx's.
  const sfBoard = (board.status === 'locked' || board.status === 'settled') && board.sfOwnedCount > 0;

  const whenLine =
    ev?.status === 'final' ? 'Final' : ev?.status === 'live' ? 'Live' : startLabel(ev?.scheduledAt ?? '', ev?.startTimeTba, formatWhen);

  return (
    <div className="contest-detail__body sqboard" ref={top}>
      {/* ---- Status / digit note ---- */}
      {grid.status === 'draft' && (
        <p className="sqgrid-note muted">This squares board isn&apos;t open yet.</p>
      )}
      {grid.status === 'canceled' && (
        <p className="sqgrid-note muted">This contest was canceled.</p>
      )}

      {/* ---- The conflict refusal. Sits with the status notes, directly above
              the grid it closes, and NOT in the `notice` state below — that one
              is transient and action-driven (set by a claim, cleared by the next
              one), so a standing fact parked in it would be wiped by the first
              tap. The header, the switcher and the prize table above are all
              untouched: someone working this game still wants to see what the
              board pays and how much of it is gone. ---- */}
      {covering && grid.status === 'open' && (
        <EntryAdvisoryNotice refusal={covering} />
      )}

      {claimable && (
        <p className="sqgrid-note muted">
          Tap a square to claim it{grid.squareCost > 0 ? ` (${points(grid.squareCost)} pts)` : ''}, or yours to release it.
        </p>
      )}
      {/* Looking at a closed board while another is taking claims — say so, and
          offer the one tap back to where a claim would actually land.

          NOT WHEN COVERING. `claimable` now carries the conflict refusal too, so
          without this guard a correspondent standing on the CURRENT board would
          be told it was closed and offered a "Go there" jump to the board they
          are already on. The redirect is only honest when the board itself is
          the thing that's shut. */}
      {!claimable && !covering && grid.status === 'open' && grid.currentBoardNumber != null && (
        <p className="sqgrid-note muted">
          Board {board.boardNumber} is {board.status === 'full' ? 'full' : 'closed'} — claims
          land on board {grid.currentBoardNumber}.{' '}
          <button
            type="button"
            className="sqboards__jump"
            onClick={() => void openBoard(grid.currentBoardNumber!)}
          >
            Go there
          </button>
        </p>
      )}
      {revealed && (
        <p className="sqgrid-note muted">
          Board {board.boardNumber}&apos;s digits are locked in
          {grid.totalBoards > 1 ? ' (each board is randomized separately)' : ''}.{' '}
          {grid.status === 'final'
            ? 'The results are in the points table below.'
            : 'Winning squares light up as each period lands.'}
        </p>
      )}
      {sfBoard && (
        <p className="sqgrid-note muted">
          <span aria-hidden="true">🦊</span> This board locked with {board.sfOwnedCount} square
          {board.sfOwnedCount === 1 ? '' : 's'} unclaimed. If one of them wins, nobody gets those points.
        </p>
      )}

      {notice && (
        <div className={notice.kind === 'error' ? 'error' : 'sqboard-notice'}>{notice.text}</div>
      )}

      {/* ---- Release confirm ---- */}
      {pendingRelease && (
        <div className="sqrelease">
          <span className="sqrelease__msg">
            Release your square and refund {points(grid.squareCost)} pts?
          </span>
          <div className="sqrelease__actions">
            <button
              type="button"
              className="btn-ghost"
              disabled={releasing}
              onClick={() => setPendingRelease(null)}
            >
              Keep it
            </button>
            <button
              type="button"
              className="sqrelease__go"
              disabled={releasing}
              onClick={() => void onConfirmRelease()}
            >
              {releasing ? 'Releasing…' : 'Release & refund'}
            </button>
          </div>
        </div>
      )}

      {/* ---- THE GRID (the shown board) ----
          WHICH TEAM IS WHICH (2026-12-29): a sentence above the grid, a band across
          its top with the away team, and a band down its side with the home team. The
          tiny corner labels were the only key before and were unreadable at 375px. */}
      <div className="sqaxis">
        <span className="sqaxis-top" aria-hidden="true">{away} <span className="sqaxis-arrow">→</span></span>
        <span className="sqaxis-side" aria-hidden="true">{home} <span className="sqaxis-arrow">→</span></span>
      <div className="sqgrid-scroll">
        <div
          className={`sqgrid${claimable ? '' : ' sqgrid--readonly'}`}
          role="grid"
          aria-label={`${away} vs ${home} squares, board ${board.boardNumber}`}
        >
          {/* Corner: the two axes. Away runs across the top, Home down the side. */}
          <div className="sqgrid-corner" aria-hidden="true" />
          {/* Top header row: the away-team digits (one per column). */}
          {Array.from({ length: 10 }, (_, col) => (
            <div key={`ch${col}`} className="sqgrid-head sqgrid-head--col">
              {revealed ? board.colDigits![col] : '?'}
            </div>
          ))}

          {/* Ten rows, each led by its home-team digit header. */}
          {Array.from({ length: 10 }, (_, row) => (
            <Fragment key={`r${row}`}>
              <div className="sqgrid-head sqgrid-head--row">
                {revealed ? board.rowDigits![row] : '?'}
              </div>
              {Array.from({ length: 10 }, (_, col) => {
                const k = key(row, col);
                const ck = cellKey(row, col);
                const claim = claimMap.get(k);
                const mine = claim?.mine ?? false;
                const win = winMap.get(k);
                const wonMine = win != null && !win.dedicated && win.winnerId === user?.id;
                const claiming = claimingCells.has(ck);
                // Only the filling board takes taps — that is the whole model, so
                // the UI never lets a tap look possible anywhere else.
                const tappable = claimable && (mine || !claim);
                // On a LOCKED board an empty square is SharpFoxx's; before lock
                // it's simply still for sale.
                const sf = !claim && (board.status === 'locked' || board.status === 'settled');
                const label = claim
                  ? initials(mine ? claim.displayName ?? user?.displayName ?? null : claim.displayName)
                  : sf
                    ? '🦊'
                    : '';

                const cls = [
                  'sqgrid-cell',
                  claim ? 'sqgrid-cell--taken' : 'sqgrid-cell--open',
                  mine ? 'sqgrid-cell--mine' : '',
                  sf ? 'sqgrid-cell--sf' : '',
                  win ? 'sqgrid-cell--won' : '',
                  win?.dedicated ? 'sqgrid-cell--dedicated' : '',
                  wonMine ? 'sqgrid-cell--won-mine' : '',
                  claiming ? 'sqgrid-cell--claiming' : '',
                  shakeCell === ck ? 'sqgrid-cell--shake' : '',
                  pendingRelease && pendingRelease.row === row && pendingRelease.col === col
                    ? 'sqgrid-cell--releasing'
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                const aria = claim
                  ? mine
                    ? `Your square, row ${row} column ${col}${claimable ? ' — tap to release' : ''}`
                    : `Claimed by ${claim.displayName ?? 'a fan'}, row ${row} column ${col}`
                  : sf
                    ? `SharpFoxx square, row ${row} column ${col}`
                    : `Open square, row ${row} column ${col}${claimable ? ' — tap to claim' : ''}`;

                return (
                  <button
                    key={k}
                    type="button"
                    role="gridcell"
                    className={cls}
                    disabled={!tappable || claiming}
                    aria-label={aria}
                    onClick={() => void onCellTap(row, col)}
                  >
                    <span className="sqgrid-cell__mark">{label}</span>
                  </button>
                );
              })}
            </Fragment>
          ))}
        </div>
      </div>
      </div>
      <ul className="sqlegend" aria-label="Square colors">
        <li><span className="sqlegend-swatch sqlegend-swatch--mine" aria-hidden="true" />Mine</li>
        <li><span className="sqlegend-swatch sqlegend-swatch--taken" aria-hidden="true" />Other fans</li>
        <li><span className="sqlegend-swatch sqlegend-swatch--open" aria-hidden="true" />{sfBoard ? 'SharpFoxx' : 'Open'}</li>
      </ul>
      <p className="sqaxis-key">
        Across the top: <b>{away}</b> (away). Down the side: <b>{home}</b> (home).{' '}
        {revealed ? 'Each square is the last digit of each team’s final score.' : 'The digits are drawn when the game starts.'}
      </p>
      {/* ---- The numbers: cost, my count, boards, winnings. Under the grid (2026-12-29):
          the page's heading already says the matchup and the time. ---- */}
      <header className="sqboard-head">
        <div className="sqboard-stats">
          <div className="sqboard-stat">
            <span className="sqboard-stat__label">Per square</span>
            <span className="sqboard-stat__value">
              {grid.squareCost > 0 ? `${points(grid.squareCost)} pts` : 'Free'}
            </span>
          </div>
          <div className="sqboard-stat">
            <span className="sqboard-stat__label">
              {grid.totalBoards > 1 ? 'You own (all boards)' : 'You own'}
            </span>
            <span className="sqboard-stat__value">{grid.myClaimCount}</span>
          </div>
          <div className="sqboard-stat">
            <span className="sqboard-stat__label">Boards</span>
            <span className="sqboard-stat__value">{grid.totalBoards}</span>
          </div>
          {revealed && hasScore && (
            <div className="sqboard-stat">
              <span className="sqboard-stat__label">Score</span>
              <span className="sqboard-stat__value">
                {ev!.awayScore} – {ev!.homeScore}
              </span>
            </div>
          )}
          {myWinnings > 0 && (
            <div className="sqboard-stat sqboard-stat--won">
              <span className="sqboard-stat__label">Your winnings</span>
              <span className="sqboard-stat__value">{points(myWinnings)} pts</span>
            </div>
          )}
        </div>
      </header>

      {/* ---- THE BOARD SWITCHER ----
          Boards fill one at a time, so this doubles as the game's progress bar:
          every full board behind you was sold out, and exactly one is live. On
          mobile the pills wrap rather than scroll sideways. */}
      {grid.totalBoards > 1 ? (
        <nav className="sqboards" aria-label="Score Squares boards">
          <ul className="sqboards__list" ref={listBox}>
            {(grid.list ?? grid.boards).map((b) => {
              const shown = b.boardNumber === board.boardNumber;
              return (
                <li key={b.boardNumber}>
                  <button
                    type="button"
                    className={[
                      'sqboards__pill',
                      shown ? 'sqboards__pill--shown' : '',
                      b.isCurrent ? 'sqboards__pill--current' : '',
                      b.status === 'full' ? 'sqboards__pill--full' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-current={shown ? 'true' : undefined}
                    aria-busy={opening === b.boardNumber || undefined}
                    onClick={() => void openBoard(b.boardNumber)}
                  >
                    <span className="sqboards__name">Board {b.boardNumber}</span>
                    <span className="sqboards__sep" aria-hidden="true">
                      ·
                    </span>
                    <span className="sqboards__state">{boardStatusLabel(b)}</span>
                    {b.isCurrent && (
                      <span className="sqboards__here">← claims go here</span>
                    )}
                    {b.myClaimCount > 0 && (
                      <span className="sqboards__mine" title="Your squares on this board">
                        {b.myClaimCount}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
            {more && (
              <li key="more">
                <button type="button" ref={listEnd} className="sqboards__pill" disabled={adding} onClick={() => void addBoards()}>
                  {adding ? 'Loading more…' : 'More boards'}
                </button>
              </li>
            )}
          </ul>
          <p className="sqboards__note muted">
            Boards fill one at a time — board {board.boardNumber} of {grid.totalBoards}
            {board.status === 'filling'
              ? ` is taking claims (${board.claimedCount}/100 gone). The next board opens the moment it fills.`
              : ' is closed to claims.'}
          </p>
        </nav>
      ) : null}

      {/* ---- The prize table for the SHOWN board ---- */}
      {board.prizeTable.length > 0 && (
        <section className="sqprize">
          <h3 className="sqprize__head">
            Board {board.boardNumber} points
            {grid.totalBoards > 1 && <span className="sqprize__each"> · every board pays this</span>}
          </h3>
          <ul className="sqprize__list">
            {board.prizeTable.map((p) => (
              <PrizeRow key={String(p.period)} row={p} meId={user?.id} />
            ))}
          </ul>
          <p className="sqprize__note muted">
            {grid.totalBoards > 1
              ? 'Each board pays its own points on the same game, with its own digits. '
              : ''}
            If the final score lands on an unclaimed square, nobody wins those points.
          </p>
        </section>
      )}

    </div>
  );
}
