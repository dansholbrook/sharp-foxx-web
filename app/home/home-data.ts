// THE HOME PAGE'S READS, AND THE RULES THAT TURN THEM INTO SECTIONS (2026-12-27).
//
// Every read the logged-out home page makes goes through a HomeSource. The real one
// calls app/api.ts. On localhost only, ?mock=<scenario> swaps in home-mock.ts so every
// state can be seen (scenarios listed there). The mock is loaded with a dynamic import
// INSIDE a NODE_ENV check that Next.js inlines at build time, so a production build
// drops the branch and never ships the mock; home-mock.ts also refuses to load in
// production as a second lock.
//
// THREE READS ARE NOT DEPLOYED YET (home page API spec, approved 2026-12-27, built
// after the picks fix): GET /events?bingo=open (plus each item's bingo field),
// GET /arena/open-today and GET /school-lookup. Until then each answers 'missing' and
// its section is hidden. For /events the test is applied.bingo, because an older
// build drops the unknown filter and answers 200 with every game.

import { cardOpenNow } from '../play/cards-open';
import {
  BingoFeedResult,
  EventListItem,
  getBingoFeed,
  etDateKey,
  etDateTime,
  etWallClockToIso,
  etWeekday,
  getGames,
  getOpenToday,
  lookupSchools,
  OpenTodayResult,
  SchoolLookupResult,
  SquareBingoLeague,
} from '../api';

export type BingoResult = { kind: 'missing' } | { kind: 'ok'; items: EventListItem[] };

export interface HomeSource {
  // token: signed in, each game carries the fan's chips, so a game they hold a card on says so.
  bingoGames(now: Date, token?: string | null): Promise<BingoResult>;
  openToday(fresh?: boolean): Promise<OpenTodayResult>;
  // token: signed in, each game carries the fan's chips (include=chips); signed out, only what can be played.
  todayGames(now: Date, token?: string | null): Promise<EventListItem[]>;
  schools(q: string, signal?: AbortSignal): Promise<SchoolLookupResult>;
  // The "Just happened" winners: GET /arena/square-bingo/feed (public, deployed).
  bingoFeed(hours: number): Promise<BingoFeedResult>;
}

const BINGO_DAYS_AHEAD = 8;

// The sports with their own bingo squares beside basketball, in the order they are listed.
export const OTHER_BINGO = [{ league: 'nfl', sport: 'football', name: 'NFL' }, { league: 'nhl', sport: 'hockey', name: 'NHL' }] as const;
export type BingoSport = 'basketball' | (typeof OTHER_BINGO)[number]['sport'];
export const isOtherBingo = (e: EventListItem): boolean => OTHER_BINGO.some((o) => o.league === e.bingo?.league);
export const bingoSportOf = (league: SquareBingoLeague): BingoSport => OTHER_BINGO.find((o) => o.league === league)?.sport ?? 'basketball';

const realSource: HomeSource = {
  async bingoGames(now, token = null) {
    // From four hours ago, so a game at halftime is still in the list.
    const ask = {
      bingo: 'open' as const,
      dateFrom: new Date(now.getTime() - 4 * 3600_000).toISOString(),
      dateTo: new Date(now.getTime() + BINGO_DAYS_AHEAD * 86_400_000).toISOString(),
      limit: 100,
      ...(token ? { include: 'chips' as const } : {}),
    };
    const page = await getGames(token, ask);
    if (page.applied?.bingo !== 'open') return { kind: 'missing' };
    const items = page.items.filter((e) => e.bingo != null);
    // A full page of basketball (a college Saturday) can end before the evening's NBA games: read
    // those on their own. If that fails, the list still shows.
    if (page.items.length >= ask.limit) {
      const has = new Set(items.map((e) => e.id));
      const nba = await getGames(token, { ...ask, league: 'nba' }).then((p) => p.items.filter((e) => e.bingo != null), () => []);
      items.push(...nba.filter((e) => !has.has(e.id)));
    }
    // NFL and NHL, each only while the API says its cards are on: its own read, because a full
    // Saturday of basketball fills the page above before a late start. If one fails, the rest still show.
    const on = OTHER_BINGO.filter((o) => page.applied?.bingoLeagues?.includes(o.league));
    const more = await Promise.all(on.map((o) => getGames(token, { ...ask, sport: o.sport }).then((p) => p.items.filter((e) => e.bingo != null), () => [])));
    const had = new Set(items.map((e) => e.id));
    return { kind: 'ok', items: [...items, ...more.flat().filter((e) => !had.has(e.id))] };
  },
  openToday: getOpenToday,
  async todayGames(now, token = null) {
    const today = etDateKey(now.toISOString());
    const midnight = etWallClockToIso(`${today}T00:00:00`);
    const end = etWallClockToIso(`${today}T23:59:59`);
    if (!today || !midnight || !end) throw new Error('home: could not work out today in ET');
    const page = await getGames(token, { status: 'scheduled,live,final', dateFrom: midnight, dateTo: end, limit: 100, include: 'chips' });
    return page.items;
  },
  schools: lookupSchools,
  bingoFeed: getBingoFeed,
};

