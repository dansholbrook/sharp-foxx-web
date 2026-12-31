'use client';

// /games -- SCORES (rebuilt 2026-12-29; tabs, day picker and league 2026-12-30).
//
// IN PLAIN VIEW: three tabs -- Today, Upcoming, Results -- a league choice and a search by
// team or school. On Today, a day picker with the previous and next day moves through the
// calendar (the heading becomes that day's date). Upcoming and Results have This week /
// This month / All dates. Behind "Filters": SharpFoxx broadcasts only, sport and state.
//
// A SEARCH shows the team's games in two lists: what's coming (soonest first) and past
// results (newest first), whatever tab or day is chosen, each with its own "Show more".
//
// ONE READ PER LIST: GET /events?include=chips brings the games and each one's chips
// together (and "Show more" one more read per 20). Signed out, the chips say only what can
// be played. On a final, a chip for something the fan never played is not shown
// (game-card.tsx).
//
// Everything is mirrored into the URL, so a link or a refresh keeps it.

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../auth-context';
import { AccessDenied } from '../nav';
import { canAccess } from '../roles';
import { CardGame, etDateKey, etWallClockToIso, GAME_LEAGUES, GameFilters, GameLeague, getGames } from '../api';
import { fanError } from '../fan-error';
import { GameCardGrid } from '../game-card';

const PAGE_SIZE = 20;

type When = 'today' | 'upcoming' | 'results';
type Window = 'week' | 'month' | 'all';
type Scope = 'foxx' | 'all';

