// WHEN THE STANDINGS ARE FROM. The API works them out once after a score changes and saves them;
// for a second or so after a game ends, pages get the last ones with their time. One wording for the
// bracket page, a party's page and its TV, and Survivor, and one rule for how soon to look again.
import { etDateTime, type NflBracketStandings } from '../api';

type Timed = Pick<NflBracketStandings, 'closed' | 'updatedAt' | 'updating'>;
const at = (iso: string) => etDateTime(iso, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true });

export const beingAdded = (from: string): string => `New results are being added. These standings are from ${at(from)}.`;

// null before picks close, and from an API that doesn't send a time.
export function standingsTime(s: Timed): string | null {
  if (!s.closed || s.updating === undefined) return null;
  if (!s.updatedAt) return 'Picks have just closed. The first standings are on their way.';
  return s.updating ? beingAdded(s.updatedAt) : `Updated ${at(s.updatedAt)}.`;
}

// Look again in 4 to 7 seconds while new ones are on their way (spread out, so a whole crowd
// doesn't ask at once), for a minute at most; null = nothing to wait for.
const QUICK_TRIES = 10;
export const lookAgainMs = (all: Timed[], tries: number): number | null =>
  (tries < QUICK_TRIES && all.some((s) => s.closed && s.updating) ? 4_000 + Math.random() * 3_000 : null);
