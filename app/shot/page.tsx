'use client';

// /shot -- CALL YOUR SHOT (2026-12-31), behind CALL_YOUR_SHOT_ENABLED on the API (off: 404).
//   /shot                              coming games and who can be called in each
//   /shot?event=                       one game
//   /shot?event=&who=[&stat=&n=]       the dial for one player (or college team) in one game
// The address carries the number, so a fan who has to sign up first comes back to their shot.

import { Suspense, useCallback, useEffect, useState } from 'react';
import { notFound, useSearchParams } from 'next/navigation';
import { getMyShots, getShotBoard, getShotRecord, getShotsToday, HeadToHead, MyShots, ShotBoard, ShotRecord } from '../api';
import { useAuth } from '../auth-context';
import { Board } from './board';
import { Dial } from './dial';
import { useShotRefresh } from './use-shot-refresh';

export default function ShotPage() {
  return <Suspense fallback={<main className="shot-page" />}><Shot /></Suspense>;
}

function Shot() {
  const q = useSearchParams();
  const event = q.get('event'), who = q.get('who'), sport = q.get('sport') ?? undefined;
  const { token } = useAuth();
  const [board, setBoard] = useState<ShotBoard | null>(null);
  const [state, setState] = useState<'ok' | 'off' | 'failed'>('ok');
  const [record, setRecord] = useState<(ShotRecord & { rivals: HeadToHead[] }) | null>(null);
  const [mine, setMine] = useState<MyShots | null>(null);

  // The link to the day's board, only once it has something on it.
  const [today, setToday] = useState(false);
  const onDial = !!(event && who);
  useEffect(() => {
    if (onDial) return;
    let live = true;
    getShotsToday().then((t) => { if (live) setToday(t.lists.length > 0); }).catch(() => { /* no link */ });
    return () => { live = false; };
  }, [onDial]);

  const load = useCallback(() => {
    setState('ok');
    getShotBoard(sport, event ?? undefined).then(setBoard).catch((e: Error) => setState(/^404\b/.test(e.message) ? 'off' : 'failed'));
  }, [sport, event]);
  useEffect(load, [load]);
  useEffect(() => {
    if (!token) { setMine(null); setRecord(null); return; }
    let live = true;
    getMyShots(token).then((m) => { if (live) setMine(m); }).catch(() => { /* the page works without it */ });
    getShotRecord(token).then((r) => { if (live) setRecord(r); }).catch(() => { /* nor without this */ });
    return () => { live = false; };
  }, [token]);

  useShotRefresh(mine?.shots ?? [], () => { if (token) getMyShots(token).then(setMine).catch(() => { /* the last read stays up */ }); }, 60_000);

  // Midnight Eastern: the day's shots come back on an open page. A sleeping tab asks when it is looked at.
  const moreAt = mine?.moreAt;
  useEffect(() => {
    if (!token || !moreAt) return;
    const wait = Date.parse(moreAt) - Date.now() + 1000;
    const go = () => { if (!document.hidden && Date.now() >= Date.parse(moreAt)) getMyShots(token).then(setMine).catch(() => { /* asks again when looked at */ }); };
    const t = setTimeout(go, Math.max(wait, 5000));
    document.addEventListener('visibilitychange', go);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', go); };
  }, [token, moreAt]);

  if (state === 'off') notFound();
  if (event && who) return <Dial key={`${event}${who}`} event={event} who={who} mine={mine} onMine={setMine} />;
  return <Board board={board} failed={state === 'failed'} onRetry={load} mine={mine} record={record} today={today} token={token} />;
}
