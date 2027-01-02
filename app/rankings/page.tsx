'use client';

// /rankings — Massey's men's college basketball ratings, one association at a
// time. Open to every authenticated role (see roles.ts); nav-reached, so like
// /discover and /games it has no back control.
//
// TWO RANKS, AND THEY ARE NOT INTERCHANGEABLE. That distinction is the whole
// reason both numbers exist:
//   * The ROW LEADS with the association rank ("12th in NAIA"), computed by the
//     API over every rated team in that association.
//   * "Massey #" is Massey's global rank, out of EVERY team in Massey's file —
//     two-year and Canadian schools included — and is labelled as such. Its
//     denominator is generation.fileRowCount from the API, never a literal.
//
// ONE GENERATION ON SCREEN. Show more passes the loaded season and checks the
// generation it gets back; if Massey reran between pages, the table reloads
// from the top rather than appending rows from a different generation.
//
// ROWS THAT DO NOT LINK. ~224 of 1520 teams have no team page of ours (collision,
// unlinked, no team, ambiguous). They render the same name, same weight, same
// colour as linked rows, just not as a link; linked names are styled quietly so
// the difference reads as a choice, not a gap. No tooltip: our data problems are
// not the fan's business.
//
// NO GAMES YET (record.raw '-'): wins, losses and pct are null and the ratings
// rest on Massey's preseason estimate. The record cell says exactly that.
//
// Numerics (ratings, pct) arrive as strings and are rendered as given.

