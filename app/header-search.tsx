'use client';

// ============================================================================
// THE SEARCH BOX IN THE HEADER, ON EVERY PAGE (2026-12-30). One read, GET /search
// (api.ts siteSearch), a fifth of a second after typing stops. Matches come grouped:
// schools, teams, players, games. Every player shows its team and league beside it, so two
// players with one name are clear. Players appear only while Nightly Leaders' switch is on
// (the API decides: players.enabled), for everyone, signed in or not.
//
// DESKTOP (768px and up): a field in the bar; the matches drop down under it.
// PHONE: a search button in the bar; it opens a panel across the top with the field and the
// matches, which closes on Escape, on the close button, or on following a match.
// Enter, or "See all results", opens /search?q= with longer lists.
//
// Arrow keys move through the matches; Enter on one opens it.
// ============================================================================

import { FormEvent, KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { siteSearch, SiteSearchResult } from './api';
import { searchHits, SearchHit } from './search-hits';

const DEBOUNCE_MS = 200;

export function HeaderSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const listId = useId();
  const [q, setQ] = useState('');
  const [result, setResult] = useState<SiteSearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [focused, setFocused] = useState(false);
  const [panel, setPanel] = useState(false);     // phone: the panel is open
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const seq = useRef(0);

  // A new page closes everything and clears the field.
  useEffect(() => { setPanel(false); setFocused(false); setQ(''); setResult(null); }, [pathname]);

  useEffect(() => {
    const term = q.trim();
    if (term.replace(/\s/g, '').length < 2) { setResult(null); setLoading(false); setFailed(false); return; }
    const mine = ++seq.current;
    setLoading(true);
    const t = setTimeout(() => {
      siteSearch(term, 5)
        .then((r) => { if (mine === seq.current) { setResult(r); setFailed(false); setActive(-1); } })
        .catch(() => { if (mine === seq.current) { setResult(null); setFailed(true); } })
        .finally(() => { if (mine === seq.current) setLoading(false); });
    }, DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [q]);

  // Click outside closes the desktop dropdown.
  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (box.current && !box.current.contains(e.target as Node)) setFocused(false);
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  useEffect(() => {
    if (!panel) return;
    input.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [panel]);

  const hits = useMemo(() => (result ? searchHits(result) : []), [result]);
  const flat = hits.flatMap((g) => g.items);
  const showList = (focused || panel) && q.trim().replace(/\s/g, '').length >= 2;

  function close() { setPanel(false); setFocused(false); input.current?.blur(); }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const term = q.trim();
    if (active >= 0 && flat[active]) { router.push(flat[active].href); close(); return; }
    if (!term) return;
    router.push(`/search?q=${encodeURIComponent(term)}`);
    close();
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') { close(); return; }
    if (!flat.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % flat.length); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a <= 0 ? flat.length - 1 : a - 1)); }
  }

  // /stats has its own big search box: one search on the page, not two (2026-12-30).
  if (pathname === '/stats') return null;
  let n = -1;
  return (
    <div ref={box} className={`hsearch${panel ? ' hsearch--open' : ''}`}>
      <button type="button" className="hsearch__toggle" aria-label="Search schools, teams, players and games"
        aria-expanded={panel} onClick={() => setPanel(true)}>
        <SearchIcon />
      </button>
      <div className="hsearch__panel">
        <form className="hsearch__form" role="search" onSubmit={onSubmit}>
          <SearchIcon className="hsearch__icon" />
          <input
            ref={input}
            className="hsearch__input"
            type="search"
            value={q}
            onChange={(e) => { setQ(e.target.value); setFocused(true); }}
            onFocus={() => setFocused(true)}
            onKeyDown={onKey}
            placeholder="Search teams, players, games"
            aria-label="Search schools, teams, players and games"
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            autoComplete="off"
            enterKeyHint="search"
          />
          <button type="button" className="hsearch__close" aria-label="Close search" onClick={close}>✕</button>
        </form>
        {showList && (
          <div className="hsearch__list" id={listId} role="listbox" aria-label="Matches">
            {loading && !result && <p className="hsearch__note">Searching…</p>}
            {failed && <p className="hsearch__note">Search isn&apos;t answering. Try again in a moment.</p>}
            {result && !loading && flat.length === 0 && <p className="hsearch__note">No matches for “{q.trim()}”.</p>}
            {hits.map((g) => (
              <div key={g.kind} className="hsearch__group" role="group" aria-label={g.title}>
                <p className="hsearch__group-title">{g.title}</p>
                {g.items.map((h) => {
                  n++;
                  const i = n;
                  return <HitRow key={h.key} hit={h} id={`${listId}-${i}`} active={i === active} onPick={close} />;
                })}
              </div>
            ))}
            {result && flat.length > 0 && (
              <Link className="hsearch__all" href={`/search?q=${encodeURIComponent(q.trim())}`} onClick={close}>
                See all results for “{q.trim()}”
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function HitRow({ hit, id, active, onPick }: { hit: SearchHit; id: string; active: boolean; onPick: () => void }) {
  return (
    <Link id={id} role="option" aria-selected={active} href={hit.href} onClick={onPick}
      className={`hsearch__hit${active ? ' hsearch__hit--active' : ''}`}>
      <span className="hsearch__hit-title">{hit.title}</span>
      {hit.sub && <span className="hsearch__hit-sub">{hit.sub}</span>}
    </Link>
  );
}

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}
