'use client';

// THE STATS SECTION'S SHARED READ AND ITS WORDS (2026-12-30). GET /stats/hub once per five
// minutes, shared by the menu link, /stats and the trail on team and player pages.
//
// ON means STATS_HUB_ENABLED is on AND at least one sport has real stats. Off, or a failed
// read: no menu link, no /stats (the not-found page), no trail, no Compare buttons.

import { useEffect, useState } from 'react';
import { getStatsHub, StatsHub, StatsSportSummary } from '../api';

const TTL_MS = 5 * 60_000;
let cache: { at: number; p: Promise<StatsHub | null> } | null = null;

export function loadStatsHub(): Promise<StatsHub | null> {
  if (!cache || Date.now() - cache.at > TTL_MS) {
    cache = {
      at: Date.now(),
      p: getStatsHub().catch((err) => {
        if (process.env.NODE_ENV !== 'production') console.error('stats: hub read failed', err);
        cache = null;
        return null;
      }),
    };
  }
  return cache.p;
}

// undefined while loading; null when off (switch off, no sport with stats, or a failed read).
// The last good hub this browser saw is shown at once (the page and its tabs draw while the
// fresh one is read); a failed read with one kept keeps it rather than closing the page.
export function useStatsHub(): StatsHub | null | undefined {
  const [v, setV] = useState<StatsHub | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    const kept = readKept<StatsHub>('hub');
    if (kept) setV(kept.v);
    loadStatsHub().then((r) => {
      if (!live) return;
      const on = r && r.enabled && r.sports.length > 0 ? r : null;
      if (on) { writeKept('hub', on); setV(on); }
      else if (r !== null || !kept) setV(null);   // off says off; a failed read keeps the kept hub
    });
    return () => { live = false; };
  }, []);
  return v;
}

// ---- THE MENU'S STATS LINK (2026-12-31) -------------------------------------------------
// Drawn with the rest of the menu on its first render, so nothing shifts, and
// never waits on /stats/hub, which can be slow right after the API restarts (the link was
// missing for the first seconds of some visits). A slow or failed read leaves it shown; only
// the API saying the section is off (switch off, or no sport with stats) takes it away. While
// the section is switched off for good, NEXT_PUBLIC_STATS_MENU=off (web) keeps it out from the
// first render too; the hub saying it is on brings it back.
const MENU_DEFAULT = process.env.NEXT_PUBLIC_STATS_MENU?.trim() !== 'off';
export function useStatsMenu(): boolean {
  const [on, setOn] = useState(MENU_DEFAULT);
  useEffect(() => {
    let live = true;
    loadStatsHub().then((r) => { if (live && r !== null) setOn(r.enabled && r.sports.length > 0); });
    return () => { live = false; };
  }, []);
  return on;
}

// ---- THE LAST GOOD ANSWER, KEPT IN THIS BROWSER (2026-12-31) ---------------------------
// A stats read can be slow right after the API restarts (it builds every table before it can
// answer; on the live database that takes about half a minute). So every stats answer this
// browser gets is kept (in memory, and in localStorage for the next visit), and a page draws
// the kept one AT ONCE -- marked with its time (KeptNote) -- while the fresh one is read; the
// fresh one replaces it the moment it lands. Never shown without its time; at most 3 days old;
// a few dozen answers, none over ~400 KB. Nothing here changes a number: it is the API's own
// answer, from earlier.
const STORE = 'sf-stats-kept-v1:';
const MAX_KEYS = 30;
const MAX_CHARS = 400_000;
const MAX_AGE_MS = 3 * 86_400_000;
type KeptEntry<T> = { at: number; v: T };
const mem = new Map<string, KeptEntry<unknown>>();

export function readKept<T>(key: string): KeptEntry<T> | null {
  let e = mem.get(key) as KeptEntry<T> | undefined;
  if (!e && typeof window !== 'undefined') {
    try { const raw = window.localStorage.getItem(STORE + key); if (raw) e = JSON.parse(raw) as KeptEntry<T>; } catch { /* unreadable: none */ }
  }
  if (!e || typeof e.at !== 'number' || Date.now() - e.at > MAX_AGE_MS) return null;
  return e;
}

export function writeKept<T>(key: string, v: T) {
  const e = { at: Date.now(), v };
  mem.set(key, e);
  if (typeof window === 'undefined') return;
  try {
    const raw = JSON.stringify(e);
    if (raw.length > MAX_CHARS) return;
    const ls = window.localStorage;
    const index = ((): string[] => { try { return JSON.parse(ls.getItem(STORE + 'index') ?? '[]') as string[]; } catch { return []; } })().filter((k) => k !== key);
    index.push(key);
    while (index.length > MAX_KEYS) { const old = index.shift()!; ls.removeItem(STORE + old); }
    ls.setItem(STORE + key, raw);
    ls.setItem(STORE + 'index', JSON.stringify(index));
  } catch { /* full or blocked: memory only */ }
}

