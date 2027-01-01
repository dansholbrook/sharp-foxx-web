'use client';

// One party, kept fresh: every 10 seconds before the game and while it is on, every minute after.
// Only the newest answer counts, so a slow refresh can't paint over a square just claimed.
import { useCallback, useEffect, useRef, useState } from 'react';
import { getParty, Party } from '../api';

const every = (p: Party | null) => (p && (p.state === 'over' || p.state === 'off') ? 60_000 : 10_000);

export function useParty(token: string | null, id: string) {
  const [party, setParty] = useState<Party | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const asked = useRef(0);
  const skew = useRef(0);               // the server's clock less this one, so "12 seconds ago" is right on any phone

  const take = useCallback((p: Party) => { skew.current = Date.parse(p.now) - Date.now(); setParty(p); setFailed(null); setNow(Date.now() + skew.current); }, []);
  const run = useCallback(async (ask: () => Promise<Party>): Promise<void> => {
    const mine = ++asked.current; const p = await ask();
    if (mine === asked.current) take(p);
  }, [take]);
  const load = useCallback(async () => {
    if (!token) return;
    const mine = asked.current + 1;
    try { await run(() => getParty(token, id)); }
    catch (e) { if (mine === asked.current) setFailed(e instanceof Error ? e.message : String(e)); }
  }, [token, id, run]);

  useEffect(() => { void load(); }, [load]);
  const gap = every(party);
  useEffect(() => {
    const go = () => { if (!document.hidden) void load(); };
    const poll = setInterval(go, gap); const clock = setInterval(() => setNow(Date.now() + skew.current), 1_000);
    document.addEventListener('visibilitychange', go);
    return () => { clearInterval(poll); clearInterval(clock); document.removeEventListener('visibilitychange', go); };
  }, [load, gap]);
  // gone: no longer in it, or no such party. Any other failure keeps what was on screen.
  const gone = failed !== null && /^40[34]\b/.test(failed);
  return { party: gone ? null : party, failed, now, run, load };
}
