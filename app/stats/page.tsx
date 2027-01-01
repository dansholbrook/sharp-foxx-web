'use client';
import { CallShotBanner } from '../shot/shots-on';
import { useShareStudioOn } from '../s/share-studio-on';
import { deleteShare, getMyShares, ShareMineItem } from '../api';

// ============================================================================
// STATS (/stats, 2026-12-30) -- the Stats section's home, behind STATS_HUB_ENABLED. Open to
// logged-out visitors (public-paths.ts BROWSE), on the new look.
//
//   1. A sport picker (only sports with real stats: GET /stats/hub) and a search box.
//   2. Signed in: Your Stats -- the players and teams the fan follows (last game, whether
//      they play today, hot or cold) and their saved comparisons. Signed out: last night's
//      best games instead.
//   3. For the sport chosen below the picker: tonight's best matchups, stat leaders, and
//      who's hot and cold, each with the rule it uses.
// Off, or no sport with stats: the not-found page. Facts only: never who to pick.
// ============================================================================

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { notFound, useRouter } from 'next/navigation';
import { useAuth } from '../auth-context';
import { deleteComparison, etDateTime, getNflOverview, getNhlOverview, getStatsMine, getStatsOverview, NflOverview, NhlOverview, StatsMine, StatsOverview } from '../api';
import { NflLeaderCards } from './football';
import { KeptNote } from './stats-ui';
import { fmtHockey, NhlLeaderCards } from './hockey';
import { clearKept, gamesWord, markKept, one, readKept, shortDate, siteWord, useStatsHub, writeKept } from './stats-data';
import { HotColdList, LastNightList, LeaderCards, MatchupList, Spotlight } from './stats-lists';

function SearchBox() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const go = (e: FormEvent) => { e.preventDefault(); if (q.trim().length >= 2) router.push(`/search?q=${encodeURIComponent(q.trim())}`); };
  return (
    <form className="stats-search" role="search" onSubmit={go}>
      <label className="sr-only" htmlFor="stats-q">Search players, teams and games</label>
      <input id="stats-q" type="search" className="stats-search__input" placeholder="Players, teams, games" value={q} onChange={(e) => setQ(e.target.value)} />
      <button type="submit" className="stats-search__btn">Search</button>
    </form>
  );
}

