// TRACKED LINKS in the browser (API tracking.service.ts, behind TRACKING_ENABLED).
//
// sf_src  the first code this browser used, for 30 days. Set by OUR SERVER (t/[code]/route.ts):
//         Safari drops a cookie that JavaScript sets after 7 days, and keeps this one. It holds
//         a code and nothing about the person. The sign-up forms send it.
// sf_hit  a code just opened and not yet counted. The page that opens counts it, from its own
//         JavaScript, so a link preview or a search engine following the link is not a visit.
// sf_inv  the first member's invite link this browser opened, for 30 days. Kept apart from sf_src, so
//         a friend who had once scanned a flyer still counts for the member who invited them.
export const SOURCE_COOKIE = 'sf_src';
export const HIT_COOKIE = 'sf_hit';
export const INVITE_COOKIE = 'sf_inv';
export const SOURCE_DAYS = 30;

export function readCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const v = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
  return v && /^[0-9A-Z]{6}$/.test(v) ? v : undefined;
}
export const sourceCode = (): string | undefined => readCookie(SOURCE_COOKIE);

// The invite to send with a sign-up. None from a browser a member has been signed in on: that is
// that member making a second account, or one already counted. track-beacon.tsx leaves the mark.
const MEMBER_KEY = 'sf-member-browser';
export const markMemberBrowser = () => { try { window.localStorage.setItem(MEMBER_KEY, '1'); } catch { /* no storage: the API still checks the address */ } };
export function inviteCode(): string | undefined {
  try { if (window.localStorage.getItem(MEMBER_KEY)) return undefined; } catch { /* as above */ }
  return readCookie(INVITE_COOKIE);
}

// "sharpfoxx.com" for both sharpfoxx.com and www.sharpfoxx.com, so a code used on one is
// remembered on the other. No domain for localhost or a bare IP address.
export function cookieDomain(host: string | null): string {
  const h = (host ?? '').toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '');
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(h) ? `; Domain=${h}` : '';
}
