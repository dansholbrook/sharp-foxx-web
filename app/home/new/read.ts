// WHAT THE NEW HOME PAGE SHOWS, read once by OUR SERVER and sent as finished HTML, so a phone on
// gym WiFi makes no API call to see the page. Kept 15 seconds and shared by everyone; nothing here
// is about one person. That also bounds the switch: NEW_HOME_ENABLED off on the API brings the
// old page back within 15 seconds, with no web deploy.
//
// Each read fails alone and is given 2.5 seconds. /home failing keeps the last answer for ten
// minutes; with none, the old page shows, which has its own words for an API that is down.
import { API_BASE, HomeData, NflBracketView, OpenToday } from '../../api';

// The playoff bracket, or its Second Chance while that one takes picks.
//   soon  on, but waiting for the 14 seeds        closed  the games are being played
//   open  taking picks until closesAt             over    the Big Game is done
export type BracketNow = { state: 'soon' | 'closed' | 'over' } | { state: 'open'; second: boolean; games: number; closesAt: string | null };
export function bracketNow({ bracket, secondChance }: NflBracketView): BracketNow {
  if (!bracket || bracket.status === 'draft') return { state: 'soon' };
  const open = [secondChance, bracket].find((b) => b?.status === 'open');
  if (open) return { state: 'open', second: open.kind === 'second', games: open.slots.length, closesAt: open.closesAt };
  return { state: bracket.status === 'final' ? 'over' : 'closed' };
}
export interface HomeRead { home: HomeData; open: OpenToday | null; bracket: BracketNow | null; at: string }

const KEEP_MS = 15_000;
const LAST_GOOD_MS = 10 * 60_000;
const WAIT_MS = 2_500;

async function get(path: string): Promise<{ status: number; body: any }> {
  const r = await fetch(`${API_BASE}${path}`, { cache: 'no-store', signal: AbortSignal.timeout(WAIT_MS) });
  return { status: r.status, body: r.ok ? await r.json() : null };
}

let last: { at: number; value: HomeRead | null } | null = null;
let busy: Promise<HomeRead | null> | null = null;

async function read(): Promise<HomeRead | null> {
  const home = await get('/home');
  if (home.status === 404) return null;                       // an API from before this page
  if (!home.body) throw new Error(`/home answered ${home.status}`);
  if (home.body.enabled !== true) return null;
  const [open, bracket] = await Promise.all([
    get('/arena/open-today').then((r) => r.body as OpenToday | null, () => null),
    // The playoff bracket, when this API has one and it is on: 404 otherwise.
    get('/brackets/nfl').then((r) => (r.body ? bracketNow(r.body as NflBracketView) : null), () => null),
  ]);
  return { home: home.body, open, bracket, at: new Date().toISOString() };
}

export async function readHome(): Promise<HomeRead | null> {
  if (last && Date.now() - last.at < KEEP_MS) return last.value;
  busy ??= read()
    .then((value) => { last = { at: Date.now(), value }; return value; })
    .catch((e) => {
      console.error('home page read failed', e instanceof Error ? e.message : e);
      const made = last?.value ? Date.parse(last.value.at) : 0;
      return Date.now() - made < LAST_GOOD_MS ? last!.value : null;
    })
    .finally(() => { busy = null; });
  return busy;
}
