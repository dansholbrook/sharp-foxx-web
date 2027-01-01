// LOCALHOST-ONLY MOCK DATA FOR THE HOME PAGE. Never shipped: home-data.ts imports this
// file only inside a NODE_ENV !== 'production' branch, and it refuses to load in a
// production build anyway (the throw below). Every name and score here is a stand-in
// for seeing the page's states; none of it is a real fixture.
//
// Open http://localhost:3001/?mock=<scenario> while logged out:
//   tonight    8 college bingo games tonight (6 shown + link), all three games open,
//              scores with college then pro
//   today      the first college bingo game starts before 5 PM ET: "today's game"
//   nba        no college bingo game left today: today's NBA games fill the list
//   later      no bingo game today: the next day's games, headline names the day
//   some-open  as tonight, but only Pick'em is open today
//   empty      the new reads exist but are empty: no bingo games this week, nothing
//              open, no games today
//   missing    the new reads are not deployed (404 / filter ignored): bingo list,
//              More to play today and Find your school are hidden; the hero button
//              goes to sign-up. This is what production looks like today.
//   winners    as tonight, plus "Just happened" winners (one marked Corrected); every
//              other scenario has no winners, so that section stays hidden
//   loading    every read hangs
//   error      every read fails
// The Play page (http://localhost:3001/play?mock=<scenario>, signed in or out) reads the
// same scenarios -- the bingo list and open-today -- and adds:
//   (tonight)      everything open; Pick'em and Score Squares go to the contests lobby
//   ids            as tonight, with contest ids: those two go straight to a contest
//   some-open      bingo tonight and Pick'em only: no "More to play today"
//   more-only      no bingo, Pick'em closed: Tonight is hidden, the other four show
//   bingo-only     bingo tonight, every flag false: Tonight is bingo alone
//   pickem-only    no bingo, only Pick'em open
//   later          bingo on a later day, everything open: "Tonight" with Pick'em, and
//                  bingo names its day
//   later-pickem   bingo two days out, only Pick'em and the Oracle open
//   empty          no bingo games, every game closed
//   some-closed    Who Wins? and Pick'em open, the rest closed, the Nightly Draw hidden
//   all-closed     no bingo games and every game closed: all cards faded
//   no-times       an API without the games block: open games only, no prices or times
//   flags-missing  open-today not deployed: bingo only, nothing guessed
//   flags-error    open-today fails: the same
//   bingo-missing  the bingo filter not deployed: Pick'em and the More section only
//   missing        neither deployed (production today): "can't be shown right now"
//   loading, error
// /play/who-wins?mock=one | none | error shows the Who Wins? landing's states.
// In the school box (every scenario except missing/loading/error), type:
//   st, thomas  four St. Thomases in four states
//   zzz         no matches
//   error       a failed search;   limit   the rate-limit message
//   anything else filters the short list below.
import type { BingoFeedItem, EventListItem, OpenToday, OpenTodayGames, SchoolLookupItem, SchoolLookupResult } from '../api';
import { etDateKey, etWallClockToIso } from '../api';
import type { HomeSource } from './home-data';

if (process.env.NODE_ENV === 'production') throw new Error('home-mock must never load in a production build');

const DELAY_MS = 450;
const wait = <T,>(v: T): Promise<T> => new Promise((r) => setTimeout(() => r(v), DELAY_MS));
const fail = (what: string): Promise<never> => new Promise((_, j) => setTimeout(() => j(new Error(`mock: ${what} failed`)), DELAY_MS));
const hang = <T,>(): Promise<T> => new Promise<T>(() => {});

// An ET wall-clock time `days` from today.
function at(days: number, hhmm: string): string {
  const key = etDateKey(new Date(Date.now() + days * 86_400_000).toISOString());
  return etWallClockToIso(`${key}T${hhmm}:00`) ?? new Date().toISOString();
}

