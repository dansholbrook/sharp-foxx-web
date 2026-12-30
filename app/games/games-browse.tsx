'use client';

// /games -- SCORES (rebuilt 2026-12-29). Today's games by default, live first (the
// server's order: live, then scheduled soonest first, then finals newest first), each as
// the one game card (game-card.tsx) with the fan's chips. A search by school sits on top;
// every other filter -- Upcoming or Results instead of today, SharpFoxx games only,
// sport, state, date range -- is behind one "Filters" button.
//
// ONE READ PER PAGE: GET /events?include=chips brings the games and each one's chips
// together (and "Show more" one more read per 20). No per-game read. Signed out, the
// chips say only what can be played.
//
// A search looks past today: games from the last week and everything to come, so
// "Keiser" finds Keiser's next game even on a day they don't play.
//
// Filters and the search are mirrored into the URL, so a link or a refresh keeps them.

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../auth-context';
import { AccessDenied } from '../nav';
import { canAccess } from '../roles';
import { CardGame, etDateKey, etWallClockToIso, getGames } from '../api';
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

function shiftDays(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// The status and date range a choice asks the server for. ET midnights throughout.
function range(when: When, win: Window, q: string): { status: string; dateFrom?: string; dateTo?: string } {
  const now = new Date();
  const today = etDateKey(now.toISOString());
  if (!today) return { status: 'scheduled,live,final' };
  const at = (day: string, t: string) => etWallClockToIso(`${day}T${t}`) ?? undefined;
  if (q.trim() && when === 'today') {
    return { status: 'scheduled,live,final', dateFrom: at(shiftDays(today, -7), '00:00:00') };
  }
  if (when === 'today') return { status: 'scheduled,live,final', dateFrom: at(today, '00:00:00'), dateTo: at(today, '23:59:59') };
  const days = win === 'week' ? 7 : win === 'month' ? 30 : 0;
  if (when === 'upcoming') {
    return days
      ? { status: 'scheduled,live', dateFrom: at(today, '00:00:00'), dateTo: at(shiftDays(today, days), '23:59:59') }
      : { status: 'scheduled,live' };
  }
  return days ? { status: 'final', dateFrom: at(shiftDays(today, -days), '00:00:00'), dateTo: now.toISOString() } : { status: 'final' };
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

  const [items, setItems] = useState<CardGame[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [comingUp, setComingUp] = useState<CardGame[] | null>(null);
  const [now] = useState(() => new Date());

  useEffect(() => {
    const t = setTimeout(() => setQuery(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (query.trim()) qs.set('q', query.trim());
    if (when !== 'today') qs.set('when', when);
    if (sport) qs.set('sport', sport);
    if (stateCode) qs.set('state', stateCode);
    if (win !== 'all') qs.set('window', win);
    if (scope === 'foxx') qs.set('scope', 'sharpfoxx');
    const s = qs.toString();
    router.replace(s ? `${basePath}?${s}` : basePath, { scroll: false });
  }, [router, basePath, query, when, sport, stateCode, win, scope]);

  const filterCount = [when !== 'today', !!sport, !!stateCode, win !== 'all' && when !== 'today', scope === 'foxx'].filter(Boolean).length;
  const reqSeq = useRef(0);

  const load = useCallback(async (offset: number) => {
    const seq = ++reqSeq.current;
    const current = () => seq === reqSeq.current;
    if (offset === 0) setLoading(true); else setLoadingMore(true);
    setError(null);
    try {
      const r = range(when, win, query);
      const page = await getGames(token, {
        ...r,
        q: query.trim() || undefined,
        sport: sport || undefined,
        state: stateCode || undefined,
        coverage: scope === 'foxx' ? 'covered' : undefined,
        include: 'chips',
        limit: PAGE_SIZE,
        offset,
      });
      if (!current()) return;
      setItems((prev) => (offset === 0 ? page.items : [...prev, ...page.items]));
      setTotal(page.total);
      // Nothing today and nothing narrowed: show what is coming up instead of a blank.
      if (offset === 0 && when === 'today' && !query.trim() && filterCount === 0 && page.total === 0) {
        const up = await getGames(token, { status: 'scheduled,live', upcomingOnly: true, include: 'chips', limit: 6 });
        if (current()) setComingUp(up.items);
      } else if (offset === 0) {
        setComingUp(null);
      }
    } catch (err) {
      if (current()) setError(err instanceof Error ? err.message : 'Failed to load games');
    } finally {
      if (current()) { setLoading(false); setLoadingMore(false); }
    }
  }, [token, when, win, query, sport, stateCode, scope, filterCount]);

  useEffect(() => {
    if (allowed) load(0);
  }, [allowed, load]);

  function clearFilters() {
    setWhen('today'); setSport(''); setStateCode(''); setWin('all'); setScope('all');
  }

  if (!allowed) return <AccessDenied />;
  const searching = !!query.trim();
  const heading = searching ? `Games for “${query.trim()}”`
    : when === 'today' ? 'Today' : when === 'upcoming' ? 'Upcoming' : 'Results';

  return (
    <div className="pubhome play">
      <main className="pubhome-main">
        <header className="play-head">
          <h1 className="play-title">Scores</h1>
        </header>

        <div className="scores-bar">
          <label className="glist-search scores-search">
            <span className="glist-search-label">Search by school</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Keiser, Duke, Gonzaga…"
              autoComplete="off" enterKeyHint="search" />
          </label>
          <button type="button" className="pubhome-btn-ghost scores-filters-btn" aria-expanded={open} aria-controls="scores-filters"
            onClick={() => setOpen((o) => !o)}>
            Filters{filterCount > 0 ? ` (${filterCount})` : ''}
          </button>
        </div>

        {open && (
          <div id="scores-filters" className="scores-filters">
            <div className="scores-filter-row" role="group" aria-label="Which games">
              {WHENS.map((w) => (
                <button key={w.value} type="button" className={`chip${when === w.value ? ' chip--on' : ''}`}
                  aria-pressed={when === w.value} onClick={() => setWhen(w.value)}>{w.label}</button>
              ))}
            </div>
            {when !== 'today' && (
              <div className="scores-filter-row" role="group" aria-label="Dates">
                {WINDOWS.map((w) => (
                  <button key={w.value} type="button" className={`chip${win === w.value ? ' chip--on' : ''}`}
                    aria-pressed={win === w.value} onClick={() => setWin(w.value)}>{w.label}</button>
                ))}
              </div>
            )}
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

        <section className="pubhome-section scores-results" aria-label={heading}>
          <div className="pubhome-section-head">
            <h2 className="pubhome-section-title">{heading}</h2>
            {!loading && !error && <span className="pubhome-muted">{total.toLocaleString()} {total === 1 ? 'game' : 'games'}</span>}
          </div>
          {error && <p className="error" role="alert">{fanError(error)}</p>}
          {loading && items.length === 0 && !error && <p className="pubhome-muted" aria-live="polite">Loading games…</p>}
          {!loading && !error && items.length === 0 && (
            <div className="play-closed">
              <h3 className="play-closed-title">
                {searching ? `No games found for “${query.trim()}”.` : when === 'today' ? 'No games today.' : 'No games match these filters.'}
              </h3>
              {filterCount > 0 && <button type="button" className="link-btn" onClick={clearFilters}>Clear filters</button>}
            </div>
          )}
          {items.length > 0 && (
            <div className={loading ? 'gamesdir-results--busy' : undefined}>
              <GameCardGrid games={items} now={now} />
            </div>
          )}
          {items.length < total && (
            <div className="queue-more">
              <button type="button" className="pubhome-btn-ghost" disabled={loadingMore} onClick={() => load(items.length)}>
                {loadingMore ? 'Loading…' : 'Show more'}
              </button>
              <span className="pubhome-muted">{`Showing ${items.length} of ${total.toLocaleString()}`}</span>
            </div>
          )}
        </section>

        {comingUp && comingUp.length > 0 && (
          <section className="pubhome-section" aria-labelledby="scores-coming">
            <div className="pubhome-section-head">
              <h2 id="scores-coming" className="pubhome-section-title">Coming up</h2>
              <button type="button" className="pubhome-section-link link-btn" onClick={() => setWhen('upcoming')}>All upcoming <span aria-hidden="true">→</span></button>
            </div>
            <GameCardGrid games={comingUp} now={now} />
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
