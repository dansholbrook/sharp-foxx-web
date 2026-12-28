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

// The card screen for a game. square-bingo-mine.tsx re-exports it as squareBingoCardHref.
export const bingoCardPath = (eventId: string) => `/arena/square-bingo/${encodeURIComponent(eventId)}`;

export function playHref(path: string, signedIn: boolean): string {
  return signedIn ? path : joinHref(path);
}

// The Bingo card for a game: the card screen, through /join when signed out.
export function bingoCardHref(eventId: string, signedIn: boolean): string {
  return playHref(bingoCardPath(eventId), signedIn);
}