let n = 0;
function game(away: string, home: string, scheduledAt: string, o: Partial<EventListItem> = {}, college = true): EventListItem {
  n++;
  const id = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  return {
    id, externalRef: null, source: null, coverage: 'feed', hasOpenPicks: false, bingo: null, sport: 'basketball',
    homeTeamId: null, awayTeamId: null, homeTeam: home, awayTeam: away,
    homeInstitution: college ? home : null, awayInstitution: college ? away : null,
    homeGender: 'mens', awayGender: 'mens', marketId: null, venue: null, neutralSite: false, startTimeTba: false,
    status: 'scheduled', scheduledAt, homeScore: null, awayScore: null, videoUrl: null, isLocalStream: false,
    createdAt: scheduledAt, updatedAt: scheduledAt, ...o,
  };
}
const cbb = { bingo: { window: 'open' as const, league: 'cbb' as const } };
const nfl = { sport: 'football' as const, bingo: { window: 'open' as const, league: 'nfl' as const } };
const nhl = { sport: 'hockey' as const, bingo: { window: 'open' as const, league: 'nhl' as const } };
const nba = { bingo: { window: 'open' as const, league: 'nba' as const } };

function collegeTonight(): EventListItem[] {
  return [
    game('Warner', 'Keiser', at(0, '19:00'), cbb), game('Ave Maria', 'Webber', at(0, '19:00'), cbb),
    game('Coastal Georgia', 'St. Thomas', at(0, '19:30'), cbb), game('Florida Memorial', 'Southeastern', at(0, '19:30'), cbb),
    game('Drake', 'Bradley', at(0, '20:00'), cbb), game('Belmont', 'Murray State', at(0, '20:00'), cbb),
    game('Rice', 'Tulane', at(0, '21:00'), cbb), game('Pepperdine', 'Gonzaga', at(0, '22:00'), cbb),
  ];
}
function nbaToday(): EventListItem[] {
  return [game('Thunder', 'Rockets', at(0, '19:30'), nba, false), game('Celtics', 'Knicks', at(0, '20:00'), nba, false)];
}
function scoresToday(): EventListItem[] {
  return [
    game('Missouri Baptist', 'Saint Louis', at(0, '15:00'), { status: 'live', homeScore: 41, awayScore: 33 }),
    game('McDaniel', 'George Mason', at(0, '16:00')),
    game('Cleveland', 'Duquesne', at(0, '14:00'), { status: 'final', homeScore: 88, awayScore: 61 }),
    game('Buccaneers', 'Falcons', at(0, '13:00'), { sport: 'football', status: 'final', homeScore: 24, awayScore: 20 }, false),
    game('Flyers', 'Blackhawks', at(0, '15:00'), { sport: 'hockey', status: 'live', homeScore: 2, awayScore: 1 }, false),
  ];
}

