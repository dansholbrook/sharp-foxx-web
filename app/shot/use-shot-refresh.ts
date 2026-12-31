'use client';

// An open page keeps up with the game: a second after the next start, then every so often while a
// shot is in a game or waiting on its box score. Nothing runs before a start, after the last shot
// settles, or in a tab nobody is looking at (it catches up when it is looked at again).
import { useEffect, useRef } from 'react';
import { ShotPhase, ShotState } from '../api';
import { phaseOf } from './shot-words';

export function useShotRefresh(shots: { state: ShotState; at: string; phase?: ShotPhase; open?: boolean }[], load: () => void, everyMs: number) {
  const run = useRef(load); run.current = load;
  const phases = shots.map(phaseOf); const busy = phases.some((p) => p === 'on' || p === 'checking' || p === 'off');
  const next = Math.min(...shots.filter((_, i) => phases[i] === 'before').map((s) => Date.parse(s.at)));
  useEffect(() => {
    const go = () => { if (!document.hidden) run.current(); };
    const wait = next - Date.now() + 1000;
    const start = Number.isFinite(next) && wait < 86_400_000 ? setTimeout(go, Math.max(wait, 5000)) : undefined;
    const tick = busy ? setInterval(go, everyMs) : undefined;
    if (busy) document.addEventListener('visibilitychange', go);
    return () => { clearTimeout(start); clearInterval(tick); document.removeEventListener('visibilitychange', go); };
  }, [busy, next, everyMs]);
}
