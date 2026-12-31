'use client';

// ============================================================================
// /search?q= -- EVERY MATCH, GROUPED (rebuilt 2026-12-30). Where the header search's Enter
// and "See all results" lead: schools, teams, players and games, up to 25 of each, from
// the same read (GET /search, api.ts siteSearch) with the same words (search-hits.ts).
// Open to logged-out visitors (public-paths.ts BROWSE). Players only while Nightly
// Leaders' switch is on; the page says nothing about players when it is off.
//
// It replaced a games-only search that fetched every event and filtered in the browser.
// A team's full schedule is on Scores (/games?q=) and on the team's page.
// ============================================================================

import { FormEvent, Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { siteSearch, SiteSearchResult } from '../api';
import { fanError } from '../fan-error';
import { searchHits } from '../search-hits';

const LIMIT = 25;

function SearchPage() {
  const router = useRouter();
  const params = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const [draft, setDraft] = useState(q);
  const [result, setResult] = useState<SiteSearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => { setDraft(q); }, [q]);
  useEffect(() => {
    if (q.replace(/\s/g, '').length < 2) { setResult(null); setError(null); return; }
    let live = true;
    setLoading(true); setError(null);
    siteSearch(q, LIMIT)
      .then((r) => { if (live) setResult(r); })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : 'Search failed'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [q]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const t = draft.trim();
    router.replace(t ? `/search?q=${encodeURIComponent(t)}` : '/search');
  }

  const groups = result ? searchHits(result) : [];
  const total = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <div className="pubhome play">
      <main className="pubhome-main">
        <header className="play-head">
          <h1 className="play-title">Search</h1>
        </header>
        <form className="scores-bar" role="search" onSubmit={onSubmit}>
          <label className="glist-search scores-search">
            <span className="glist-search-label">Schools, teams, players and games</span>
            <input type="search" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Duke, Lakers, a player's name…"
              autoComplete="off" enterKeyHint="search" autoFocus={!q} />
          </label>
          <button type="submit" className="pubhome-btn-ghost scores-filters-btn">Search</button>
        </form>

        {!q && <p className="pubhome-muted">Type at least 2 letters.</p>}
        {q && q.replace(/\s/g, '').length < 2 && <p className="pubhome-muted">Type at least 2 letters.</p>}
        {error && <p className="error" role="alert">{fanError(error)}</p>}
        {loading && !result && <p className="pubhome-muted" aria-live="polite">Searching…</p>}
        {result && !loading && total === 0 && (
          <div className="play-closed"><h2 className="play-closed-title">No matches for “{q}”.</h2></div>
        )}

        {groups.map((g) => (
          <section key={g.kind} className="pubhome-section search-group" aria-labelledby={`search-${g.kind}`}>
            <div className="pubhome-section-head">
              <h2 id={`search-${g.kind}`} className="pubhome-section-title">{g.title}</h2>
              <span className="pubhome-muted">{g.items.length === LIMIT ? `First ${LIMIT}` : `${g.items.length}`}</span>
            </div>
            <ul className="search-list">
              {g.items.map((h) => (
                <li key={h.key}>
                  <Link href={h.href} className="search-row">
                    <span className="search-row__title">{h.title}</span>
                    {h.sub && <span className="search-row__sub">{h.sub}</span>}
                  </Link>
                </li>
              ))}
            </ul>
            {g.kind === 'games' && (
              <Link className="pubhome-inline-link" href={`/games?q=${encodeURIComponent(q)}`}>Every game for “{q}” on Scores →</Link>
            )}
          </section>
        ))}
      </main>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="pubhome play"><main className="pubhome-main"><p className="pubhome-muted">Loading…</p></main></div>}>
      <SearchPage />
    </Suspense>
  );
}
