'use client';

// One shared source of truth for the signed-in fan's points BALANCE, so the ⚡
// chip in the nav and the pick cards on a game page can't disagree. Fetched once
// when a token appears (GET /predictions/my-picks), then moved only by
// applyBalance: both a pick's response and the /picks page's own read carry an
// authoritative balance, so the chip never needs a re-fetch of its own.
//
// Primarily the balance. The wallet's other half — lifetimeEarned, the score —
// rides along because the one read this provider already makes
// (GET /predictions/my-picks) returns it in the same body: exposing it costs
// nothing and spares the feed's points hero a fourth copy of this exact fetch.
// It moves when a question RESOLVES (courtside, never through this client) AND
// on every engagement earn (a check-in, an article read), so like the balance
// it's refreshed by whatever authoritative figure the /picks read next hands
// back — not polled. That second mover is why it is "earned", not "won"; see
// the note on the field below.
//
// POINTS ONLY: a closed-loop score with no monetary value. Never money.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from './auth-context';
import { getMyPicks } from './api';

interface PointsState {
  // null until the wallet has loaded (or if it failed) — the chip renders
  // nothing rather than flashing a wrong "0 pts" at a fan who has points.
  balance: number | null;
  // The public score (lifetime points EARNED), loaded alongside the balance.
  // null on the same terms — not yet loaded / load failed.
  //
  // "EARNED", NOT "WON": this is fan_points.lifetime_earned, which is raised by
  // every positive earn — engagement verbs (daily_checkin, national_pick, ...)
  // as well as real winnings. Anything rendering it must say "earned"; the feed
  // hero says "pts earned all-time" for exactly this reason. See the header of
  // app/leaderboard/page.tsx.
  //
  // Only ever set by the provider's own read: unlike the balance, no pick
  // response carries it, so applyBalance leaves it untouched. Note that it CAN
  // move without this provider noticing — an engagement earn raises it
  // server-side — so treat it as last-loaded, not live. Refreshed on the next
  // full load (login re-run).
  lifetimeEarned: number | null;
  // Set the balance from an authoritative figure (a pick response, or /picks'
  // own full read).
  applyBalance: (balance: number) => void;
  // Re-read the balance now (after something that may have paid out server-side).
  refresh: () => void;
}

// How often a visible tab re-reads the total, to catch a win paid server-side.
const REFRESH_MS = 60_000;

const PointsContext = createContext<PointsState | undefined>(undefined);

export function PointsProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);
  const [lifetimeEarned, setLifetimeEarned] = useState<number | null>(null);

  // Load once per token (login / logout re-runs it), and AGAIN WITHOUT A RELOAD when
  // points can have moved where this client did not see it (2026-12-29): a win is paid
  // server-side (a grader, a settle), never through a response here. So the total is
  // re-read when the fan comes back to the tab, moves to another page, every minute
  // while the tab is visible, and whenever a component calls refresh(). A spend still
  // lands at once through applyBalance (the pick or claim response carries the balance).
  const seq = useRef(0);
  const load = useCallback(() => {
    if (!token) return;
    const mine = ++seq.current;
    getMyPicks(token)
      .then((report) => {
        // Only the newest read may land: an older one finishing late must not undo it.
        if (mine === seq.current) {
          setBalance(report.balance);
          setLifetimeEarned(report.lifetimeEarned);
        }
      })
      .catch(() => {
        // Best-effort: the wallet is an identity garnish, not a gate. A failed
        // load leaves the last balance (or null: chip hides) and picking still
        // works — the pick response repairs the balance on its own. The 401 path
        // inside the client tears the session down.
      });
  }, [token]);

  useEffect(() => {
    if (!token) {
      seq.current++;
      setBalance(null);
      setLifetimeEarned(null);
      return;
    }
    load();
    return () => { seq.current++; };
  }, [token, load]);

  // A page change: skip the first render (the load above covers it).
  const pathname = usePathname();
  const firstPath = useRef(true);
  useEffect(() => {
    if (firstPath.current) { firstPath.current = false; return; }
    load();
  }, [pathname, load]);

  useEffect(() => {
    if (!token) return;
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    const timer = window.setInterval(onVisible, REFRESH_MS);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.clearInterval(timer);
    };
  }, [token, load]);

  // A spend or win this client saw: its response carries the new balance. Newer than
  // any read still in flight, so that read is told not to land.
  const applyBalance = useCallback((next: number) => { seq.current++; setBalance(next); }, []);

  const value = useMemo<PointsState>(
    () => ({ balance, lifetimeEarned, applyBalance, refresh: load }),
    [balance, lifetimeEarned, applyBalance, load],
  );

  return <PointsContext.Provider value={value}>{children}</PointsContext.Provider>;
}

export function usePoints(): PointsState {
  const ctx = useContext(PointsContext);
  if (!ctx) throw new Error('usePoints must be used within <PointsProvider>');
  return ctx;
}