function YourStats({ token }: { token: string }) {
  const [mine, setMine] = useState<StatsMine | null | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    getStatsMine(token).then((m) => { if (live) setMine(m); }).catch((e) => { if (live) { setMine(null); setErr(String(e?.message ?? e)); } });
    return () => { live = false; };
  }, [token]);
  if (mine === undefined) return <section className="stats-card"><p className="pubhome-muted">Loading your stats…</p></section>;
  if (!mine) return <section className="stats-card"><p className="error">Your stats didn&apos;t load: {err}</p></section>;
  const none = mine.players.length === 0 && mine.teams.length === 0;
  const remove = (id: string) => deleteComparison(token, id).then(() => setMine({ ...mine, comparisons: mine.comparisons.filter((c) => c.id !== id) })).catch((e) => setErr(String(e?.message ?? e)));
  return (
    <section className="stats-card stats-mine" aria-labelledby="stats-mine-h">
      <h2 id="stats-mine-h" className="stats-h2">Your Stats</h2>
      {err && <p className="error">{err}</p>}
      {none && <p className="pubhome-muted">Follow a player from their page, or a team, and their last game and tonight&apos;s game show here.</p>}
      {mine.players.length > 0 && (
        <ul className="stats-mine__list">
          {mine.players.map((p) => (
            <li key={p.id} className="stats-mine__row">
              <div className="stats-mine__who">
                <Link href={p.football || p.sport?.slug === 'nfl' ? `/stats/nfl/players/${p.id}` : p.hockey || p.sport?.slug === 'nhl' ? `/stats/nhl/players/${p.id}` : `/players/${p.id}`} className="stats-strong">{p.name}</Link>
                {p.team && <span className="stats-dim"> · {p.team.name}</span>}
                {p.form === 'hot' && <span className="stats-tag stats-tag--hot">Hot</span>}
                {p.form === 'cold' && <span className="stats-tag stats-tag--cold">Cold</span>}
                {p.football?.injury && <span className={`nfl-status nfl-status--${p.football.injury.toLowerCase()}`}>{p.football.injury}</span>}
                {p.hockey?.injury && <span className={`nfl-status nfl-status--${p.hockey.injury.toLowerCase()}`}>{p.hockey.injury}</span>}
              </div>
              {/* An NFL player (2026-12-30): the last game's line and the season's main numbers. */}
              {p.football?.lastGame && (
                <div className="stats-mine__last">
                  Last game: {p.football.lastGame.eventId ? <Link href={`/games/${p.football.lastGame.eventId}`}>{p.football.lastGame.line} {p.football.lastGame.home ? 'vs' : 'at'} {p.football.lastGame.opponent}</Link> : <>{p.football.lastGame.line} {p.football.lastGame.home ? 'vs' : 'at'} {p.football.lastGame.opponent}</>}
                  <span className="stats-dim"> · {p.football.lastGame.result} · {p.football.lastGame.weekLabel}</span>
                </div>
              )}
              {/* An NHL player (2026-12-30): the same, from the hockey box scores. */}
              {p.hockey?.lastGame && (
                <div className="stats-mine__last">
                  Last game: {p.hockey.lastGame.eventId ? <Link href={`/games/${p.hockey.lastGame.eventId}`}>{p.hockey.lastGame.line} {p.hockey.lastGame.home ? 'vs' : 'at'} {p.hockey.lastGame.opponent}</Link> : <>{p.hockey.lastGame.line} {p.hockey.lastGame.home ? 'vs' : 'at'} {p.hockey.lastGame.opponent}</>}
                  <span className="stats-dim"> · {p.hockey.lastGame.result} · {p.hockey.lastGame.dateLabel}</span>
                </div>
              )}
              {p.hockey?.main && <div className="stats-dim">Season: {p.hockey.main.numbers.slice(0, 3).map((x) => `${fmtHockey(x.value, x)} ${x.short}`).join(', ')} ({p.hockey.main.label.toLowerCase()}) over {gamesWord(p.hockey.games)}</div>}
              {p.football?.main && <div className="stats-dim">Season: {p.football.main.numbers.slice(0, 3).map((x) => `${x.value === null ? '–' : x.digits ? x.value.toFixed(x.digits) : x.value.toLocaleString('en-US')} ${x.short}`).join(', ')} ({p.football.main.label.toLowerCase()}) over {gamesWord(p.football.games)}</div>}
              {p.lastGame && (
                <div className="stats-mine__last">
                  Last game: <Link href={`/games/${p.lastGame.eventId}#box-score`}>{p.lastGame.points} pts, {p.lastGame.rebounds} reb, {p.lastGame.assists} ast {siteWord(p.lastGame.site)} {p.lastGame.opponent}</Link>
                  <span className="stats-dim"> · {shortDate(p.lastGame.date)}</span>
                </div>
              )}
              {p.season && <div className="stats-dim">Season: {one(p.season.points)} pts over {gamesWord(p.season.games)}</div>}
              {p.tonight && <div className="stats-mine__tonight">Plays today: <Link href={`/games/${p.tonight.eventId}`}>{p.tonight.site ? siteWord(p.tonight.site) : p.tonight.home ? 'vs' : 'at'} {p.tonight.opponent}</Link>{!p.tonight.startTimeTba && <> · {etDateTime(p.tonight.scheduledAt, { hour: 'numeric', minute: '2-digit', zone: true })}</>}</div>}
            </li>
          ))}
        </ul>
      )}
      {mine.teams.length > 0 && (
        <ul className="stats-mine__list">
          {mine.teams.map((t) => (
            <li key={t.id} className="stats-mine__row">
              <div className="stats-mine__who"><Link href={`/teams/${t.id}`} className="stats-strong">{t.name}</Link></div>
              {t.lastGame && <div className="stats-mine__last">Last game: <Link href={`/games/${t.lastGame.eventId}`}>{t.lastGame.result} {siteWord(t.lastGame.site)} {t.lastGame.opponent}</Link><span className="stats-dim"> · {shortDate(t.lastGame.date)}</span></div>}
              {t.tonight && <div className="stats-mine__tonight">Plays today: <Link href={`/games/${t.tonight.eventId}`}>{t.tonight.site ? siteWord(t.tonight.site) : t.tonight.home ? 'vs' : 'at'} {t.tonight.opponent}</Link></div>}
            </li>
          ))}
        </ul>
      )}
      {mine.players.some((p) => p.form) && <p className="stats-rule">{mine.formRule}</p>}
      {mine.comparisons.length > 0 && (
        <>
          <h3 className="stats-h3">Saved comparisons</h3>
          <ul className="stats-saved">
            {mine.comparisons.map((c) => (
              <li key={c.id}>
                <Link href={`/stats/compare/${c.kind}?${c.sport === 'nfl' || c.sport === 'nhl' ? `sport=${c.sport}&` : ''}a=${c.a.id}&b=${c.b.id}`}>{c.a.name} vs {c.b.name}</Link>
                <button type="button" className="stats-linkbtn" onClick={() => remove(c.id)} aria-label={`Remove ${c.a.name} vs ${c.b.name}`}>Remove</button>
              </li>
            ))}
          </ul>
        </>
      )}
      <MyCreations token={token} />
    </section>
  );
}

