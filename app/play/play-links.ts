// WHERE EACH GAME'S BUTTON GOES (2026-12-27), for the Play page and the home page.
//
// Every path here is a screen where the fan can play, not a lobby, wherever the data
// allows it:
//   Square Bingo   the card screen for that game (/arena/square-bingo/<id>)
//   Pick'em        the open contest, when GET /arena/open-today names it
//                  (pickemContestId); until the API sends it, the contests lobby
//   Score Squares  the same, from squaresContestId: the open board that closes soonest
//   Beat the Oracle  /arena/oracle, today's call and the Agree / Disagree buttons
//   Who Wins?      /play/who-wins, which sends a signed-in fan to the soonest game with
//                  a question open, scrolled to its board (play/who-wins/page.tsx)
//   Nightly Draw   /arena/bingo, tonight's draw and the card button
//
// Signed out, the button goes through sign-up (or log in, when sign-up is closed) and
// on to the same path afterwards (safe-next.ts). Signed in, it goes straight there.
import type { OpenToday } from '../api';
import { joinHref, loginHref } from '../safe-next';
import { squareBingoCardHref } from '../square-bingo-mine';

export type GameKey = 'pickem' | 'oracle' | 'squares' | 'predictions' | 'bingo';

export function gamePath(key: GameKey, open: OpenToday): string {
  switch (key) {
    case 'pickem':
      return open.pickemContestId ? `/contests/${encodeURIComponent(open.pickemContestId)}` : '/contests';
    case 'squares':
      return open.squaresContestId ? `/contests/${encodeURIComponent(open.squaresContestId)}` : '/contests';
    case 'oracle':
      return '/arena/oracle';
    case 'predictions':
      return '/play/who-wins';
    case 'bingo':
      return '/arena/bingo';
  }
}

export const bingoCardPath = squareBingoCardHref;

// signupOpen: true, false, or null while unknown. Null reads as closed, the convention
// in signup-status.ts, so the button goes to log in rather than to a closed sign-up.
export function playHref(path: string, signedIn: boolean, signupOpen: boolean | null): string {
  if (signedIn) return path;
  return signupOpen === true ? joinHref(path) : loginHref(path);
}
