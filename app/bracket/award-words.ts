// THE PLAYOFF BRACKET'S POINTS, IN WORDS. One place, so the rules, the Play card, the results and
// the party TV can't disagree. Two numbers, always named apart:
//   the BRACKET SCORE   what right picks add up to. It orders the standings and nothing else.
//   the POINTS YOU WIN  the awards, added to your points after the Big Game.
import type { NflBracketAwards } from '../api';

const num = (n: number) => n.toLocaleString('en-US');
export const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 >= 11 && n % 100 <= 13 ? 0 : Math.min(n % 10, 4) % 4] ?? 'th'}`;
export const placeWord = (r: { place: number; tied: boolean }) => (r.tied ? `T${r.place}` : String(r.place));
export const placeSentence = (r: { place: number; tied: boolean }) => `${r.tied ? 'tied for ' : ''}${ordinal(r.place)}`;

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const paidPlaces = (a: NflBracketAwards) => a.places.map((p, i) => ({ p, place: ordinal(i + 1) })).filter((x) => x.p > 0);
const hasTop = (a: NflBracketAwards) => a.topPercent > 0 && a.topPoints > 0;

// One sentence for the Play card and the top of the page: what there is to win.
export function awardsLine(a: NflBracketAwards): string {
  const parts = [
    ...paidPlaces(a).map((x) => `${num(x.p)} for ${x.place}`),
    ...(hasTop(a) ? [`${num(a.topPoints)} for the rest of the top ${a.topPercent}%`] : []),
  ];
  if (a.bestPoints > 0) return `Every fan with the best score wins ${num(a.bestPoints)} points.`;
  return parts.length ? `Points to win: ${list(parts)}.` : '';
}
// A few words for a Play tile.
export function awardsShort(a: NflBracketAwards): string {
  if (a.bestPoints > 0) return `${num(a.bestPoints)} pts for the best score`;
  const first = paidPlaces(a)[0];
  return first ? `${num(first.p)} pts for ${first.place}` : hasTop(a) ? `${num(a.topPoints)} pts for the top ${a.topPercent}%` : 'just for fun';
}
// The rules' list.
export function awardRules(a: NflBracketAwards): string[] {
  const places = paidPlaces(a);
  return [
    ...(places.length ? [`${list(places.map((x) => `${x.place} place wins ${num(x.p)}`))}.`] : []),
    ...(hasTop(a) ? [`Everyone else in the top ${a.topPercent}% wins ${num(a.topPoints)}. We round up, and anyone with the same score as the last fan in gets it too.`] : []),
    ...(a.bestPoints > 0 ? [`Every fan with the best score wins ${num(a.bestPoints)}. If several fans tie for it, each of them gets the full ${num(a.bestPoints)}.`] : []),
    ...(a.payScore ? ['Every fan also wins points equal to their own bracket score.'] : ['Your bracket score isn’t added to your points. It only decides where you finish.']),
    'A bracket with a score of 0 doesn’t win points.',
  ];
}
