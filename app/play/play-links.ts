// WHERE EACH GAME'S BUTTON GOES (2026-12-27), for the Play page and the home page.
//
// Every path here is a screen where the fan can play, not a lobby, wherever the data
// allows it:
//   Square Bingo   the card screen for that game (/arena/square-bingo/<id>)
//   Pick'em        the open contest, when GET /arena/open-today names it
//                  (pickemContestId); until the API sends it, the contests lobby
//   Score Squares  /play/squares, the list of open boards (2026-12-29: several a day
//                  now, so the button no longer picks one for the fan)
//   Beat the Oracle  /arena/oracle, today's call and the Agree / Disagree buttons
//   Who Wins?      /play/who-wins, the list of games to pick on (play/who-wins/page.tsx)
//   Nightly Draw   /arena/bingo, tonight's draw and the card button
//
// Signed out, the button goes to /join?next=<path> (safe-next.ts): the sign-up form, or,
// while sign-up is closed, the page's "Sign in" link, which carries the same next. Either
// way the visitor lands on the game afterwards. Signed in, it goes straight there.
// ONE RULE FOR EVERY PAGE: the home page and the Play page both call playHref /
// bingoCardHref, so a button cannot go somewhere different on one of them (2026-12-28,
// when the home page's bingo buttons still went to the game page).
import type { OpenToday } from '../api';
import { joinHref } from '../safe-next';

export type GameKey = 'pickem' | 'oracle' | 'squares' | 'predictions' | 'bingo';

export function gamePath(key: GameKey, open: OpenToday): string {
  switch (key) {
    case 'pickem':
      return open.pickemContestId ? `/contests/${encodeURIComponent(open.pickemContestId)}` : '/play';
    case 'squares':
      return '/play/squares';
    case 'oracle':
      return '/arena/oracle';
    case 'predictions':
      return '/play/who-wins';
    case 'bingo':
      return '/arena/bingo';
  }
}

// The card screen for a game. square-bingo-mine.tsx re-exports it as squareBingoCardHref.
export const bingoCardPath = (eventId: string) => `/arena/square-bingo/${encodeURIComponent(eventId)}`;

export function playHref(path: string, signedIn: boolean): string {
  return signedIn ? path : joinHref(path);
}

// The Bingo card for a game, for a "Get my card" button: the card screen, through /join
// when signed out, with ?deal=1 so the card is dealt on arrival (2026-12-29: one tap, one
// card -- the card page deals once when the fan holds none and the game has not started;
// the server holds one card per fan per game, so it can never be two).
export function bingoCardHref(eventId: string, signedIn: boolean): string {
  return playHref(`${bingoCardPath(eventId)}?deal=1`, signedIn);
}
