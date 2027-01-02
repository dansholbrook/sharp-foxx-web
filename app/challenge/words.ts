// The Founding Fan Challenge's words and links, used by all four pages. Rules: API challenge-score.ts.
import type { ChallengeGameKey, ChallengeMark, ChallengeRun, ChallengeTodayGame } from '../api';
import { bingoCardPath } from '../play/play-links';

export const TITLE = 'Founding Fan Challenge';
export const PRIZES = 'Prizes to be announced.';
// Not the points fans spend on the site. Said wherever the two could be mixed up.
export const ONLY_HERE = 'Challenge points only count toward the Challenge.';
export const CHECK_DAYS = 7;       // API challenge-runs.service.ts
export const GAME: Record<ChallengeGameKey, string> = { bingo: 'Bingo', pickem: 'Pick’em', oracle: 'Beat the Oracle', shot: 'Call Your Shot' };
export const MARK: Record<ChallengeMark, string> = { staff: 'Staff', founder: 'Founder', household: 'Staff or founder’s household', player: 'Player', coach: 'Coach', second_account: 'Second account', not_us_resident: 'Not a US resident' };

const noon = (ymd: string) => new Date(`${ymd}T12:00:00Z`);
export const monthDay = (ymd: string): string => noon(ymd).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
export const weekday = (ymd: string, weekday: 'short' | 'long' = 'short'): string => noon(ymd).toLocaleDateString('en-US', { timeZone: 'UTC', weekday });
export const addDays = (ymd: string, n: number): string => new Date(noon(ymd).getTime() + n * 86_400_000).toISOString().slice(0, 10);
export const points = (n: number): string => `${n} Challenge ${n === 1 ? 'point' : 'points'}`;
export const dates = (r: Pick<ChallengeRun, 'startsOn' | 'endsOn'>): string => `${monthDay(r.startsOn)} to ${monthDay(r.endsOn)}`;

// Why this account can't win, said to its own fan only.
export function whyWords(why: ChallengeMark | 'test'): string {
  if (why === 'second_account') return 'You can play and earn the badge. It’s one entry per person, so a second account can’t win and isn’t in the standings.';
  if (why === 'not_us_resident') return 'You can play and earn the badge. Only US residents can win, so you aren’t in the standings.';
  const who = { staff: 'SharpFoxx staff', founder: 'Founders', household: 'People who live with staff or founders', player: 'Players', coach: 'Coaches', test: 'Test accounts' }[why];
  return `You can play and earn the badge. ${who} can’t win, so you aren’t in the standings.`;
}

export function gameHref(g: ChallengeTodayGame): string {
  switch (g.game) {
    case 'bingo': return g.eventId ? bingoCardPath(g.eventId) : '/arena/square-bingo';
    case 'pickem': return g.contestId ? `/contests/${encodeURIComponent(g.contestId)}` : '/play/game/pickem';
    case 'oracle': return g.status === 'closed' ? '/play/game/oracle' : '/arena/oracle';
    case 'shot': return '/shot';
  }
}
// What a win pays, before playing.
export const WIN_WORDS: Record<ChallengeGameKey, string> = {
  bingo: 'A bingo on your first card adds 1.', pickem: '4 of your first 5 picks right adds 1.', oracle: 'If your side wins, it adds 1.', shot: 'A hit adds 1, or 2 if it’s a 30% shot or less.',
};
// What became of a game already played today.
export function resultWords(g: ChallengeTodayGame): string {
  if (!g.counted) return 'Played. Your first games today already count, so this one adds nothing.';
  if (g.win === 'off') return 'Called off. You keep the point for playing.';
  if (g.win === 'none') return 'Runs longer than a day, so it’s 1 point for playing.';
  const shot = g.game === 'shot' && g.percent !== null ? `A ${g.percent}% shot. ` : '';
  if (g.win === 'won') return shot + (g.worth ? { bingo: 'You got a bingo.', pickem: `You got ${g.right} of your first 5 right.`, oracle: 'Your side won.', shot: 'You hit it.' }[g.game] : 'You hit it. Over 60%, so it adds nothing.');
  if (g.win === 'lost') return shot + { bingo: 'No bingo on this card.', pickem: 'Fewer than 4 of your first 5 were right.', oracle: 'Your side lost.', shot: 'It missed.' }[g.game];
  if (!g.worth) return `${shot}Over 60%, so a hit adds nothing.`;
  return shot + { bingo: 'A bingo adds 1.', pickem: '4 of your first 5 right adds 1.', oracle: 'If your side wins, it adds 1.', shot: `A hit adds ${g.worth}.` }[g.game];
}
