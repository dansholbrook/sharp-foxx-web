// The words and small sums a party's pages share. Say "Big Game", and never money or betting.
import { etDateTime, Party, PartyBoard, PartyGameFacts, PartyGuest, PartyWinner, PartyWinnerKey } from '../api';

export const SITE = 'Play free at sharpfoxx.com';
export const WON_AT: Record<PartyWinnerKey, string> = { q1: '1st quarter', half: 'Halftime', q3: '3rd quarter', final: 'Final' };

export const TBD = 'Teams to be decided';
export const versus = (g: Pick<PartyGameFacts, 'undecided' | 'away' | 'home' | 'neutral'>): string => (g.undecided ? TBD : `${g.away} ${g.neutral ? 'vs' : 'at'} ${g.home}`);
// "The Big Game: Bills vs Eagles", or "The Big Game. Teams to be decided".
export const gameWords = (g: PartyGameFacts): string => `${g.bigGame ? `The Big Game${g.undecided ? '. ' : ': '}` : ''}${versus(g)}`;
export const startWords = (g: { scheduledAt: string; startTimeTba: boolean }): string => (g.startTimeTba
  ? `${etDateTime(g.scheduledAt, { weekday: 'long', month: 'long', day: 'numeric' })}. Time to be announced`
  : etDateTime(g.scheduledAt, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true }));
export const startName = (g: PartyGameFacts): string => (g.league === 'nfl' ? 'kickoff' : 'tip-off');
export const playsWords = (p: { bingo: boolean; squares: boolean }): string => (p.bingo && p.squares ? 'Bingo and Squares' : p.bingo ? 'Bingo' : 'Squares');
export const people = (n: number): string => `${n.toLocaleString('en-US')} ${n === 1 ? 'person' : 'people'}`;
export const squaresWord = (n: number): string => `${n} ${n === 1 ? 'square' : 'squares'}`;

const ORDINAL = ['', '1st', '2nd', '3rd', '4th'];
export function periodWords(g: Party['game']): string {
  if (g.status === 'final') return 'Final';
  const p = (g.period ?? '').toUpperCase();
  if (p === 'HALF') return 'Halftime';
  if (p === 'F') return 'Final, not official yet';
  if (/^[1-4]$/.test(p)) return `${ORDINAL[Number(p)]} ${g.league === 'cbb' ? 'half' : 'quarter'}`;
  if (/OT/.test(p)) return 'Overtime';
  return 'In progress';
}
// "Score updated 12 seconds ago". Past two minutes in a live game it says so plainly.
export function scoreAge(g: Party['game'], now: number): string | null {
  if (!g.scoreAt || g.status !== 'live') return null;
  const s = Math.max(0, Math.round((now - Date.parse(g.scoreAt)) / 1000));
  const ago = s < 5 ? 'just now' : s < 90 ? `${s} second${s === 1 ? '' : 's'} ago` : `${Math.round(s / 60)} minutes ago`;
  return s > 120 ? `The score is running late. Last updated ${ago}.` : `Score updated ${ago}.`;
}
export function initials(name: string): string {
  const w = name.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (w.length === 0) return '?';
  return (w.length === 1 ? [...w[0]].slice(0, 2).join('') : [...w[0]][0] + [...w[w.length - 1]][0]).toUpperCase();
}
export const nameOf = (guests: PartyGuest[], no: number | null): string | null => guests.find((g) => g.no === no)?.name ?? null;
export function winnerName(guests: PartyGuest[], b: PartyWinner['boards'][number]): string {
  return b.why === 'removed' ? 'No winner: that guest was removed' : nameOf(guests, b.member) ?? 'Nobody has that square';
}
// What each square shows: the running square, and every one that has won.
export function marks(p: Party, board: PartyBoard): Map<number, 'won' | 'now'> {
  const m = new Map<number, 'won' | 'now'>();
  for (const w of p.winners) for (const b of w.boards) if (b.board === board.no) {
    if (w.state === 'official') m.set(b.cell, 'won'); else if (!m.has(b.cell)) m.set(b.cell, 'now');
  }
  return m;
}
export interface Row { no: number; name: string; place: number | null; note: string }
// Places first, as the API shares them out, then everyone else in the order they joined.
export function bingoRows(p: Party): Row[] {
  const place = new Map(p.bingoPlaces.map((x) => [x.no, x.place]));
  return p.guests.filter((g) => g.card !== 'none').map((g) => ({ no: g.no, name: g.name, place: place.get(g.no) ?? null,
    note: g.filled !== null ? `${g.bingo ? (p.bingoLive ? 'Five in a row, ' : 'Bingo! ') : ''}${g.filled} of 24` : g.card === 'checking' ? 'Checking the card' : 'Card in' }))
    .sort((a, b) => (a.place ?? 1e9) - (b.place ?? 1e9) || a.no - b.no);
}
// Where the live cards stand, said once.
export function liveWords(l: NonNullable<Party['bingoLive']>): string {
  const at = l.lastUpdateAt ? etDateTime(l.lastUpdateAt, { hour: 'numeric', minute: '2-digit', zone: true }) : null;
  if (l.status === 'paused') return `Live stats are paused${at ? ` since ${at}` : ''}. Cards catch up when they come back.`;
  if (l.status === 'game-over') return 'Game over. Checking the cards against the final box score.';
  return 'Live, not final. The final box score decides.';
}
export function squaresRows(p: Party): Row[] {
  const place = new Map(p.squaresPlaces.map((x) => [x.no, x.place]));
  return p.guests.filter((g) => g.wins > 0).map((g) => ({ no: g.no, name: g.name, place: place.get(g.no) ?? null, note: `${g.wins} ${g.wins === 1 ? 'win' : 'wins'}` }))
    .sort((a, b) => (a.place ?? 1e9) - (b.place ?? 1e9) || a.no - b.no);
}
// A code as people read it out: ABCD-EFGH-JKLM. The dashes are ignored when it is typed.
export const spokenLink = (url: string): string => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/p\/([A-Z0-9]{4})([A-Z0-9]{4})([A-Z0-9]{4})$/, '/p/$1-$2-$3');
