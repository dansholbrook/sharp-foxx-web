// ============================================================================
// /login?next=<path> -- WHERE TO GO AFTER SIGNING IN, AND THE ONE RULE ABOUT IT.
//
// `next` arrives from the URL, so anyone can write it. An open redirect here would
// let a link that LOOKS like ours ("sharpfoxx.com/login?next=...") hand a freshly
// signed-in fan to any site on the internet. So `next` is honoured ONLY as a
// same-origin relative path:
//
//   accepted   /games/abc   /games?scope=all   /teams/x#season
//   rejected   https://evil.example   //evil.example   /\evil.example   evil.example
//              javascript:...   /login (a loop)   anything with a control char
//
// Rejected or missing -> null, and the caller falls back to today's landing.
// The browser treats `\` as `/` in a URL, which is why /\ is refused with //.
// ============================================================================

import { clearTrail, markReplace } from './nav-trail';

const BASE = 'https://sharpfoxx.invalid';

export function safeNext(raw: string | null | undefined): string | null {
  if (!raw) return null;
  // A relative path, and not protocol-relative in either slash.
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return null;
  // No backslashes or control characters anywhere: browsers normalise them in
  // ways that can turn a path back into a host.
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw, BASE);
  } catch {
    return null;
  }
  // Resolution must not have left our origin (the belt to the checks' braces).
  if (url.origin !== BASE) return null;
  if (url.pathname === '/login') return null;
  return url.pathname + url.search + url.hash;
}

// The /login href that brings the visitor back to `path` afterwards; joinHref is the
// same for /join, so a visitor who needs an account first still ends up where they were.
export function loginHref(path: string | null | undefined): string {
  const next = safeNext(path);
  return next ? `/login?next=${encodeURIComponent(next)}` : '/login';
}

export function joinHref(path: string | null | undefined): string {
  const next = safeNext(path);
  return next ? `/join?next=${encodeURIComponent(next)}` : '/join';
}

// What a guarded page redirects to when there is no session: /login, and back to this
// page (query included) afterwards. Browser only, and only as router.replace's argument:
// it tells the back trail that this page is being replaced.
//
// LOGGING OUT IS THE EXCEPTION. The page being left sees its session vanish and runs
// this same redirect, and the next person to sign in (staff switch accounts) must not
// be dropped on the last one's page. logout() marks it; the login page clears it.
let loggedOut = false;
export function markLoggedOut(v: boolean): void {
  loggedOut = v;
  if (v) clearTrail();
}
export function loginHrefHere(): string {
  markReplace();
  return loggedOut ? '/login' : loginHref(window.location.pathname + window.location.search);
}