let chosen: Promise<HomeSource> | null = null;
export function homeSource(): Promise<HomeSource> {
  if (chosen) return chosen;
  if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
    const scenario = new URLSearchParams(window.location.search).get('mock');
    if (scenario) {
      chosen = import('./home-mock').then((m) => m.mockSource(scenario));
      return chosen;
    }
  }
  chosen = Promise.resolve(realSource);
  return chosen;
}

// ---- the bingo list ------------------------------------------------------------
// College games by start time, soonest first. NBA games appear only on a day with
// no college bingo game left, and that day is used before moving to the next one.
// A game from before today (a late game at halftime after midnight) counts as today.
// Only games a card can be dealt for NOW (play/cards-open.ts): a pre-game card closes at
// the start time even when the read came before it.
//
// NFL (2026-12-31) and NHL (2027-01-01) never change that list: `games` is picked as if they had no
// game. Each comes beside it, in `others`, for the first day it has any, up to the basketball day:
// the same day, or sooner. With no basketball game at all this week, `games` is the one of the two
// that plays first (the NFL on the same day), and the other is beside it by the same rule.
export interface OtherBingo { league: 'nfl' | 'nhl'; sport: BingoSport; name: string; day: string; games: EventListItem[] }
export interface BingoDay { day: string; league: SquareBingoLeague; games: EventListItem[]; others: OtherBingo[] }
// Every game of the day's list, basketball first: what "the next game with no card" walks.
export const bingoDayGames = (d: BingoDay | null): EventListItem[] => (d ? [...d.games, ...d.others.flatMap((o) => o.games)] : []);
// The day to name a game by: an NFL or NHL game has its own.
export const bingoDayOf = (d: BingoDay, e: EventListItem): string => d.others.find((o) => o.games.includes(e))?.day ?? d.day;

export function pickBingoDay(items: EventListItem[], now: Date): BingoDay | null {
  const today = etDateKey(now.toISOString());
  const byDay = new Map<string, EventListItem[]>();
  const sorted = [...items]
    .filter((e) => cardOpenNow(e, now))
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt) || a.id.localeCompare(b.id));
  for (const e of sorted) {
    const k = etDateKey(e.scheduledAt);
    const day = k < today ? today : k;
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day)!.push(e);
  }
  const days = [...byDay.keys()].sort();
  const others: OtherBingo[] = OTHER_BINGO.flatMap((o) => {
    const day = days.find((d) => byDay.get(d)!.some((e) => e.bingo?.league === o.league));
    return day ? [{ ...o, day, games: byDay.get(day)!.filter((e) => e.bingo?.league === o.league) }] : [];
  });
  const beside = (day: string, but?: OtherBingo) => others.filter((o) => o !== but && o.day <= day);
  for (const day of days) {
    const games = byDay.get(day)!;
    const college = games.filter((e) => e.bingo?.league === 'cbb');
    if (college.length) return { day, league: 'cbb', games: college, others: beside(day) };
    const nba = games.filter((e) => e.bingo?.league === 'nba');
    if (nba.length) return { day, league: 'nba', games: nba, others: beside(day) };
  }
  const main = [...others].sort((a, b) => a.day.localeCompare(b.day))[0];
  return main ? { day: main.day, league: main.league, games: main.games, others: beside(main.day, main) } : null;
}

