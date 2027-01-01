// Where the new home page's buttons go. A signed-out button that ends in an account carries
// ?from=<button>, and the sign-up form sends it on (join/page.tsx), so /tracking can say which
// button worked. It sits beside the tracked link's code (track.ts) and never replaces it.
import { joinHref } from '../../safe-next';

// The same list as the API's SIGNUP_BUTTONS (tracking.service.ts).
export type HomeButton = 'home-top' | 'home-bingo' | 'home-bracket' | 'home-party' | 'home-first' | 'home-games' | 'home-menu';

export function goTo(path: string | null, button: HomeButton, signedIn: boolean): string {
  if (signedIn) return path ?? '/play';
  const join = joinHref(path);
  return `${join}${join.includes('?') ? '&' : '?'}from=${button}`;
}
