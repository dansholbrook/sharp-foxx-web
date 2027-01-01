// THE WORDS ON HOME'S CALL YOUR SHOT BLOCK (featured.tsx). Pure.
//
// The headline is a question a fan can answer: "Will RJ Barrett score 27 or more tonight?" It is
// built from the API's own words for the stat (shot-stats.ts there: "scores 27 or more points"), so
// a stat added later still reads as a sentence.
import { etDateKey, etDateTime, etWeekday, FeaturedShot } from '../api';

// The line under the name everywhere the game is introduced: home, Play, Stats and its own page.
export const SHOT_HOW = 'Pick a player and a number. The harder it is, the more points you win.';
// The same, short, for a small tile (both home pages).
export const SHOT_TILE = 'Pick a player and a number. Hit it and win points.';

const DAY = 86_400_000;
const TONIGHT_FROM = 17;                  // a start at 5 PM ET or later is tonight; before that, today
const noon = (key: string) => Date.parse(`${key}T12:00:00Z`);

export function whenWord(at: string, now: number): string {
  const day = etDateKey(at); const ahead = Math.round((noon(day) - noon(etDateKey(new Date(now).toISOString()))) / DAY);
  if (ahead <= 0) return Number(etDateTime(at, { hour: '2-digit', hourCycle: 'h23' })) >= TONIGHT_FROM ? 'tonight' : 'today';
  if (ahead === 1) return 'tomorrow';
  return ahead < 7 ? `on ${etWeekday(at)}` : `on ${etDateTime(at, { month: 'short', day: 'numeric' })}`;
}

// "scores" -> "score", "hands out" -> "hand out". A college team's verb already has no s.
const PLAIN: Record<string, string> = { has: 'have', rushes: 'rush', catches: 'catch' };
function plainVerb(s: FeaturedShot): string {
  const [first, ...rest] = s.words.slice(0, s.words.indexOf(` ${s.number} `)).split(' ');
  const verb = [PLAIN[first] ?? (s.kind === 'player' ? first.replace(/s$/, '') : first), ...rest].join(' ');
  return verb === 'have' && !/yard/.test(s.noun) ? 'get' : verb;      // "get 2 or more assists", but "have 80 or more receiving yards"
}

// The question, in three parts so the page can colour the number.
export function question(s: FeaturedShot, now: number): { before: string; number: string; after: string } {
  const verb = plainVerb(s); const when = whenWord(s.at, now);
  if (s.number === 1) return { before: `Will ${s.name} ${verb} `, number: `${/^[aeiou]/i.test(s.one) ? 'an' : 'a'} ${s.one}`, after: ` ${when}?` };
  // "score 27 or more" needs no "points".
  const noun = verb === 'score' && s.noun === 'points' ? '' : ` ${s.noun}`;
  return { before: `Will ${s.name} ${verb} `, number: `${s.number} or more`, after: `${noun} ${when}?` };
}

// The chart holds every game of the season he has played (values), the ones that got there lit (hits).
const words = (s: FeaturedShot) => (s.kind === 'team' ? { their: 'Their', they: 'they', have: 'They’ve', havent: 'They haven’t' } : { their: 'His', they: 'he', have: 'He’s', havent: 'He hasn’t' });
export function chartLabel(s: FeaturedShot): string {
  const w = words(s);
  return `${w.their} ${s.values.length === 1 ? 'one game' : 'games'} this season.${s.hits > 0 ? ` Orange means ${w.they} got there.` : ''}`;
}
export function doneIt(s: FeaturedShot): string {
  const w = words(s); const n = s.values.length; const games = n === 1 ? 'game' : 'games';
  if (s.hits === 0) return `${w.havent} done it in ${n} ${games}`;
  if (n === 1) return `${w.have} done it in ${w.their.toLowerCase()} one game`;
  return `${w.have} done it in ${s.hits === n ? 'all' : `${s.hits} of`} ${n} ${games}`;
}
export const winWords = (points: number) => `Win ${points.toLocaleString('en-US')} ${points === 1 ? 'point' : 'points'}`;