// MY CREATIONS (Share Studio, SHARE_STUDIO_ENABLED): what this fan made, with how it is
// doing, and Delete. Hidden while Share Studio is off.
function MyCreations({ token }: { token: string }) {
  const on = useShareStudioOn();
  const [items, setItems] = useState<ShareMineItem[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    getMyShares(token).then((r) => { if (live) setItems(r.creations); }).catch((e) => { if (live) setErr(String(e?.message ?? e)); });
    return () => { live = false; };
  }, [on, token]);
  if (!on) return null;
  const remove = (id: string) => {
    if (!window.confirm('Delete this for good? Its link will stop working.')) return;
    deleteShare(token, id).then(() => setItems((l) => (l ?? []).filter((x) => x.id !== id))).catch((e) => setErr(String(e?.message ?? e)));
  };
  return (
    <div id="my-creations" className="stats-creations">
      <h3 className="stats-h3">My creations</h3>
      {err && <p className="error">{err}</p>}
      {items && items.length === 0 && <p className="pubhome-muted">Nothing yet. Make a player card, a head to head or a top 5 to share.</p>}
      {items && items.length > 0 && (
        <ul className="stats-saved">
          {items.map((c) => (
            <li key={c.id}>
              <Link href={`/s/${c.code}`}>{c.title}</Link>
              <span className="stats-dim">
                {c.takenDown ? ' · taken down' : ` · ${c.counts.opens} open${c.counts.opens === 1 ? '' : 's'} · ${c.counts.shares} share${c.counts.shares === 1 ? '' : 's'}${c.counts.votes ? ` · ${c.counts.votes} vote${c.counts.votes === 1 ? '' : 's'}` : ''}${c.counts.signups ? ` · ${c.counts.signups} joined` : ''}`}
              </span>
              <button type="button" className="stats-linkbtn" onClick={() => remove(c.id)} aria-label={`Delete ${c.title}`}>Delete</button>
            </li>
          ))}
        </ul>
      )}
      <Link href="/share/new" className="pubhome-btn-ghost">Make something to share</Link>
    </div>
  );
}

