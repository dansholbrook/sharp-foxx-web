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
export function useStatsHub(): StatsHub | null | undefined {
  const [v, setV] = useState<StatsHub | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    loadStatsHub().then((r) => { if (live) setV(r && r.enabled && r.sports.length > 0 ? r : null); });
    return () => { live = false; };
  }, []);
  return v;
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
