// Share Studio picture colours (2026-12-30). The same reading rule as the Stats pages'
// teamTheme (stats/stats-data.ts, a client module the picture route cannot import): a team
// colour as a band only when its text reads at 4.5:1 (else our navy band), and as a number
// or a line on the navy picture only at 3:1 (else its other colour, else our Blaze).
import type { ShareColors } from '../api';

export const BRAND = {
  navy: '#0B1426', card: '#131F36', raised: '#1B2A47', line: '#2A3A58', white: '#FFFFFF', muted: '#9AA8C2', blaze: '#FE4805', green: '#22C55E',
};
const hexOk = (h: string | null | undefined): h is string => !!h && /^[0-9A-Fa-f]{6}$/.test(h);
function lum(hex: string): number {
  const c = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a: string, b: string): number {
  const [x, y] = [lum(a.replace('#', '')), lum(b.replace('#', ''))].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

export function bandFor(colors: ShareColors | null | undefined): { bg: string; text: string; stripe: string } {
  const p = hexOk(colors?.primary) ? `#${colors!.primary}` : null;
  const s = hexOk(colors?.secondary) ? `#${colors!.secondary}` : null;
  if (!p) return { bg: BRAND.card, text: BRAND.white, stripe: BRAND.blaze };
  const text = contrast(p, BRAND.white) >= contrast(p, BRAND.navy) ? BRAND.white : BRAND.navy;
  const stripe = s && contrast(s, p) >= 1.5 ? s : BRAND.blaze;
  return contrast(p, text) >= 4.5 ? { bg: p, text, stripe } : { bg: BRAND.card, text: BRAND.white, stripe: contrast(p, BRAND.navy) >= 1.5 ? p : stripe };
}

// A team colour for big numbers and lines on navy; `avoid` keeps two sides apart. Too pale to
// tell from our white numbers (the Spurs' silver) does not count: a marked number must stand out.
export function accentOn(colors: ShareColors | null | undefined, avoid?: string): string {
  const opts = [colors?.primary, colors?.secondary].filter(hexOk).map((h) => `#${h}`).filter((h) => contrast(h, BRAND.navy) >= 3 && contrast(h, BRAND.white) >= 1.6);
  const pick = opts.find((h) => !avoid || contrast(h, avoid) >= 1.6);
  return pick ?? (avoid && avoid.toUpperCase() === BRAND.blaze ? '#4DA3FF' : BRAND.blaze);
}