const SCHOOLS: SchoolLookupItem[] = [
  { id: '10000000-0000-4000-8000-000000000001', name: 'St. Thomas University', city: 'Miami Gardens', stateCode: 'FL', teams: [
    { teamId: '20000000-0000-4000-8000-000000000001', gender: 'mens', nextGame: {
      eventId: '00000000-0000-4000-8000-000000000003', scheduledAt: at(0, '19:30'), startTimeTba: false, status: 'scheduled',
      home: 'St. Thomas University', away: 'College of Coastal Georgia', neutralSite: false, bingo: 'open' } },
    { teamId: '20000000-0000-4000-8000-000000000002', gender: 'womens', nextGame: null },
  ] },
  { id: '10000000-0000-4000-8000-000000000002', name: 'University of St. Thomas', city: 'St. Paul', stateCode: 'MN', teams: [
    { teamId: '20000000-0000-4000-8000-000000000003', gender: 'mens', nextGame: {
      eventId: '00000000-0000-4000-8000-000000000090', scheduledAt: at(3, '20:00'), startTimeTba: false, status: 'scheduled',
      home: 'University of Denver', away: 'University of St. Thomas', neutralSite: false, bingo: null } },
    { teamId: '20000000-0000-4000-8000-000000000004', gender: 'womens', nextGame: {
      eventId: '00000000-0000-4000-8000-000000000091', scheduledAt: at(2, '00:00'), startTimeTba: true, status: 'scheduled',
      home: 'University of St. Thomas', away: 'Oral Roberts University', neutralSite: false, bingo: null } },
  ] },
  { id: '10000000-0000-4000-8000-000000000003', name: 'University of St. Thomas', city: 'Houston', stateCode: 'TX', teams: [
    { teamId: '20000000-0000-4000-8000-000000000005', gender: 'mens', nextGame: null },
    { teamId: '20000000-0000-4000-8000-000000000006', gender: 'womens', nextGame: null },
  ] },
  { id: '10000000-0000-4000-8000-000000000004', name: 'St. Thomas Aquinas College', city: 'Sparkill', stateCode: 'NY', teams: [
    { teamId: '20000000-0000-4000-8000-000000000007', gender: 'womens', nextGame: {
      eventId: '00000000-0000-4000-8000-000000000092', scheduledAt: at(0, '13:00'), startTimeTba: false, status: 'live',
      home: 'St. Thomas Aquinas College', away: 'Felician University', neutralSite: false, bingo: 'halftime-open' } },
  ] },
  { id: '10000000-0000-4000-8000-000000000005', name: 'Keiser University', city: 'West Palm Beach', stateCode: 'FL', teams: [
    { teamId: '20000000-0000-4000-8000-000000000008', gender: 'mens', nextGame: {
      eventId: '00000000-0000-4000-8000-000000000001', scheduledAt: at(0, '19:00'), startTimeTba: false, status: 'scheduled',
      home: 'Keiser University', away: 'Warner University', neutralSite: false, bingo: 'open' } },
  ] },
  { id: '10000000-0000-4000-8000-000000000006', name: 'Webber International University', city: 'Babson Park', stateCode: 'FL', teams: [] },
];

function schools(q: string): Promise<SchoolLookupResult> {
  const t = q.trim().toLowerCase();
  if (t.length < 2) return wait({ kind: 'items', items: [] });
  if (t === 'error') return fail('school lookup');
  if (t === 'limit') return wait({ kind: 'limited' });
  if (t === 'st' || t.includes('thomas')) return wait({ kind: 'items', items: SCHOOLS.filter((s) => s.name.includes('Thomas')) });
  return wait({ kind: 'items', items: SCHOOLS.filter((s) => s.name.toLowerCase().includes(t)) });
}

// The games block (open-today.service.ts) for a set of yes/no flags: an open game gets
// a closing time a few hours out and its real default prices; a closed one gets the
// next-open time the API would send (noon or midnight ET, or none for Score Squares).
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
type Flags = Pick<OpenToday, 'pickem' | 'oracle' | 'squares' | 'predictions' | 'bingo'>;
function gamesFor(f: Flags, hidden: Array<keyof Flags> = []): OpenTodayGames {
  const st = (k: keyof Flags) => (hidden.includes(k) ? 'hidden' as const : f[k] ? 'open' as const : 'closed' as const);
  const t = (k: keyof Flags, closesIn: number, next: string | null) =>
    ({ state: st(k), closesAt: st(k) === 'open' ? inHours(closesIn) : null, nextOpensAt: st(k) === 'closed' ? next : null });
  return {
    predictions: { ...t('predictions', 2, at(1, '12:00')), stake: { min: 25, max: 25 } },
    squares: { ...t('squares', 20, null), squareCost: 25, finalPayout: 2000,
      game: f.squares ? { away: 'Warner University', home: 'Keiser University', scheduledAt: inHours(20) } : null },
    pickem: { ...t('pickem', 2, at(1, '12:00')), gameCount: f.pickem ? 7 : null },
    bingo: { ...t('bingo', 4, at(1, '00:00')), extraCardCost: 50 },
    oracle: { ...t('oracle', 3, null) },
  };
}
const withGames = (f: Flags & Partial<OpenToday>, hidden: Array<keyof Flags> = []): OpenToday => ({
  pickemContestId: null, squaresContestId: null, ...f, games: gamesFor(f, hidden), squareBingo: { winPoints: 100, dailyPaidCards: 3 },
});
const NONE: Flags = { pickem: false, oracle: false, squares: false, predictions: false, bingo: false };
const CLOSED: OpenToday = withGames(NONE);
const ALL_OPEN: OpenToday = withGames({ pickem: true, oracle: true, squares: true, predictions: true, bingo: true });
const flags = (open: OpenToday) => () => wait({ kind: 'ok' as const, open });

