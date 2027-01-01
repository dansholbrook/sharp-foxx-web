// The words weekly Survivor uses in more than one place. Dates here are "2027-01-11": ET Mondays.
import { etDateTime, SurvivorNextStart, WeeklyPick } from '../api';

export const monthDay = (ymd: string): string => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
// A run can end in any week, so while one is going the next start is only the earliest it could be.
export function nextWords(n: SurvivorNextStart | null): string {
  if (!n) return 'Survivor is back next season.';
  return n.sure ? `The next one starts on Monday, ${monthDay(n.date)}.` : `The next one starts the Monday after this one ends: ${monthDay(n.date)} at the earliest.`;
}
// Between runs, on a card or a tile.
export const startsWords = (n: SurvivorNextStart | null): string => (n ? `Starts Monday, ${monthDay(n.date)}.` : 'Back next season.');

export const tipWords = (iso: string): string => etDateTime(iso, { weekday: 'short', hour: 'numeric', minute: '2-digit', zone: true });
export const num = (n: number): string => n.toLocaleString('en-US');
export const fans = (n: number): string => `${num(n)} ${n === 1 ? 'fan' : 'fans'}`;

// "beat Kansas 78–70", "lost to Kansas 70–78", "game wasn’t played", "vs Kansas, Sat 7:00 PM ET".
export function pickWords(p: WeeklyPick): string {
  const score = p.teamScore !== null && p.opponentScore !== null ? ` ${p.teamScore}–${p.opponentScore}` : '';
  if (p.outcome === 'won') return `beat ${p.opponent ?? 'their opponent'}${score}`;
  if (p.outcome === 'lost') return `lost to ${p.opponent ?? 'their opponent'}${score}`;
  if (p.outcome === 'safe') return 'game wasn’t played, so you stayed in';
  if (score) return `vs ${p.opponent ?? 'TBD'}, ${score.trim()} now`;
  return `vs ${p.opponent ?? 'TBD'}${p.scheduledAt ? `, ${tipWords(p.scheduledAt)}` : ''}`;
}
