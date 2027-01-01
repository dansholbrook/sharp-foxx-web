'use client';

// Where a "Call a shot" button can go. GET /shots/open once per page load, shared by every
// button. Off (CALL_YOUR_SHOT_ENABLED unset, so a 404), or a failed read: no buttons anywhere.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getShotNext, getShotOpen } from '../api';
import { SHOT_HOW } from './featured-words';

let cached: Promise<Set<string> | null> | null = null;
function useOpenShots(): Set<string> | null {
  const [open, setOpen] = useState<Set<string> | null>(null);
  useEffect(() => {
    let live = true;
    (cached ??= getShotOpen().then((r) => new Set(r.events), () => { cached = null; return null; })).then((v) => { if (live) setOpen(v); });
    return () => { live = false; };
  }, []);
  return open;
}

// A game's card: opens Call Your Shot on that game.
export function CallShotForGame({ eventId, className = 'stats-compare-btn' }: { eventId: string; className?: string }) {
  const open = useOpenShots();
  return open?.has(eventId) ? <Link className={className} href={`/shot?event=${eventId}`}>Call a shot</Link> : null;
}

// A player's page: straight to his dial, in his next game. Nothing when he has none to call.
export function CallShotForPlayer({ playerId, className = 'stats-compare-btn' }: { playerId: string; className?: string }) {
  const open = useOpenShots(); const on = !!open && open.size > 0;
  const [event, setEvent] = useState<string | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    getShotNext(playerId).then((r) => { if (live) setEvent(r.event?.id ?? null); }).catch(() => { /* no button */ });
    return () => { live = false; };
  }, [on, playerId]);
  return event ? <Link className={className} href={`/shot?event=${event}&who=${playerId}`}>Call a shot</Link> : null;
}

// The Stats front page.
export function CallShotBanner() {
  const open = useOpenShots();
  if (!open?.size) return null;
  return (
    <Link href="/shot" className="stats-puzzle-cta">
      <div><b>Call Your Shot</b><br /><span>{SHOT_HOW}</span></div>
      <em>Play Call Your Shot ›</em>
    </Link>
  );
}
