// Shared by the two game lists (2026-12-29): /play/squares and /play/who-wins.
import { etDateKey, etDateTime } from '../api';

// "Today, 7:00 PM ET", "Tomorrow, 7:30 PM ET", else "Wed, Dec 31, 7:00 PM ET".
// A game with no announced start time shows its day alone, with "time to be set".
export function tipWords(iso: string, tba: boolean, now: Date): string {
  const day = etDateKey(iso);
  const today = etDateKey(now.toISOString());
  const tomorrow = etDateKey(new Date(now.getTime() + 86_400_000).toISOString());
  const dayPart = day === today ? 'Today'
    : day === tomorrow ? 'Tomorrow'
      : etDateTime(iso, { weekday: 'short', month: 'short', day: 'numeric' });
  if (tba) return `${dayPart}, time to be set`;
  return `${dayPart}, ${etDateTime(iso, { hour: 'numeric', minute: '2-digit', zone: true })}`;
}

// The league a game is in, from the API's "sport:level:gender" key.
export function leagueWord(league: string): string {
  const [sport, level, gender] = league.split(':');
  const w = gender === 'womens' ? "Women's " : '';
  if (level === 'pro') {
    const pro: Record<string, string> = { basketball: gender === 'womens' ? 'WNBA' : 'NBA', football: 'NFL', hockey: 'NHL', baseball: 'MLB', soccer: 'Soccer' };
    return pro[sport] ?? sport;
  }
  if (level === 'college') {
    const col: Record<string, string> = { basketball: 'college basketball', football: 'college football', hockey: 'college hockey', baseball: 'college baseball' };
    return `${w}${col[sport] ?? `college ${sport}`}`.replace(/^./, (c) => c.toUpperCase());
  }
  return sport ? sport[0].toUpperCase() + sport.slice(1) : '';
}

export const pts = (n: number) => n.toLocaleString('en-US');