// Which reads on the page are showing a kept answer right now (for KeptNote).
const showingKept = new Map<string, { at: number; failed: boolean }>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());
export function markKept(key: string, at: number, failed = false) { showingKept.set(key, { at, failed }); changed(); }
export function clearKept(key: string) { if (showingKept.delete(key)) changed(); }

export function useKeptShowing(): { at: number; failed: boolean } | null {
  const [, bump] = useState(0);
  useEffect(() => { const f = () => bump((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  if (showingKept.size === 0) return null;
  const all = [...showingKept.values()];
  return { at: Math.min(...all.map((x) => x.at)), failed: all.some((x) => x.failed) };
}

// One stats read: the kept answer at once (when there is one), then the fresh one. `name`
// names the read; `deps` are every input it depends on (both make the kept answer's key).
export function useKeptRead<T>(name: string, read: () => Promise<T>, deps: unknown[]): { data: T | undefined; err: string | null } {
  const [data, setData] = useState<T | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);
  const key = name + JSON.stringify(deps);   // the read and every input it depends on
  useEffect(() => {
    let live = true;
    setErr(null);
    const kept = readKept<T>(key);
    setData(kept?.v);
    if (kept) markKept(key, kept.at);
    read().then((d) => { if (!live) return; setData(d); writeKept(key, d); clearKept(key); })
      .catch((e) => {
        if (!live) return;
        if (kept) markKept(key, kept.at, true);   // the kept answer stays, said to be old
        else setErr(String(e?.message ?? e));
      });
    return () => { live = false; clearKept(key); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, err };
}

export const sportOf = (hub: StatsHub | null | undefined, slug: string): StatsSportSummary | null =>
  hub?.sports.find((s) => s.slug === slug) ?? null;

// ---- numbers, always with what they are over ------------------------------------------
export const one = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toFixed(1));
// The API sends percentages already on 0-100 (basketball-advanced.ts shootingPct).
export const pct = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n.toFixed(1)}%`);
export const gamesWord = (n: number) => `${n} game${n === 1 ? '' : 's'}`;
export const wl = (r: { wins: number; losses: number } | null | undefined) => (r ? `${r.wins}–${r.losses}` : '—');
export const shortDate = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
};

// Which side's number is marked: the larger, or for "lower is better" rows the smaller.
// Equal, or either side blank: neither. A mark says which number is larger, nothing more.
export function marked(a: number | null | undefined, b: number | null | undefined, lower = false): 'a' | 'b' | null {
  if (a === null || a === undefined || b === null || b === undefined || a === b) return null;
  return (lower ? a < b : a > b) ? 'a' : 'b';
}

// ---- TEAM COLORS (2026-12-30) --------------------------------------------------------
// A team's own colors (teams.primary_color / secondary_color, hex) for a band, a stripe and
// an accent, ALWAYS CHECKED FOR READING (WCAG contrast):
//   band   the team's primary as a background, with white or navy text, whichever reads
//          better (at least 4.5:1, or the brand band when neither does);
//   accent a team color used as TEXT or a line on our navy cards: the primary if it has
//          3:1 against the card, else the secondary, else our Blaze.
// A team with no colors gets ours: navy band, Blaze accent.
const NAVY = '0B1426', CARD = '131F36', BLAZE = 'FE4805', WHITE = 'FFFFFF';
const hexOk = (h: string | null | undefined): h is string => !!h && /^[0-9A-Fa-f]{6}$/.test(h);
function lum(hex: string): number {
  const c = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
export interface TeamTheme { band: string; bandText: string; accent: string; stripe: string; own: boolean }
export function teamTheme(colors: { primary: string | null; secondary: string | null } | null | undefined): TeamTheme {
  const p = hexOk(colors?.primary) ? colors!.primary!.toUpperCase() : null;
  const s = hexOk(colors?.secondary) ? colors!.secondary!.toUpperCase() : null;
  if (!p) return { band: `#${NAVY}`, bandText: `#${WHITE}`, accent: `#${BLAZE}`, stripe: `#${BLAZE}`, own: false };
  const onBand = contrast(p, WHITE) >= contrast(p, NAVY) ? WHITE : NAVY;
  const bandReads = contrast(p, onBand) >= 4.5;
  const accent = contrast(p, CARD) >= 3 ? p : s && contrast(s, CARD) >= 3 ? s : BLAZE;
  // The stripe is decoration beside text, never under it: the primary unless it vanishes into the card.
  const stripe = contrast(p, CARD) >= 1.5 ? p : s ?? BLAZE;
  return bandReads
    ? { band: `#${p}`, bandText: `#${onBand}`, accent: `#${accent}`, stripe: `#${stripe}`, own: true }
    : { band: `#${NAVY}`, bandText: `#${WHITE}`, accent: `#${accent}`, stripe: `#${stripe}`, own: true };
}
// CSS custom properties for a block wearing a team's colors.
export const themeVars = (t: TeamTheme) => ({ '--team-band': t.band, '--team-band-text': t.bandText, '--team-accent': t.accent, '--team-stripe': t.stripe }) as React.CSSProperties;
export const siteWord = (site: 'home' | 'away' | 'neutral' | undefined) => (site === 'away' ? 'at' : 'vs');