function winners(): BingoFeedItem[] {
  const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  const w = (eventId: string, away: string, home: string, patterns: string[], min: number, corrected = false): BingoFeedItem =>
    ({ eventId, away, home, patterns, lines: patterns.length, recordedAt: ago(min), corrected, text: '' });
  return [
    w('00000000-0000-4000-8000-000000000081', 'Cleveland', 'Duquesne', ['straight_line'], 4),
    w('00000000-0000-4000-8000-000000000082', 'Missouri Baptist', 'Saint Louis', ['straight_line', 'letter_x'], 38),
    w('00000000-0000-4000-8000-000000000083', 'Drake', 'Bradley', ['four_corners'], 95, true),
    w('00000000-0000-4000-8000-000000000084', 'Rice', 'Tulane', ['foxx_trail'], 300),
  ];
}

export function mockSource(scenario: string): HomeSource {
  // Built ONCE per page load, so the bingo list and today's games share ids and the
  // scores section can leave out what the bingo list already shows.
  n = 0;
  const T = collegeTonight(); const N = nbaToday(); const S = scoresToday();
  const ok = (items: EventListItem[]) => () => wait({ kind: 'ok' as const, items });
  const base: HomeSource = {
    bingoGames: ok([...T, ...N]),
    openToday: flags(ALL_OPEN),
    todayGames: () => wait([...S, ...T, ...N]),
    schools,
    bingoFeed: () => wait({ kind: 'items' as const, items: [] }),
  };
  switch (scenario) {
    case 'today': {
      const early = [game('Cleveland', 'Duquesne', at(0, '14:00'), cbb), game('Mobile', 'Saint Louis', at(0, '15:00'), cbb), ...T];
      return { ...base, bingoGames: ok(early), todayGames: () => wait([...S, ...early, ...N]) };
    }
    case 'nba': {
      const tomorrow = [game('Drake', 'Bradley', at(1, '19:00'), cbb), game('Rice', 'Tulane', at(1, '20:00'), cbb)];
      return { ...base, bingoGames: ok([...N, ...tomorrow]), todayGames: () => wait([...S, ...N]) };
    }
    // NFL beside basketball: the same day, before it, and with no basketball this week.
    case 'nfl': {
      const f = [game('Packers', 'Bears', at(0, '16:30'), nfl, false), game('Rams', 'Panthers', at(0, '20:15'), nfl, false)];
      return { ...base, bingoGames: ok([...T, ...N, ...f]), todayGames: () => wait([...S, ...T, ...N, ...f]) };
    }
    case 'nfl-first': {
      const f = [game('Packers', 'Bears', at(0, '20:15'), nfl, false)];
      return { ...base, bingoGames: ok([...f, game('Warner', 'Keiser', at(1, '19:00'), cbb)]), todayGames: () => wait([...S, ...f]) };
    }
    case 'nfl-only': {
      const f = [game('Packers', 'Bears', at(0, '16:30'), nfl, false), game('Rams', 'Panthers', at(0, '20:15'), nfl, false)];
      return { ...base, bingoGames: ok(f), todayGames: () => wait([...S, ...f]) };
    }
    // NHL beside basketball, with the NFL too, and with no basketball this week.
    case 'nhl': case 'nhl-nfl': case 'nhl-only': {
      const h = [game('Bruins', 'Rangers', at(0, '19:00'), nhl, false), game('Oilers', 'Kings', at(0, '22:00'), nhl, false)];
      const f = scenario === 'nhl-nfl' ? [game('Packers', 'Bears', at(0, '16:30'), nfl, false)] : [];
      return { ...base, bingoGames: ok(scenario === 'nhl-only' ? h : [...T, ...f, ...h]), todayGames: () => wait([...S, ...T, ...f, ...h]) };
    }
    case 'later': {
      const items = [game('Drake', 'Bradley', at(2, '19:00'), cbb), game('Belmont', 'Murray State', at(2, '20:00'), cbb), game('Rice', 'Tulane', at(3, '19:00'), cbb)];
      return { ...base, bingoGames: ok(items), todayGames: () => wait(S) };
    }
    case 'winners':
      return { ...base, bingoFeed: () => wait({ kind: 'items' as const, items: winners() }) };
    case 'some-open':
      return { ...base, openToday: flags(withGames({ ...NONE, pickem: true })) };
    // Some open, some closed (one with a next time, one "Check back soon"), the Nightly Draw hidden as broken.
    case 'some-closed':
      return { ...base, openToday: flags(withGames({ ...NONE, predictions: true, pickem: true }, ['bingo'])) };
    // Every game closed and no bingo game this week: every card faded.
    case 'all-closed':
      return { ...base, bingoGames: ok([]), openToday: flags(CLOSED), todayGames: () => wait(S) };
    // The API without the games block: only open games, no prices or times.
    case 'no-times':
      return { ...base, openToday: flags({ ...ALL_OPEN, games: null, squareBingo: null }) };
    case 'empty':
      return { ...base, bingoGames: ok([]),
        openToday: flags(CLOSED), todayGames: () => wait([]) };
    // ---- Play page states (/play?mock=...) ----
    case 'ids':
      return { ...base, openToday: flags({ ...ALL_OPEN,
        pickemContestId: 'c0000000-0000-4000-8000-000000000001', squaresContestId: 'c0000000-0000-4000-8000-000000000002' }) };
    case 'more-only':
      return { ...base, bingoGames: ok([]), openToday: flags(withGames({ pickem: false, oracle: true, squares: true, predictions: true, bingo: true })) };
    case 'bingo-only':
      return { ...base, openToday: flags(CLOSED) };
    case 'pickem-only':
      return { ...base, bingoGames: ok([]), openToday: flags(withGames({ ...NONE, pickem: true })) };
    case 'later-pickem':
      return { ...base, bingoGames: ok([game('Drake', 'Bradley', at(2, '19:00'), cbb)]), openToday: flags(withGames({ ...NONE, pickem: true, oracle: true })) };
    case 'flags-missing':
      return { ...base, openToday: () => wait({ kind: 'missing' as const }) };
    case 'flags-error':
      return { ...base, openToday: () => fail('open today') };
    case 'bingo-missing':
      return { ...base, bingoGames: () => wait({ kind: 'missing' as const }) };
    case 'missing':
      return { ...base, bingoGames: () => wait({ kind: 'missing' }), openToday: () => wait({ kind: 'missing' }),
        todayGames: () => wait(S), schools: () => wait({ kind: 'missing' }), bingoFeed: () => wait({ kind: 'missing' as const }) };
    case 'loading':
      return { bingoGames: hang, openToday: hang, todayGames: hang, schools: hang, bingoFeed: hang };
    case 'error':
      return { bingoGames: () => fail('bingo games'), openToday: () => fail('open today'), todayGames: () => fail('today'), schools: () => fail('school probe'), bingoFeed: () => fail('bingo feed') };
    default:
      return base;
  }
}
