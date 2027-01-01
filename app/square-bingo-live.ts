// ============================================================================
// LIVE SQUARE BINGO -- THE WORDS. Pure: what the card page says about the live layer
// (API live-bingo/live-card.ts). Display only: nothing here is a result.
//
// Every live sentence says "Live, not final" or makes clear the final box score decides. Five in
// a row says "so far" and never that the card won or will be paid: points and wins come only from
// the final box score, as before.
// ============================================================================
import { etDateTime, SquareBingoLiveCell, SquareBingoLiveOn } from './api';

const UNIT: Readonly<Record<string, [string, string]>> = {
  points: ['point', 'points'], tpm: ['three', 'threes'], reb: ['rebound', 'rebounds'], ast: ['assist', 'assists'],
  stl: ['steal', 'steals'], blk: ['block', 'blocks'], pf: ['foul', 'fouls'], fta: ['free throw attempt', 'free throw attempts'],
  ftm: ['free throw', 'free throws'], tov: ['turnover', 'turnovers'], orb: ['offensive rebound', 'offensive rebounds'], minutes: ['minute', 'minutes'],
};
const unitWord = (unit: string | undefined, n: number) => {
  const u = unit ? UNIT[unit] : undefined;
  return u ? (n === 1 ? u[0] : u[1]) : '';
};
const titleName = (s: string) => s.toLowerCase().replace(/(^|[\s.'-])([a-z])/g, (_, a, b) => a + b.toUpperCase());

// "7 of 10 threes" (and whose: a player's name, or a team's). null when there is no count.
export function progressWords(c: SquareBingoLiveCell | undefined, teams?: { home: string; away: string }): string | null {
  if (!c || c.current === undefined) return null;
  const cur = Math.round(c.current * 10) / 10;
  const base = c.target !== undefined ? `${cur} of ${c.target} ${unitWord(c.unit, c.target)}` : `${cur} ${unitWord(c.unit, cur)}`;
  const who = c.leader === 'home' ? teams?.home : c.leader === 'away' ? teams?.away : c.leader ? titleName(c.leader) : null;
  return who ? `${base.trim()} (${who})` : base.trim();
}

// The short count for the cell itself: "7/10".
export function progressShort(c: SquareBingoLiveCell | undefined): string | null {
  if (!c || c.current === undefined || c.target === undefined) return null;
  return `${Math.round(c.current)}/${c.target}`;
}

// The state words for one square on the live card (panel, list, aria-label).
export function liveCellWords(c: SquareBingoLiveCell | undefined): string {
  if (!c) return 'Live, not final';
  if (c.lit) return 'Lit by live stats. Live, not final: the final box score decides';
  if (c.waitsFor === 'four-corners') return 'A Four Corners square: decided by the halftime score';
  if (c.waitsFor === 'final') return 'This one can still change, so it stays unlit until the final box score';
  return 'Not yet. Live, not final';
}

const clockText = (s: number | null) => (s === null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
const quarterText = (p: number | null) => (p === null ? '' : p <= 4 ? ['1st', '2nd', '3rd', '4th'][p - 1] + ' quarter' : p === 5 ? 'OT' : `${p - 4}OT`);
const periodText = (p: number | null) => (p === null ? '' : p === 1 ? '1st half' : p === 2 ? '2nd half' : p === 3 ? 'OT' : `${p - 2}OT`);
const timeText = (iso: string) => etDateTime(iso, { hour: 'numeric', minute: '2-digit', zone: true });

// The band above the card: where the game is, said once.
export function liveBand(v: SquareBingoLiveOn, league?: string): { tone: 'live' | 'halftime' | 'paused' | 'over' | 'waiting'; title: string; text: string } {
  const at = v.lastUpdateAt ? timeText(v.lastUpdateAt) : null;
  switch (v.status) {
    case 'halftime':
      return { tone: 'halftime', title: 'Halftime', text: 'Live, not final. Squares light up from the school’s live stats; your card settles from the final box score.' };
    case 'paused':
      return { tone: 'paused', title: 'Live stats paused', text: `${at ? `Last update ${at}. ` : ''}Your card catches up when the stats come back. Live, not final.` };
    case 'game-over':
      return { tone: 'over', title: 'Game over', text: 'Waiting for the final box score. Lit squares are live, not final, until it comes in.' };
    case 'waiting':
      return { tone: 'waiting', title: 'Live, not final', text: 'Live stats haven’t started for this game yet. Squares light up once they do.' };
    default:
      return { tone: 'live', title: 'Live, not final', text: `${v.period !== null ? `${(league === 'cwbb' ? quarterText : periodText)(v.period)} ${clockText(v.clockS)}. ` : ''}Squares light up from the school’s live stats; your card settles from the final box score.` };
  }
}
