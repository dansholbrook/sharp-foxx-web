// Words shared by the shot's page, its picture and its link preview (server and client).
import { etDateTime, ShotDial, ShotPage, ShotPhase, ShotState, ShotStop } from '../api';

export const shotDay = (iso: string) => etDateTime(iso, { weekday: 'short', month: 'short', day: 'numeric' });
export const shotTitle = (s: ShotPage) => `${s.name} ${s.words} ${s.home ? 'vs' : 'at'} ${s.opponent}`;
export const unitOf = (s: Pick<ShotPage, 'one' | 'noun'>, n: number) => (n === 1 ? s.one : s.noun);
type Stands = { state: ShotState; at: string; phase?: ShotPhase; open?: boolean };
export const phaseOf = (s: Stands): ShotPhase => s.phase ?? (s.state !== 'open' ? 'done' : (s.open ?? Date.parse(s.at) > Date.now()) ? 'before' : 'on');
export const CHECKING = 'Final. Checking the official box score.';
// The one line an open shot says once its game has started. Null before that and after it settles.
export function phaseWords(s: Stands): string | null {
  const p = phaseOf(s);
  return p === 'on' ? 'Game on' : p === 'checking' ? CHECKING : p === 'off' ? 'The game is off. You get the shot back.' : null;
}
export function verdict(s: ShotPage): string {
  if (s.state === 'hit') return `Got ${s.value}. Called it`;
  if (s.state === 'miss') return `Got ${s.value}, ${s.number - s.value!} short`;
  return s.state === 'void' ? 'Void' : '';
}
export function voidWords(s: ShotPage): string {
  const why: Record<string, string> = { did_not_play: `${s.name} didn’t play`, postponed: 'The game was postponed', canceled: 'The game was canceled', moved: 'The game was moved to another day' };
  return `${why[s.voidReason ?? ''] ?? 'The game has no box score we can use'}, so this shot doesn’t count. Everyone gets theirs back.`;
}

// WHY THE PRICE DOESN'T LOOK LIKE THE COUNT, in real averages. Null when they roughly agree.
// The figure given always points the way the price went; when no opponent or home-and-road
// figure does, it is his own average and what that usually means.
export function whyWords(d: ShotDial, stop: ShotStop): string | null {
  const n = d.games.length; const seen = stop.hits / n; const p = stop.chance; const hi = Math.max(seen, p); const lo = Math.min(seen, p);
  if (stop.points === null || hi - lo < 0.12 || (lo > 0 && hi / lo < 1.5)) return null;
  const harder = p < seen; const w = d.why; const isHome = d.who.team.id === d.event.home.id; const opp = isHome ? d.event.away : d.event.home; const pro = d.sport !== 'cbb'; const f = (x: number) => x.toFixed(1);
  const lead = `We put this at about ${Math.max(1, Math.round(p * 100))}%.`;
  if (w.allows !== null && (harder ? w.allows <= w.leagueAllows * 0.96 : w.allows >= w.leagueAllows * 1.04)) {
    const the = pro ? 'The ' : '';
    if (d.stat.key === 'points' && d.sport !== 'nhl') return `${lead} ${the}${opp.name} allow${pro ? '' : 's'} ${f(w.allows)} points a game. The average team allows ${f(w.leagueAllows)}.`;
    return `${lead} Teams get ${f(w.allows)} ${d.stat.noun} a game against ${pro ? 'the ' : ''}${opp.name}. The average is ${f(w.leagueAllows)}.`;
  }
  const who = d.who.kind === 'team' ? d.who.name : 'He';
  if (w.here && (harder ? w.here.average <= w.average * 0.95 : w.here.average >= w.average * 1.05)) return `${lead} ${who} averages ${f(w.here.average)} ${w.here.home ? 'at home' : 'on the road'} and ${f(w.average)} overall.`;
  return `${lead} ${who} averages ${f(w.average)}, and ${n} games ${harder ? 'can make a hot run look normal' : 'can make a cold run look normal'}.`;
}