import { Suspense, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../auth-context';
import { AccessDenied } from '../nav';
import { canAccess } from '../roles';
import { etDateTime, getMasseyRankings, MasseyRanking, MasseyRankingsView } from '../api';
import { fanError } from '../fan-error';

const DEFAULT_ASSOCIATION = 'NAIA';
// One call fetches all of NAIA (224); larger associations page with Show more.
const PAGE_SIZE = 500;
// Canadian associations sort last. This is a US small-college product and none
// of these teams link to anything of ours — but they are Massey's data, so they
// stay, just not third. Names as Massey spells them; a name not present in the
// data simply matches nothing.
const CANADIAN = new Set(['CCAA', 'U-Sports']);

function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

function TeamName({ row }: { row: MasseyRanking }) {
  if (row.team.status === 'resolved') {
    return (
      <Link href={`/teams/${row.team.id}`} className="rankings__team-link">
        {row.name}
      </Link>
    );
  }
  return <span className="rankings__team-plain">{row.name}</span>;
}

function Row({ row, fileRowCount }: { row: MasseyRanking; fileRowCount: number }) {
  const noGames = row.record.wins === null;
  const where = [row.conference, row.state].filter(Boolean).join(' · ');
  return (
    <tr>
      <td className="rankings__rank">
        <span className="rankings__rank-num">{ordinal(row.power.associationRank)}</span>
        <span className="rankings__sub">in {row.association}</span>
      </td>
      <th scope="row" className="rankings__team">
        <TeamName row={row} />
        {where && <span className="rankings__sub">{where}</span>}
      </th>
      <td className="rankings__record">
        {noGames ? (
          <>
            <span className="rankings__nogames">No games yet</span>
            <span className="rankings__sub">preseason rating</span>
          </>
        ) : (
          <>
            {row.record.raw}
            <span className="rankings__sub">{row.pct ?? '—'}</span>
          </>
        )}
      </td>
      <td className="num rankings__power">{row.power.rating}</td>
      <td className="num">
        {row.offense.rating}
        <span className="rankings__sub">#{row.offense.rank}</span>
      </td>
      <td className="num">
        {row.defense.rating}
        <span className="rankings__sub">#{row.defense.rank}</span>
      </td>
      <td className="num rankings__global" title={`Out of all ${fileRowCount.toLocaleString('en-US')} teams in Massey's file`}>
        #{row.power.rank}
      </td>
    </tr>
  );
}

function Rankings() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { token, user } = useAuth();
  // PUBLIC (2026-12-15; public-paths.ts): GET /rankings/massey/cb is a public read.
  const allowed = !token || canAccess(user?.roles ?? [], pathname);

  const association = params.get('association') || DEFAULT_ASSOCIATION;

  const womens = params.get('team') === 'womens';

  const [view, setView] = useState<MasseyRankingsView | null>(null);
  const [rows, setRows] = useState<MasseyRanking[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  // Bumped to reload page one, e.g. when Show more finds a newer generation.
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setNotFound(false);
    (async () => {
      try {
        const first = await getMasseyRankings(token, { womens, association, limit: PAGE_SIZE, offset: 0 });
        if (cancelled) return;
        setView(first);
        setRows(first.rankings);
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Failed to load rankings';
        if (msg.startsWith('404')) setNotFound(true);
        else setError(msg);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, allowed, association, womens, reload]);

  async function showMore() {
    if (!view) return;
    setLoadingMore(true);
    setError(null);
    try {
      const next = await getMasseyRankings(token, { womens,
        season: view.season,
        association,
        limit: PAGE_SIZE,
        offset: rows.length,
      });
      if (next.generation.fetchedAt !== view.generation.fetchedAt) {
        // Massey reran between pages: never mix generations — start over.
        setReload((n) => n + 1);
        return;
      }
      setRows((prev) => [...prev, ...next.rankings]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load more');
    } finally {
      setLoadingMore(false);
    }
  }

  // Largest first (the API's order), Canadian associations after the rest.
  const tabs = useMemo(() => {
    const all = view?.associations ?? [];
    return [...all.filter((a) => !CANADIAN.has(a.name)), ...all.filter((a) => CANADIAN.has(a.name))];
  }, [view]);

  function go(name: string, w: boolean) {
    const qs = new URLSearchParams();
    if (w) qs.set('team', 'womens');
    if (name !== DEFAULT_ASSOCIATION) qs.set('association', name);
    router.replace(`/rankings${qs.size ? `?${qs}` : ''}`);
  }
  function pick(name: string) {
    if (name !== association) go(name, womens);
  }

  if (!allowed) return <AccessDenied />;

  const fileRowCount = view?.generation.fileRowCount ?? 0;
  // WHEN WE IMPORTED THE FILE, NOT HOW CURRENT IT IS. fetchedAt is our import
  // time; the Massey file itself can be weeks older (on 2026-11-30 it showed
  // Houston 3-0 when they were 8-0). The file carries no games-through date, so
  // none is invented here. The label must not read as "these are current".
  const imported = view
    ? etDateTime(view.generation.fetchedAt, { month: 'short', day: 'numeric', year: 'numeric' }) || view.generation.fetchedAt
    : '';

  return (
    <main className="feed-home rankings-page">
      <div className="masthead masthead--compact masthead-head">
        <div>
          <span className="masthead-kicker">{womens ? 'Women' : 'Men'}&apos;s college basketball</span>
          <h1 className="masthead-title">Rankings</h1>
          {/* Attribution is required by Massey's permission to display, so it
              lives here, at the top, not in a footer. */}
          {view && (
            <p className="masthead-standfirst">
              <a href={view.attribution.url} target="_blank" rel="noopener noreferrer">
                {view.attribution.text}
              </a>
              {imported && <span className="rankings__updated"> · Massey file imported {imported}</span>}
            </p>
          )}
        </div>
      </div>

      {view?.womens && (
        <div className="points-tabs rankings-tabs" role="tablist" aria-label="Women’s or men’s">
          {[false, true].map((w) => (
            <button key={String(w)} type="button" role="tab" aria-selected={w === womens}
              className={`points-tab${w === womens ? ' points-tab--on' : ''}`} onClick={() => { if (w !== womens) go(association, w); }}>
              {w ? 'Women’s' : 'Men’s'}
            </button>
          ))}
        </div>
      )}

      {tabs.length > 0 && (
        <div className="points-tabs rankings-tabs" role="tablist" aria-label="Association">
          {tabs.map((a) => (
            <button
              key={a.name}
              type="button"
              role="tab"
              aria-selected={a.name === association}
              className={`points-tab${a.name === association ? ' points-tab--on' : ''}`}
              onClick={() => pick(a.name)}
            >
              {a.name} · {a.teamCount}
            </button>
          ))}
        </div>
      )}

      {loading && <div className="card muted">Loading rankings…</div>}
      {error && <div className="error">{fanError(error)}</div>}

      {!loading && notFound && (
        <div className="results-empty">
          <p className="results-empty__title">Rankings aren&apos;t available yet</p>
          <p className="results-empty__hint">Check back once this season&apos;s ratings are in.</p>
        </div>
      )}

      {!loading && !error && view && rows.length === 0 && (
        <div className="results-empty">
          <p className="results-empty__title">No ranked teams in {association}</p>
          <p className="results-empty__hint">Pick another association above.</p>
        </div>
      )}

      {!loading && view && rows.length > 0 && (
        <section className="rankings">
          <p className="rankings__explain">
            &ldquo;Rank&rdquo; is the team&apos;s place in {association}. &ldquo;Massey #&rdquo; is its
            place among all {fileRowCount.toLocaleString('en-US')} teams Massey rates, two-year and
            Canadian schools included.
          </p>
          <div className="rankings__scroll">
            <table className="rankings__table">
              <thead>
                <tr>
                  <th scope="col">Rank</th>
                  <th scope="col" className="rankings__team">Team</th>
                  <th scope="col">Record</th>
                  <th scope="col" className="num">Power</th>
                  <th scope="col" className="num">Offense</th>
                  <th scope="col" className="num">Defense</th>
                  <th scope="col" className="num">
                    <abbr title={`Out of all ${fileRowCount.toLocaleString('en-US')} teams in Massey's file, two-year and Canadian schools included`}>
                      Massey #
                    </abbr>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Row key={r.providerId} row={r} fileRowCount={fileRowCount} />
                ))}
              </tbody>
            </table>
          </div>
          <p className="rankings__count">
            {rows.length < view.total
              ? `Showing ${rows.length} of ${view.total} teams in ${association}.`
              : `All ${view.total} teams in ${association}.`}
          </p>
          {rows.length < view.total && (
            <button type="button" className="link-btn rankings__more" onClick={showMore} disabled={loadingMore}>
              {loadingMore ? 'Loading…' : 'Show more'}
            </button>
          )}
        </section>
      )}
    </main>
  );
}

// useSearchParams must render inside a Suspense boundary (Next.js App Router).
export default function RankingsPage() {
  return (
    <Suspense
      fallback={
        <main className="feed-home">
          <div className="card muted">Loading rankings…</div>
        </main>
      }
    >
      <Rankings />
    </Suspense>
  );
}
