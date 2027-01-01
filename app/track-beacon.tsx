'use client';

// Counts what the page was opened from (track.ts), and that a member came back. Draws nothing.
// With TRACKING_ENABLED off no short link sets a code, and the API answers the once-a-day
// "seen" without writing anything. Staff are left out: a browser a staff member has signed in on
// is never counted as a visit, signed in or not.
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { markSeen, sendVisit } from './api';
import { useAuth } from './auth-context';
import { cookieDomain, HIT_COOKIE, markMemberBrowser, readCookie } from './track';
import { deviceId } from './device-id';

const STAFF_KEY = 'sf-staff-browser';
const SEEN_KEY = 'sf-seen';
const NOT_STAFF = ['viewer', 'fan', 'athlete'];
const etDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());

export function countHit() {
  const code = readCookie(HIT_COOKIE);
  if (!code) return;
  for (const d of ['', cookieDomain(window.location.hostname)]) document.cookie = `${HIT_COOKIE}=; Max-Age=0; Path=/${d}`;
  try { if (window.localStorage.getItem(STAFF_KEY)) return; } catch { /* no storage: count it */ }
  if (navigator.webdriver) return;
  sendVisit(code, deviceId() ?? crypto.randomUUID()).catch(() => { /* a missed count, never the fan's problem */ });
}

export function TrackBeacon() {
  const { token, user, restoring } = useAuth();
  const pathname = usePathname();
  const staff = !!user && user.roles.some((r) => !NOT_STAFF.includes(r));

  useEffect(() => { if (token) markMemberBrowser(); }, [token]);

  useEffect(() => {
    if (restoring) return;
    try { if (staff) window.localStorage.setItem(STAFF_KEY, '1'); } catch { /* fine */ }
    countHit();
  }, [restoring, staff, pathname]);

  useEffect(() => {
    if (!token || !user || staff) return;
    const today = `${user.id} ${etDay()}`; const done = `${user.id} done`;
    try { const had = window.localStorage.getItem(SEEN_KEY); if (had === today || had === done) return; } catch { return; }
    markSeen(token).then((r) => { try { window.localStorage.setItem(SEEN_KEY, r.done ? done : today); } catch { /* asks again next time */ } }, () => { /* next page */ });
  }, [token, user, staff, pathname]);

  return null;
}

// On a gym sign's page: the sign's own code, remembered and counted like any other.
export function TrackSign({ code }: { code: string }) {
  useEffect(() => { fetch(`/t/${encodeURIComponent(code)}?mark=1`, { cache: 'no-store' }).then(countHit, () => { /* not counted */ }); }, [code]);
  return null;
}