export default function StatsHome() {
  const hub = useStatsHub();
  const { token } = useAuth();
  const [slug, setSlug] = useState<string | null>(null);
  const [ov, setOv] = useState<StatsOverview | null | undefined>(undefined);
  const [nfl, setNfl] = useState<NflOverview | null>(null);
  const [nhl, setNhl] = useState<NhlOverview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const sport = hub ? hub.sports.find((s) => s.slug === slug) ?? hub.sports[0] : null;
  const football = sport?.family === 'football';
  const hockey = sport?.family === 'hockey';

  useEffect(() => {
    if (!sport) return;
    let live = true;
    setOv(undefined); setNfl(null); setNhl(null);
    // NFL (NFL_STATS_ENABLED): its leaders only -- no hot and cold, matchups or last night yet.
    // Each overview: this browser's last good one at once (stats-data.ts readKept), then the
    // fresh one; a failed read with one kept keeps it.
    if (sport.family === 'football') {
      const kept = readKept<NflOverview>('getNflOverview');
      if (kept) { setNfl(kept.v); setOv(null); markKept('getNflOverview', kept.at); }
      getNflOverview().then((o) => { if (live) { writeKept('getNflOverview', o); clearKept('getNflOverview'); setNfl(o); setOv(null); setErr(null); } }).catch((e) => { if (!live) return; if (kept) markKept('getNflOverview', kept.at, true); else { setOv(null); setErr(String(e?.message ?? e)); } });
      return () => { live = false; clearKept('getNflOverview'); };
    }
    // NHL (NHL_STATS_ENABLED): its leaders only, the same way.
    if (sport.family === 'hockey') {
      const kept = readKept<NhlOverview>('getNhlOverview');
      if (kept) { setNhl(kept.v); setOv(null); markKept('getNhlOverview', kept.at); }
      getNhlOverview().then((o) => { if (live) { writeKept('getNhlOverview', o); clearKept('getNhlOverview'); setNhl(o); setOv(null); setErr(null); } }).catch((e) => { if (!live) return; if (kept) markKept('getNhlOverview', kept.at, true); else { setOv(null); setErr(String(e?.message ?? e)); } });
      return () => { live = false; clearKept('getNhlOverview'); };
    }
    const key = `getStatsOverview["${sport.slug}"]`;
    const kept = readKept<StatsOverview>(key);
    if (kept) { setOv(kept.v); markKept(key, kept.at); }
    getStatsOverview(sport.slug).then((o) => { if (live) { writeKept(key, o); clearKept(key); setOv(o); } }).catch((e) => { if (!live) return; if (kept) markKept(key, kept.at, true); else { setOv(null); setErr(String(e?.message ?? e)); } });
    return () => { live = false; clearKept(key); };
  }, [sport?.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  if (hub === null) notFound();
  if (hub === undefined) return <main className="stats-page"><p className="pubhome-muted">Loading…</p></main>;

  const switcher = hub.sports.length > 1 && (
    <div className="stats-switch" role="tablist" aria-label="Sport shown below">
      {hub.sports.map((s) => (
        <button key={s.slug} type="button" role="tab" aria-selected={s.slug === sport!.slug} className="stats-switch__tab" onClick={() => setSlug(s.slug)}>{s.shortLabel}</button>
      ))}
    </div>
  );
  return (
    <main className="stats-page stats-home">
      <header className="stats-head">
        <h1 className="stats-h1">Stats</h1>
        <SearchBox />
      </header>

      {/* The sport shown below, then its night: the biggest performance up top, big numbers in
          the team's colors, and the leaders as cards (2026-12-30, second pass). */}
      {switcher}
      <KeptNote />
      {ov === undefined && !nfl && !nhl && <p className="pubhome-muted">Loading {sport!.shortLabel}…</p>}
      {ov === null && !football && !hockey && <p className="error">{err}</p>}
      {(football && !nfl || hockey && !nhl) && err && <p className="error">{err}</p>}
      {football && nfl && nfl.leaders.boards.some((b) => b.rows.length > 0) && <NflLeaderCards leaders={nfl.leaders} />}
      {hockey && nhl && nhl.leaders.boards.some((b) => b.rows.length > 0) && <NhlLeaderCards leaders={nhl.leaders} />}
      {ov?.spotlight && <Spotlight s={ov.spotlight} />}
      <CallShotBanner />
      {hub.puzzle && (
        <Link href="/stats/puzzle" className="stats-puzzle-cta">
          <div><b>Guess the Player</b><br /><span>Today&apos;s puzzle, from real season stats. Six guesses.</span></div>
          <em>Play ›</em>
        </Link>
      )}
      {/* Signed in: the fan's own players and teams straight after the night's best. */}
      {token && <YourStats token={token} />}
      {ov && ov.leaders.boards.some((b) => b.rows.length > 0) && <LeaderCards boards={ov.leaders.boards} sport={ov.sport.slug} season={ov.leaders.season} rule={ov.leaders.boards[0]?.rule} />}

      {ov && (
        <div className="stats-grid">
          {!token && ov.lastNight.games.length > 0 && (
            <section className="stats-card" aria-labelledby="ln-h">
              <h2 id="ln-h" className="stats-h2">Last night&apos;s best games</h2>
              <LastNightList data={ov.lastNight} />
            </section>
          )}
          {ov.matchups.games.length > 0 && (
            <section className="stats-card" aria-labelledby="mu-h">
              <h2 id="mu-h" className="stats-h2">Today&apos;s matchups</h2>
              <MatchupList data={ov.matchups} />
            </section>
          )}
          {(ov.hot.length > 0 || ov.cold.length > 0) && (
            <section className="stats-card stats-card--wide" aria-labelledby="hc-h">
              <h2 id="hc-h" className="stats-h2">Who&apos;s hot and cold</h2>
              <HotColdList hot={ov.hot} cold={ov.cold} />
              <p className="stats-rule">{ov.hotColdRule}</p>
            </section>
          )}
        </div>
      )}

      <nav className="stats-sports" aria-label="Every sport with stats">
        {hub.sports.map((s) => (
          <Link key={s.slug} href={`/stats/${s.slug}`} className="stats-sport">
            {/* "(Division I)" stays on one line: at 375px it broke as "(Division" / "I)". */}
            <span className="stats-sport__name">{s.label.replace(/\(([^)]*)\)/, (m) => m.replace(/ /g, '\u00a0'))}</span>
            <span className="stats-sport__meta">{s.season} season · {s.players.toLocaleString('en-US')} players · {s.teams} teams</span>
            <span className="stats-sport__go">{s.family === 'football' || s.family === 'hockey' ? 'Standings, leaders, players, teams, injuries ›' : 'Leaders, teams, players, game finder ›'}</span>
          </Link>
        ))}
      </nav>
      <p className="stats-foot">From the game box scores. <Link href="/stats/compare/players">Compare players</Link> · <Link href="/stats/compare/teams">Compare teams</Link></p>
    </main>
  );
}