const SPORTS = ['basketball', 'football', 'baseball', 'hockey', 'soccer', 'other'];
const STATES = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID',
  'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO',
  'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA',
  'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
];
const WHENS: Array<{ value: When; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'results', label: 'Results' },
];
const WINDOWS: Array<{ value: Window; label: string }> = [
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'all', label: 'All dates' },
];
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function shiftDays(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
const todayKey = () => etDateKey(new Date().toISOString());
// "Wed, Dec 30" -- a calendar date, formatted at noon UTC so no zone moves it.
function dayWords(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

const at = (day: string, t: string) => etWallClockToIso(`${day}T${t}`) ?? undefined;

// The status and date range a choice asks the server for. ET midnights throughout.
function range(when: When, win: Window, day: string): { status: string; dateFrom?: string; dateTo?: string } {
  const today = todayKey();
  if (!today) return { status: 'scheduled,live,final' };
  if (when === 'today') return { status: 'scheduled,live,final', dateFrom: at(day, '00:00:00'), dateTo: at(day, '23:59:59') };
  const days = win === 'week' ? 7 : win === 'month' ? 30 : 0;
  if (when === 'upcoming') {
    return days
      ? { status: 'scheduled,live', dateFrom: at(today, '00:00:00'), dateTo: at(shiftDays(today, days), '23:59:59') }
      : { status: 'scheduled,live' };
  }
  return days ? { status: 'final', dateFrom: at(shiftDays(today, -days), '00:00:00'), dateTo: new Date().toISOString() } : { status: 'final' };
}

// One list of games with its own paging: the day or tab, or one half of a search.
// filters null: the list is not shown and reads nothing.
function useGameList(token: string | null, filters: GameFilters | null) {
  const [items, setItems] = useState<CardGame[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const key = filters ? JSON.stringify(filters) : null;

  const load = useCallback(async (offset: number) => {
    if (!key) return;
    const f = JSON.parse(key) as GameFilters;
    const mine = ++seq.current;
    if (offset === 0) setLoading(true); else setLoadingMore(true);
    setError(null);
    try {
      const page = await getGames(token, { ...f, include: 'chips', limit: PAGE_SIZE, offset });
      if (mine !== seq.current) return;
      setItems((prev) => (offset === 0 ? page.items : [...prev, ...page.items]));
      setTotal(page.total);
    } catch (err) {
      if (mine === seq.current) setError(err instanceof Error ? err.message : 'Failed to load games');
    } finally {
      if (mine === seq.current) { setLoading(false); setLoadingMore(false); }
    }
  }, [token, key]);

  useEffect(() => {
    if (key) load(0);
    else { seq.current++; setItems([]); setTotal(0); setLoading(false); setError(null); }
  }, [key, load]);

  return { items, total, loading, loadingMore, error, more: () => load(items.length) };
}
type GameListState = ReturnType<typeof useGameList>;

function GameList({ title, list, now, empty, id }: { title: string; id: string; now: Date; empty: React.ReactNode; list: GameListState }) {
  const { items, total, loading, loadingMore, error, more } = list;
  return (
    <section className="pubhome-section scores-results" aria-labelledby={id}>
      <div className="pubhome-section-head">
        <h2 id={id} className="pubhome-section-title">{title}</h2>
        {!loading && !error && <span className="pubhome-muted">{total.toLocaleString()} {total === 1 ? 'game' : 'games'}</span>}
      </div>
      {error && <p className="error" role="alert">{fanError(error)}</p>}
      {loading && items.length === 0 && !error && <p className="pubhome-muted" aria-live="polite">Loading games…</p>}
      {!loading && !error && items.length === 0 && empty}
      {items.length > 0 && (
        <div className={loading ? 'gamesdir-results--busy' : undefined}>
          <GameCardGrid games={items} now={now} />
        </div>
      )}
      {items.length < total && (
        <div className="queue-more">
          <button type="button" className="pubhome-btn-ghost" disabled={loadingMore} onClick={more}>
            {loadingMore ? 'Loading…' : 'Show more'}
          </button>
          <span className="pubhome-muted">{`Showing ${items.length} of ${total.toLocaleString()}`}</span>
        </div>
      )}
    </section>
  );
}

function Games({ basePath }: { basePath: GamesBasePath }) {
  const router = useRouter();
  const params = useSearchParams();
  const { token, user } = useAuth();
  const allowed = !token || canAccess(user?.roles ?? [], '/games');

  const [when, setWhen] = useState<When>(() => {
    const t = params.get('when') ?? params.get('tab');
    return t === 'upcoming' || t === 'results' ? t : 'today';
  });
  const [day, setDay] = useState(() => {
    const d = params.get('date');
    return d && DAY_RE.test(d) ? d : todayKey();
  });
  const [league, setLeague] = useState<GameLeague>(() => {
    const l = params.get('league');
    return GAME_LEAGUES.some((g) => g.value === l) ? (l as GameLeague) : 'all';
  });
  const [q, setQ] = useState(params.get('q') ?? '');
  const [query, setQuery] = useState(params.get('q') ?? '');   // q, a quarter second after typing stops
  const [sport, setSport] = useState(params.get('sport') ?? '');
  const [stateCode, setStateCode] = useState(params.get('state') ?? '');
  const [win, setWin] = useState<Window>(() => {
    const w = params.get('window');
    return w === 'week' || w === 'month' ? w : 'all';
  });
  const [scope, setScope] = useState<Scope>(params.get('scope') === 'sharpfoxx' ? 'foxx' : 'all');
  const [open, setOpen] = useState(false);
  const [now] = useState(() => new Date());
  const today = todayKey();
  const isToday = day === today;

  useEffect(() => {
    const t = setTimeout(() => setQuery(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (query.trim()) qs.set('q', query.trim());
    if (when !== 'today') qs.set('when', when);
    if (when === 'today' && !isToday) qs.set('date', day);
    if (league !== 'all') qs.set('league', league);
    if (sport) qs.set('sport', sport);
    if (stateCode) qs.set('state', stateCode);
    if (win !== 'all' && when !== 'today') qs.set('window', win);
    if (scope === 'foxx') qs.set('scope', 'sharpfoxx');
    const s = qs.toString();
    router.replace(s ? `${basePath}?${s}` : basePath, { scroll: false });
  }, [router, basePath, query, when, day, isToday, league, sport, stateCode, win, scope]);

  const filterCount = [!!sport, !!stateCode, scope === 'foxx'].filter(Boolean).length;
  const searching = !!query.trim();
  const shared: GameFilters = {
    league: league === 'all' ? undefined : league,
    sport: sport || undefined,
    state: stateCode || undefined,
    coverage: scope === 'foxx' ? 'covered' : undefined,
  };

  const main = useGameList(token, allowed && !searching ? { ...shared, ...range(when, win, day) } : null);
  const upcoming = useGameList(token, allowed && searching ? { ...shared, q: query.trim(), status: 'scheduled,live', upcomingOnly: true } : null);
  const past = useGameList(token, allowed && searching ? { ...shared, q: query.trim(), status: 'final' } : null);
  // Nothing today and nothing narrowed: what is coming up instead of a blank.
  const quiet = allowed && !searching && when === 'today' && isToday && league === 'all' && filterCount === 0 && !main.loading && main.total === 0 && !main.error;
  const comingUp = useGameList(token, quiet ? { status: 'scheduled,live', upcomingOnly: true } : null);

  function clearFilters() { setSport(''); setStateCode(''); setScope('all'); }
  function clearSearch() { setQ(''); setQuery(''); }
  function pickWhen(w: When) { setWhen(w); if (w === 'today') setDay(today); clearSearch(); }

  if (!allowed) return <AccessDenied />;
  const heading = when === 'today' ? (isToday ? 'Today' : dayWords(day)) : when === 'upcoming' ? 'Upcoming' : 'Results';
  const leagueName = GAME_LEAGUES.find((g) => g.value === league)?.label ?? '';
  const narrowed = league !== 'all' || filterCount > 0;
  const emptyMain = (
    <div className="play-closed">
      <h3 className="play-closed-title">
        {when === 'today' ? `No ${league !== 'all' ? `${leagueName} ` : ''}games ${isToday ? 'today' : `on ${dayWords(day)}`}.` : 'No games match these choices.'}
      </h3>
      {filterCount > 0 && <button type="button" className="link-btn" onClick={clearFilters}>Clear filters</button>}
    </div>
  );

  return (
    <div className="pubhome play">
      <main className="pubhome-main">
        <header className="play-head">
          <h1 className="play-title">Scores</h1>
        </header>

        <div className="scores-tabs" role="tablist" aria-label="Which games">
          {WHENS.map((w) => {
            const on = !searching && when === w.value;
            return (
              <button key={w.value} type="button" role="tab" aria-selected={on}
                className={`scores-tab${on ? ' scores-tab--on' : ''}`} onClick={() => pickWhen(w.value)}>
                {w.label}
              </button>
            );
          })}
        </div>

        <div className="scores-bar">
          <label className="glist-search scores-search">
            <span className="glist-search-label">Search a team or school</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Keiser, Duke, Lakers…"
              autoComplete="off" enterKeyHint="search" />
          </label>
          <label className="scores-field scores-league">
            <span>League</span>
            <select className="gamesdir-input" value={league} onChange={(e) => setLeague(e.target.value as GameLeague)}>
              {GAME_LEAGUES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
            </select>
          </label>
          <button type="button" className="pubhome-btn-ghost scores-filters-btn" aria-expanded={open} aria-controls="scores-filters"
            onClick={() => setOpen((o) => !o)}>
            Filters{filterCount > 0 ? ` (${filterCount})` : ''}
          </button>
        </div>

        {!searching && when === 'today' && (
          <div className="scores-day" role="group" aria-label="Day">
            <button type="button" className="scores-day__step" aria-label={`Previous day, ${dayWords(shiftDays(day, -1))}`}
              onClick={() => setDay(shiftDays(day, -1))}>‹</button>
            <label className="scores-day__pick">
              <span className="sr-only">Pick a day</span>
              <input type="date" className="gamesdir-input" value={day}
                onChange={(e) => { if (DAY_RE.test(e.target.value)) setDay(e.target.value); }} />
            </label>
            <button type="button" className="scores-day__step" aria-label={`Next day, ${dayWords(shiftDays(day, 1))}`}
              onClick={() => setDay(shiftDays(day, 1))}>›</button>
            {!isToday && <button type="button" className="link-btn scores-day__today" onClick={() => setDay(today)}>Back to today</button>}
          </div>
        )}
        {!searching && when !== 'today' && (
          <div className="scores-filter-row scores-window" role="group" aria-label="Dates">
            {WINDOWS.map((w) => (
              <button key={w.value} type="button" className={`chip${win === w.value ? ' chip--on' : ''}`}
                aria-pressed={win === w.value} onClick={() => setWin(w.value)}>{w.label}</button>
            ))}
          </div>
        )}

        {open && (
          <div id="scores-filters" className="scores-filters">
            <div className="scores-filter-row" role="group" aria-label="Coverage">
              {([['all', 'All games'], ['foxx', 'SharpFoxx broadcasts']] as Array<[Scope, string]>).map(([v, label]) => (
                <button key={v} type="button" className={`chip${scope === v ? ' chip--on' : ''}`}
                  aria-pressed={scope === v} onClick={() => setScope(v)}>{label}</button>
              ))}
            </div>
            <div className="scores-filter-row">
              <label className="scores-field">
                <span>Sport</span>
                <select className="gamesdir-input" value={sport} onChange={(e) => setSport(e.target.value)}>
                  <option value="">All sports</option>
                  {SPORTS.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
                </select>
              </label>
              <label className="scores-field">
                <span>State</span>
                <select className="gamesdir-input" value={stateCode} onChange={(e) => setStateCode(e.target.value)}>
                  <option value="">All states</option>
                  {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
            </div>
            {filterCount > 0 && (
              <button type="button" className="link-btn" onClick={clearFilters}>Clear filters</button>
            )}
          </div>
        )}

        {searching ? (
          <>
            <p className="pubhome-muted scores-search-note">
              Every game for “{query.trim()}”{narrowed ? ', with your choices' : ''}.{' '}
              <button type="button" className="link-btn" onClick={clearSearch}>Clear search</button>
            </p>
            <GameList id="scores-coming-q" title="Coming up" list={upcoming} now={now}
              empty={<p className="pubhome-muted">No games coming up for “{query.trim()}”.</p>} />
            <GameList id="scores-past-q" title="Past results" list={past} now={now}
              empty={<p className="pubhome-muted">No results for “{query.trim()}” yet.</p>} />
          </>
        ) : (
          <GameList id="scores-main" title={league !== 'all' ? `${heading} · ${leagueName}` : heading} list={main} now={now} empty={emptyMain} />
        )}

        {quiet && comingUp.items.length > 0 && (
          <section className="pubhome-section" aria-labelledby="scores-coming">
            <div className="pubhome-section-head">
              <h2 id="scores-coming" className="pubhome-section-title">Coming up</h2>
              <button type="button" className="pubhome-section-link link-btn" onClick={() => pickWhen('upcoming')}>All upcoming <span aria-hidden="true">→</span></button>
            </div>
            <GameCardGrid games={comingUp.items.slice(0, 6)} now={now} />
          </section>
        )}
        {!token && (
          <p className="pubhome-muted scores-join">
            <Link href="/join?next=/games" className="pubhome-inline-link">Join free</Link> to get a bingo card, pick winners and claim squares on any game.
          </p>
        )}
      </main>
    </div>
  );
}

export type GamesBasePath = '/' | '/games';

export function GamesBrowse({ basePath }: { basePath: GamesBasePath }) {
  return (
    <Suspense fallback={<div className="pubhome play"><main className="pubhome-main"><p className="pubhome-muted">Loading games…</p></main></div>}>
      <Games basePath={basePath} />
    </Suspense>
  );
}
