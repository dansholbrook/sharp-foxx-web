// ON THE WAY INTO A PARTY: what this phone remembers between the link and the party. All of it is
// a help, none of it is needed: with storage off, a guest taps or types once more.
import { safeNext } from '../safe-next';

const store = (kind: 'sessionStorage' | 'localStorage', key: string) => ({
  get: (): string | null => { try { return window[kind].getItem(key); } catch { return null; } },
  set: (v: string | null): void => { try { if (v) window[kind].setItem(key, v); else window[kind].removeItem(key); } catch { /* see above */ } },
});
// The party whose "Join the party" they tapped, for this tab alone: a link by itself never puts anyone in.
export const tapped = store('sessionStorage', 'sf_party_join');
// The party they have just got into, so its page says so once.
export const arrived = store('sessionStorage', 'sf_party_in');

// Name and email as typed, for a guest who closes the browser before they finish. Never the
// password. Gone after a day, and as soon as they are in.
const kept = store('localStorage', 'sf_party_form');
export const typed = {
  get: (): { name: string; email: string } | null => {
    try { const d = JSON.parse(kept.get() ?? 'null'); return d && Date.now() - d.at < 86_400_000 ? { name: String(d.name ?? ''), email: String(d.email ?? '') } : null; } catch { return null; }
  },
  set: (name: string, email: string) => kept.set(name || email ? JSON.stringify({ name, email, at: Date.now() }) : null),
  clear: () => kept.set(null),
};

// Why someone is signing in or up, from ?next=: a party's link (and its code), or to host one.
export function partyErrand(next: string | null): { guest: string | null; host: boolean } {
  const path = safeNext(next); const code = /^\/p\/([^/?#]+)$/.exec(path ?? '')?.[1];
  let guest: string | null = null; try { guest = code ? decodeURIComponent(code) : null; } catch { /* not a code */ }
  return { guest, host: path === '/party' };
}
