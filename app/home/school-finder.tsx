'use client';

// FIND YOUR SCHOOL -- the home page's school search, for logged-out visitors.
//
// READS ONE PUBLIC ROUTE, GET /school-lookup (lookupSchools in api.ts, through
// home-data.ts so ?mock= on localhost can stand in), which is NOT
// DEPLOYED YET (spec with the API owner, 2026-12-27). On load the box asks the route
// with an empty query, which costs no database read: a 404 means "not deployed", and
// the box renders NOTHING, not a heading and not a gap. A failed probe also renders
// nothing, because a box that can never answer is worse than no box.
//
// WHAT IT SHOWS, ALL FROM THE API:
//   - matching schools, one per school, with city and state so the St. Thomases
//     can be told apart (the API never returns a team row with no school);
//   - for the picked school, each basketball team, labelled Men's or Women's, its
//     next game (or "No upcoming games"; for a women's team, "Women's games aren't on
//     SharpFoxx yet", because no women's feed is on, so "no upcoming games" would be a
//     wrong fact about the team), a "Get my card" button only when the API
//     says that game offers a Square Bingo card now, and a link to the team page.
//
// KEYBOARD: the ARIA 1.2 combobox pattern. Down/Up move through the list, Enter
// picks, Escape closes it (or clears the text if it is already closed). The active
// option is announced through aria-activedescendant; result counts go to a polite
// live region. Tap targets are 44px at phone width (globals.css).

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { etDateTime, SchoolLookupItem, SchoolLookupTeam } from '../api';
import { useAuth } from '../auth-context';
import { bingoCardHref } from '../play/play-links';
import { homeSource } from './home-data';

const MIN_QUERY = 2;
// Searches only once the fan has paused typing for this long; a newer keystroke
// cancels both the timer and any request still in flight.
const DEBOUNCE_MS = 400;

type Search =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'ok'; items: SchoolLookupItem[] }
  | { state: 'limited' }
  | { state: 'error' };

function place(s: SchoolLookupItem): string {
  return [s.city, s.stateCode].filter(Boolean).join(', ');
}

function gameWhen(g: NonNullable<SchoolLookupTeam['nextGame']>): string {
  if (g.status === 'live') return 'Live now';
  if (g.startTimeTba) return `${etDateTime(g.scheduledAt, { weekday: 'short', month: 'short', day: 'numeric' })}, time TBA`;
  return etDateTime(g.scheduledAt, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true });
}

function TeamRow({ t }: { t: SchoolLookupTeam }) {
  const label = t.gender === 'womens' ? 'Women’s basketball' : 'Men’s basketball';
  const g = t.nextGame;
  const { token } = useAuth();
  return (
    <li className="pubhome-finder-team">
      <h4 className="pubhome-finder-team-name">{label}</h4>
      {g ? (
        <p className="pubhome-finder-game">
          <span className="pubhome-finder-matchup">{g.away} {g.neutralSite ? 'vs' : 'at'} {g.home}</span>
          <span className="pubhome-finder-when">{gameWhen(g)}</span>
        </p>
      ) : (
        <p className="pubhome-muted">{t.gender === 'womens' && !t.listed ? 'Women’s games aren’t on SharpFoxx yet.' : 'No upcoming games.'}</p>
      )}
      <div className="pubhome-finder-actions">
        {g && g.bingo && (
          <Link href={bingoCardHref(g.eventId, !!token)} className="pubhome-btn-primary">Get my card</Link>
        )}
        {/* Not for a women's team with no game: its page is empty ("Nothing here yet"), a dead
            end right after "Women's games aren't on SharpFoxx yet." (2026-12-28 walkthrough). */}
        {(g || t.listed || t.gender !== 'womens') && (
          <Link href={`/teams/${t.teamId}`} className="pubhome-inline-link">{label} team page</Link>
        )}
      </div>
    </li>
  );
}

