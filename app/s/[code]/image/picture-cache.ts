// ============================================================================
// SHARE STUDIO PICTURES, DRAWN ONCE (2026-12-30). A creation's numbers never change after
// it is made, so its PNG is drawn the first time it is asked for and the bytes are kept in
// this server's memory. Every later request reuses them. Requests that arrive while it is
// still being drawn wait for that one drawing, so 50 at once cost one drawing, not 50.
//
// WHAT IS NOT CACHED: whether the creation may be shown. The route still reads it from the
// API on every request, without Next's data cache, so a deleted or taken-down creation is
// a 404 at once. Browsers keep a picture 60 seconds at most (Cache-Control), so it stops
// everywhere within a minute.
//
// THE KEY is the code, the size and a hash of everything the picture draws (kind, title,
// snapshot, stats date, maker). Votes and counts are not drawn, so they never redraw it;
// a change to anything drawn would make a new key rather than reuse a stale picture.
//
// BOUNDS: at most MAX_ENTRIES pictures and MAX_BYTES in all (a picture is 70-100 KB, so
// about 500 of them in under 50 MB); the least recently used go first. One server's memory
// only: a restart or a second instance draws again, once each.
// ============================================================================
import { createHash } from 'node:crypto';

const MAX_ENTRIES = 500;
const MAX_BYTES = 48 * 1024 * 1024;

interface Entry { p: Promise<ArrayBuffer>; bytes: number }
const entries = new Map<string, Entry>();   // insertion order = least recently used first
let total = 0;

export function pictureKey(code: string, size: string, drawn: unknown): string {
  const h = createHash('sha256').update(JSON.stringify(drawn)).digest('hex').slice(0, 32);
  return `${code}:${size}:${h}`;
}

// The picture's bytes, and whether they were drawn for this request.
export async function cachedPicture(key: string, draw: () => Promise<ArrayBuffer>): Promise<{ bytes: ArrayBuffer; drawn: boolean }> {
  const hit = entries.get(key);
  if (hit) {
    entries.delete(key); entries.set(key, hit);   // most recently used
    return { bytes: await hit.p, drawn: false };
  }
  const entry: Entry = { p: draw(), bytes: 0 };
  entries.set(key, entry);
  try {
    const bytes = await entry.p;
    if (entries.get(key) === entry && entry.bytes === 0) { entry.bytes = bytes.byteLength; total += entry.bytes; evict(); }
    return { bytes, drawn: true };
  } catch (e) {
    if (entries.get(key) === entry) entries.delete(key);   // a failed drawing is not kept
    throw e;
  }
}

// A creation that is gone: drop its pictures now rather than waiting to be pushed out.
export function forgetPictures(code: string): void {
  for (const [k, e] of entries) if (k.startsWith(`${code}:`)) { entries.delete(k); total -= e.bytes; }
}

function evict() {
  for (const [k, e] of entries) {
    if (entries.size <= MAX_ENTRIES && total <= MAX_BYTES) break;
    if (e.bytes === 0) continue;   // still being drawn
    entries.delete(k); total -= e.bytes;
  }
}

export const pictureCacheStats = () => ({ entries: entries.size, bytes: total });
