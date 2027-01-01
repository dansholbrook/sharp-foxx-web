// A PAGE WHOSE FEATURE IS SWITCHED OFF IS "PAGE NOT FOUND", for everyone, before any of it is sent:
// not a sign-in form first. Asked by our server, kept 15 seconds and shared, like home/new/read.ts.
//   /parties/status   party/layout.tsx, every /party page
//   /brackets/nfl     /bracket. It has no `enabled`: off is a 404, on is the bracket itself
//   /home             schools, help-build and work-with-us, which only the new home page links to
// If the API can't be read, the page opens and says so in its own words.
import { notFound } from 'next/navigation';
import { API_BASE } from './api';

const KEEP_MS = 15_000;
const kept = new Map<string, { at: number; off: Promise<boolean> }>();

async function isOff(path: string): Promise<boolean> {
  try {
    const r = await fetch(`${API_BASE}${path}`, { cache: 'no-store', signal: AbortSignal.timeout(2_500) });
    if (path === '/brackets/nfl') return r.status === 404;
    return r.status === 404 || (r.ok && (await r.json()).enabled !== true);
  } catch { return false; }
}

export async function onlyIf(path: '/parties/status' | '/brackets/nfl' | '/home'): Promise<void> {
  let k = kept.get(path);
  if (!k || Date.now() - k.at >= KEEP_MS) { k = { at: Date.now(), off: isOff(path) }; kept.set(path, k); }
  if (await k.off) notFound();
}