export function SchoolFinder() {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState<Search>({ state: 'idle' });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [picked, setPicked] = useState<SchoolLookupItem | null>(null);
  const uid = useId();
  const listId = `${uid}-list`;
  const inputRef = useRef<HTMLInputElement>(null);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Is the route deployed? An empty query is free on the API side.
  useEffect(() => {
    let live = true;
    homeSource()
      .then((src) => src.schools(''))
      .then((r) => { if (live) setAvailable(r.kind !== 'missing'); })
      .catch((err) => {
        if (process.env.NODE_ENV !== 'production') console.error('home: school lookup probe failed', err);
        if (live) setAvailable(false);
      });
    return () => { live = false; };
  }, []);

  // Debounced search; a newer keystroke aborts the older request.
  const term = query.trim();
  useEffect(() => {
    if (!available || term.length < MIN_QUERY) { setSearch({ state: 'idle' }); return; }
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      setSearch({ state: 'loading' });
      homeSource()
        .then((src) => src.schools(term, ctl.signal))
        .then((r) => {
          if (ctl.signal.aborted) return;
          if (r.kind === 'items') { setSearch({ state: 'ok', items: r.items }); setActive(-1); }
          else if (r.kind === 'limited') setSearch({ state: 'limited' });
          else setSearch({ state: 'error' });
        })
        .catch((err) => {
          if (ctl.signal.aborted) return;
          if (process.env.NODE_ENV !== 'production') console.error('home: school lookup failed', err);
          setSearch({ state: 'error' });
        });
    }, DEBOUNCE_MS);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [term, available]);

  useEffect(() => () => { if (blurTimer.current) clearTimeout(blurTimer.current); }, []);

  if (!available) return null;

  const items = search.state === 'ok' ? search.items : [];
  const showList = open && term.length >= MIN_QUERY && search.state !== 'idle';

  function choose(s: SchoolLookupItem) {
    setPicked(s);
    setQuery(s.name);
    setOpen(false);
    setActive(-1);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      if (open) setOpen(false); else { setQuery(''); setPicked(null); }
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (items.length === 0) return;
      e.preventDefault();
      setOpen(true);
      const d = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + d + items.length) % items.length);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (open && active >= 0 && items[active]) choose(items[active]);
      else if (open && items.length === 1) choose(items[0]);
    }
  }

  const status =
    search.state === 'loading' ? 'Searching…'
    : search.state === 'ok' ? (items.length === 0 ? 'No schools match.' : `${items.length} school${items.length === 1 ? '' : 's'} found.`)
    : search.state === 'limited' ? 'Too many searches. Try again in a minute.'
    : search.state === 'error' ? 'Schools couldn’t be loaded. Try again.'
    : '';

  return (
    <section className="pubhome-section pubhome-finder" aria-labelledby="home-finder">
      <h2 id="home-finder" className="pubhome-section-title">Find your school</h2>
      <div className="pubhome-finder-box">
        <label htmlFor={`${uid}-input`} className="pubhome-finder-label">School name</label>
        <input
          ref={inputRef}
          id={`${uid}-input`}
          className="pubhome-finder-input"
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          placeholder="Start typing a school"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setPicked(null); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 150); }}
          onKeyDown={onKeyDown}
        />
        <p className="sr-only" aria-live="polite">{open ? status : ''}</p>
        {showList && (
          <div className="pubhome-finder-menu">
            {search.state === 'ok' && items.length > 0 ? (
              <ul id={listId} role="listbox" aria-label="Matching schools" className="pubhome-finder-list">
                {items.map((s, i) => (
                  <li
                    key={s.id}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    className={i === active ? 'pubhome-finder-option is-active' : 'pubhome-finder-option'}
                    // mousedown, not click: lands before the input's blur closes the list.
                    onMouseDown={(e) => { e.preventDefault(); choose(s); }}
                    onMouseEnter={() => setActive(i)}
                  >
                    <span className="pubhome-finder-option-name">{s.name}</span>
                    {place(s) && <span className="pubhome-finder-option-place">{place(s)}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p id={listId} className={search.state === 'error' || search.state === 'limited' ? 'pubhome-finder-hint is-error' : 'pubhome-finder-hint'}>
                {status}
              </p>
            )}
          </div>
        )}
      </div>

      {picked && (
        <div className="pubhome-finder-result" aria-live="polite">
          <h3 className="pubhome-finder-school">
            {picked.name}
            {place(picked) && <span className="pubhome-finder-school-place"> · {place(picked)}</span>}
          </h3>
          {picked.teams.length === 0 ? (
            <p className="pubhome-muted">No basketball teams listed for this school.</p>
          ) : (
            <ul className="pubhome-finder-teams">
              {picked.teams.map((t) => <TeamRow key={t.teamId} t={t} />)}
            </ul>
          )}
          <Link href={`/schools/${picked.id}`} className="pubhome-inline-link">School page</Link>
        </div>
      )}
    </section>
  );
}