// The new home page's order (home/new, 2027-01-01): a pro game today or tomorrow leads, and college
// games show only when there is none. The same rule as the API's sample card (home.service.ts).
export function pickProFirst(items: EventListItem[], now: Date): BingoDay | null {
  const today = etDateKey(now.toISOString()); const tomorrow = etDateKey(new Date(now.getTime() + 86_400_000).toISOString());
  const dayOf = (e: EventListItem) => { const k = etDateKey(e.scheduledAt); return k < today ? today : k; };
  const pros = items.filter((e) => cardOpenNow(e, now) && (e.bingo?.league === 'nba' || e.bingo?.league === 'nfl') && dayOf(e) <= tomorrow)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt) || a.id.localeCompare(b.id));
  if (!pros.length) return pickBingoDay(items, now);
  const day = dayOf(pros[0]);
  const of = (l: SquareBingoLeague) => pros.filter((e) => dayOf(e) === day && e.bingo?.league === l);
  const nba = of('nba'); const nfl = of('nfl');
  // NHL games that day come beside them. They never lead: the sample card has none (home.service.ts).
  const nhl = items.filter((e) => cardOpenNow(e, now) && e.bingo?.league === 'nhl' && dayOf(e) === day).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt) || a.id.localeCompare(b.id));
  const others = OTHER_BINGO.flatMap((o): OtherBingo[] => { const games = o.league === 'nhl' ? nhl : nba.length ? nfl : []; return games.length ? [{ ...o, day, games }] : []; });
  return { day, league: nba.length ? 'nba' : 'nfl', games: nba.length ? nba : nfl, others };
}

// "today" when the next bingo game starts before 5 PM ET, "tonight" from 5 PM, and
// the weekday when it is on a later day.
const EVENING_HOUR_ET = 17;
function etHour(iso: string): number {
  const h = Number(etDateTime(iso, { hour: 'numeric', hourCycle: 'h23' }));
  return Number.isFinite(h) ? h : 0;
}
export function dayWord(first: EventListItem, day: string, now: Date): string {
  if (day === etDateKey(now.toISOString())) return etHour(first.scheduledAt) < EVENING_HOUR_ET ? 'Today' : 'Tonight';
  return etWeekday(first.scheduledAt);
}

// The time line on a bingo game card.
export function bingoWhen(e: EventListItem, now: Date): string {
  if (e.bingo?.window === 'halftime-open') return 'Halftime now';
  const isToday = etDateKey(e.scheduledAt) <= etDateKey(now.toISOString());
  const time = etDateTime(e.scheduledAt, { hour: 'numeric', minute: '2-digit', zone: true });
  if (e.startTimeTba) {
    return `${isToday ? 'Today' : etDateTime(e.scheduledAt, { weekday: 'short', month: 'short', day: 'numeric' })}, time TBA`;
  }
  if (isToday) return `${etHour(e.scheduledAt) < EVENING_HOUR_ET ? 'Today' : 'Tonight'}, ${time}`;
  return `${etDateTime(e.scheduledAt, { weekday: 'short', month: 'short', day: 'numeric' })}, ${time}`;
}

// ---- scores and other games ------------------------------------------------------
// Today's games not already in the bingo list. College first, pro last; within each,
// live, then upcoming by start time, then finals. "Pro" means neither side has a
// school attached, which is how the rest of the site tells them apart (teamLabel).
const STATUS_ORDER: Record<string, number> = { live: 0, scheduled: 1, final: 2 };
export function scoresList(today: EventListItem[], shownIds: Set<string>): EventListItem[] {
  const isPro = (e: EventListItem) => !e.homeInstitution && !e.awayInstitution;
  return today
    .filter((e) => !shownIds.has(e.id) && e.status in STATUS_ORDER)
    .sort((a, b) =>
      Number(isPro(a)) - Number(isPro(b)) ||
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      a.scheduledAt.localeCompare(b.scheduledAt) ||
      a.id.localeCompare(b.id));
}
