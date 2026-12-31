'use client';

import { MakePictureButton } from '../../s/share-studio-on';
// ============================================================================
// ONE SPORT (/stats/<sport>, 2026-12-30) -- tabs: Leaders, Scores, Teams, Players, Hot and
// cold, Game finder, Compare (and Standings once a later build supplies it). A tab shows
// only when the API says it has real data (GET /stats/hub `tabs`); the tab is ?tab=.
// Every page here is generic over the sport: adding NFL, NHL or MLB is data in the API's
// stats-sports.ts, not a new page.
// ============================================================================

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { notFound, useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  getStatsFinder, getStatsHotCold, getStatsLeaders, getStatsMatchups, getStatsPlayers, getStatsTeams,
  getStatsRating, getStatsStandings, StatsAdvancedDef, StatsStandings, StatsStandingsCollegeRow, StatsFinder, StatsRating, StatsHotCold, StatsLeaders, StatsMatchups, StatsPlayers, StatsSportSummary, StatsTeams,
} from '../../api';
import { gamesWord, one, pct, shortDate, sportOf, useStatsHub, wl } from '../stats-data';
import { PlayerPicker, StatsTrail, TeamPicker, useSelectedTabInView } from '../stats-ui';
import { HotColdList, LeaderBoardCard, MatchupList } from '../stats-lists';
import { AdvancedKey, advCell, defOf } from '../advanced-ui';
import { FootballSport } from '../football';
import { HockeySport } from '../hockey';

type Tab = 'standings' | 'leaders' | 'rating' | 'scores' | 'teams' | 'players' | 'hot-cold' | 'finder' | 'compare';
const TABS: { key: Tab; label: string; has: (s: StatsSportSummary) => boolean }[] = [
  { key: 'standings', label: 'Standings', has: (s) => s.tabs.standings },
  { key: 'leaders', label: 'Leaders', has: (s) => s.tabs.leaders },
  { key: 'rating', label: 'SharpFoxx Rating', has: (s) => !!s.tabs.rating },
  { key: 'scores', label: 'Scores', has: (s) => s.tabs.scores },
  { key: 'teams', label: 'Teams', has: (s) => s.tabs.teams },
  { key: 'players', label: 'Players', has: (s) => s.tabs.players },
  { key: 'hot-cold', label: 'Hot and cold', has: (s) => s.tabs.hotCold },
  { key: 'finder', label: 'Game finder', has: (s) => s.tabs.finder },
  { key: 'compare', label: 'Compare', has: (s) => s.tabs.compare },
];

function useRead<T>(read: () => Promise<T>, deps: unknown[]): { data: T | undefined; err: string | null } {
  const [data, setData] = useState<T | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setData(undefined); setErr(null);
    read().then((d) => { if (live) setData(d); }).catch((e) => { if (live) setErr(String(e?.message ?? e)); });
    return () => { live = false; };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, err };
}
const Loading = ({ err }: { err: string | null }) => (err ? <p className="error">{err}</p> : <p className="pubhome-muted">Loading…</p>);

function LeadersTab({ sport }: { sport: string }) {
  const { data, err } = useRead<StatsLeaders>(() => getStatsLeaders(sport), [sport]);
  if (!data) return <Loading err={err} />;
  return (
    <>
      <div className="stats-boards">{data.boards.map((b) => <div key={b.key}><LeaderBoardCard board={b} /><p className="stats-rule">{b.rule}</p></div>)}</div>
      <p className="stats-rule">{data.season} season, regular season and postseason. Per-game figures are season totals divided by games; percentages are made over attempted from season totals.</p>
      <div className="share-cta"><MakePictureButton query={{ kind: 'leaderboard', sport }} label="Make your own leaderboard" /></div>
    </>
  );
}

function ScoresTab({ sport, eventLeague }: { sport: string; eventLeague: string }) {
  const { data, err } = useRead<StatsMatchups>(() => getStatsMatchups(sport), [sport]);
  if (!data) return <Loading err={err} />;
  return (
    <>
      <h2 className="stats-h2">Today, {shortDate(data.day)}</h2>
      {data.games.length === 0 ? <p className="pubhome-muted">No games today.</p> : <MatchupList data={data} />}
      <p><Link className="stats-more" href={`/games?league=${eventLeague}`}>Every score and the full schedule</Link></p>
    </>
  );
}

function TeamsTab({ sport, adv }: { sport: string; adv: StatsAdvancedDef[] | null }) {
  const { data, err } = useRead<StatsTeams>(() => getStatsTeams(sport), [sport]);
  const [q, setQ] = useState('');
  if (!data) return <Loading err={err} />;
  const rows = data.teams.filter((t) => !q || t.name.toLowerCase().includes(q.toLowerCase()) || (t.conference?.name ?? '').toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <input className="stats-filter__input" type="search" placeholder="Filter teams or conferences" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter teams" />
      <div className="stats-tablewrap">
        <table className="stats-table">
          <thead><tr><th scope="col">Team</th><th scope="col">Record</th><th scope="col">Points for</th><th scope="col">Points against</th><th scope="col">FG%</th>{adv && TEAM_ADV.map((k) => <th key={k} scope="col" title={defOf(adv, k)?.plain}>{defOf(adv, k)?.short}</th>)}<th scope="col">Games</th></tr></thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id}>
                <th scope="row"><Link href={`/teams/${t.id}`}>{t.name}</Link>{t.conference && <div className="stats-dim stats-small">{t.conference.name}</div>}</th>
                <td>{t.seasonRecord ? wl(t.seasonRecord) : '–'}</td>
                <td>{one(t.scoring.pointsFor)}</td><td>{one(t.scoring.pointsAgainst)}</td>
                <td>{pct(t.box.fg.pct)}</td>
                {adv && TEAM_ADV.map((k) => <td key={k}>{advCell(k, t.advanced?.[k] ?? null)}</td>)}
                <td>{t.record.games}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {adv && <AdvancedKey defs={adv} keys={TEAM_ADV} />}
      <p className="stats-rule">Records from SportsDataIO; points, shooting and games are from the box scores we have.</p>
    </>
  );
}

// STANDINGS (STANDINGS_ENABLED). NBA: the provider's table. College: by conference, the
// provider's records (overall and conference), sorted by conference record then overall,
// with one source line at the bottom.
function StandingsTab({ sport }: { sport: string }) {
  const { data, err } = useRead<StatsStandings>(() => getStatsStandings(sport), [sport]);
  const [q, setQ] = useState('');
  if (!data) return <Loading err={err} />;
  if (data.source === 'none' || data.groups.length === 0) return <p className="pubhome-muted">{data.note}</p>;
  if (data.source === 'provider') {
    return (
      <>
        {data.groups.map((g) => (
          <section key={g.name} className="stats-card stand-group">
            <h2 className="stats-h2">{g.name}</h2>
            <div className="stats-tablewrap">
              <table className="stats-table stats-table--stand stats-table--stand-pro">
                <thead><tr><th scope="col">#</th><th scope="col">Team</th><th scope="col">W</th><th scope="col">L</th><th scope="col">Pct</th><th scope="col">GB</th><th scope="col">Conf</th><th scope="col">Home</th><th scope="col">Away</th><th scope="col">Last 10</th><th scope="col">Streak</th></tr></thead>
                <tbody>
                  {g.rows.map((r, i) => (
                    <tr key={r.team.id ?? r.team.name}>
                      <td className="rating-rank">{r.rank ?? i + 1}</td>
                      <th scope="row">{r.team.id ? <Link href={`/teams/${r.team.id}`}>{r.team.name}</Link> : r.team.name}</th>
                      <td>{r.wins}</td><td>{r.losses}</td><td>{r.pct !== null ? r.pct.toFixed(3).replace(/^0/, '') : '–'}</td>
                      <td>{r.gamesBack === null ? '–' : r.gamesBack === 0 ? '–' : r.gamesBack}</td>
                      <td>{r.conferenceRecord ? wl(r.conferenceRecord) : '–'}</td><td>{r.home ? wl(r.home) : '–'}</td><td>{r.away ? wl(r.away) : '–'}</td>
                      <td>{r.last10 ? wl(r.last10) : '–'}</td><td>{r.streak ?? '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
        <p className="stats-rule">{data.note}</p>
      </>
    );
  }
  const groups = data.groups.filter((g) => !q || g.name.toLowerCase().includes(q.toLowerCase()) || g.rows.some((r) => r.team.name.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <input className="stats-filter__input" type="search" placeholder="Filter conferences or teams" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter standings" />
      {groups.map((g) => (
        <section key={g.id ?? g.name} className="stats-card stand-group">
          <h2 className="stats-h2">{g.name}</h2>
          <div className="stats-tablewrap">
            <table className="stats-table stats-table--stand stats-table--stand-college">
              <thead><tr><th scope="col">Team</th><th scope="col">Conference</th><th scope="col">Overall</th></tr></thead>
              <tbody>
                {g.rows.map((r) => (
                  <tr key={r.team.id}>
                    <th scope="row"><Link href={`/teams/${r.team.id}`}>{r.team.name}</Link></th>
                    <td>{r.conferenceRecord ? wl(r.conferenceRecord) : '–'}</td>
                    <td>{r.record ? wl(r.record) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <p className="stats-rule">{data.note}</p>
    </>
  );
}

// THE SHARPFOXX RATING (SHARPFOXX_RATING_ENABLED): the ranking, what it means in plain
// words, how it is worked out, and how good it tested -- the honest numbers, on the page.
function RatingTab({ sport }: { sport: string }) {
  const { data, err } = useRead<StatsRating>(() => getStatsRating(sport), [sport]);
  const [q, setQ] = useState('');
  if (!data) return <Loading err={err} />;
  const rows = data.teams.filter((t) => !q || t.name.toLowerCase().includes(q.toLowerCase()) || (t.conference?.name ?? '').toLowerCase().includes(q.toLowerCase()));
  const sign = (v: number) => `${v > 0 ? '+' : ''}${one(v)}`;
  return (
    <>
      <section className="rating-explain">
        <p className="rating-explain__lead">{data.method.plain}</p>
        <details className="rating-explain__more">
          <summary>How it is worked out, and how good it is</summary>
          <p>{data.method.detail}{data.homeEdge !== null ? ` This season the home edge comes out at ${one(data.homeEdge)} points, from ${data.games.toLocaleString('en-US')} finals.` : ''}</p>
          <p>{data.method.tested}</p>
        </details>
      </section>
      <input className="stats-filter__input" type="search" placeholder="Filter teams or conferences" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter teams" />
      <div className="stats-tablewrap">
        <table className="stats-table stats-table--rating">
          <thead><tr><th scope="col">#</th><th scope="col">Team</th><th scope="col" title="Points better than an average team, neutral floor">Rating</th><th scope="col">Record</th><th scope="col">Games rated</th></tr></thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id}>
                <td className="rating-rank">{t.rank}</td>
                <th scope="row"><Link href={`/teams/${t.id}`}>{t.name}</Link>{t.conference && <div className="stats-dim stats-small">{t.conference.name}</div>}</th>
                <td className="rating-num">{sign(t.rating)}</td>
                <td>{t.seasonRecord ? wl(t.seasonRecord) : '–'}{t.recordNote && <div className="stats-dim stats-small">{t.recordNote}</div>}</td><td>{t.games}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="stats-rule">{data.season} season. Rating = points better (+) or worse (−) than an average team in this list, on a neutral floor. Records are SportsDataIO&apos;s; games rated are the finals we hold, including games against teams outside the list. Where the two disagree, the line under the record says why.</p>
    </>
  );
}

// Advanced columns (ADVANCED_STATS_ENABLED): shown only when the hub sends their names.
const TEAM_ADV = ['pace', 'offensiveRating', 'defensiveRating', 'netRating', 'effectiveFgPct', 'reboundPct', 'turnoverPct'] as const;
const PLAYER_ADV = ['effectiveFgPct', 'usagePct', 'reboundPct', 'turnoverPct'] as const;

const PLAYER_SORTS: { key: string; label: string; pctCol?: boolean }[] = [
  { key: 'games', label: 'G' }, { key: 'minutes', label: 'MIN' }, { key: 'points', label: 'PTS' }, { key: 'rebounds', label: 'REB' },
  { key: 'assists', label: 'AST' }, { key: 'steals', label: 'STL' }, { key: 'blocks', label: 'BLK' }, { key: 'threes', label: '3PM' },
  { key: 'turnovers', label: 'TO' }, { key: 'fgPct', label: 'FG%', pctCol: true }, { key: 'threePct', label: '3P%', pctCol: true },
  { key: 'ftPct', label: 'FT%', pctCol: true }, { key: 'tsPct', label: 'TS%', pctCol: true }, { key: 'totalPoints', label: 'Total PTS' },
];

function PlayersTab({ sport, adv }: { sport: string; adv: StatsAdvancedDef[] | null }) {
  const cols = adv ? [...PLAYER_SORTS.slice(0, -1), ...PLAYER_ADV.map((k) => ({ key: k === 'effectiveFgPct' ? 'efgPct' : k, label: defOf(adv, k)?.short ?? k, pctCol: true })), PLAYER_SORTS[PLAYER_SORTS.length - 1]] : PLAYER_SORTS;
  const [sort, setSort] = useState('points');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');
  const [team, setTeam] = useState('');
  const [conference, setConference] = useState('');
  const [minGames, setMinGames] = useState(0);
  const [q, setQ] = useState('');
  const [offset, setOffset] = useState(0);
  const limit = 50;
  const { data, err } = useRead<StatsPlayers>(() => getStatsPlayers(sport, { sort, dir, team, conference, minGames: minGames || undefined, q: q.trim() || undefined, limit, offset }), [sport, sort, dir, team, conference, minGames, q, offset]);
  const by = (k: string) => { if (k === sort) setDir(dir === 'desc' ? 'asc' : 'desc'); else { setSort(k); setDir('desc'); } setOffset(0); };
  return (
    <>
      <div className="stats-filters">
        <input className="stats-filter__input" type="search" placeholder="Player or team" value={q} onChange={(e) => { setQ(e.target.value); setOffset(0); }} aria-label="Filter by player or team" />
        {data && data.filters.conferences.length > 0 && (
          <select className="stats-filter__select" value={conference} onChange={(e) => { setConference(e.target.value); setOffset(0); }} aria-label="Conference">
            <option value="">All conferences</option>
            {data.filters.conferences.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        {data && (
          <select className="stats-filter__select" value={team} onChange={(e) => { setTeam(e.target.value); setOffset(0); }} aria-label="Team">
            <option value="">All teams</option>
            {data.filters.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
        <label className="stats-filter__min">Min games
          <input type="number" min={0} max={data?.filters.mostGames ?? 99} value={minGames} onChange={(e) => { setMinGames(Math.max(0, Number(e.target.value) || 0)); setOffset(0); }} />
        </label>
      </div>
      {!data ? <Loading err={err} /> : (
        <>
          <p className="stats-dim stats-small">{data.total.toLocaleString('en-US')} players · {data.season} season · per game unless marked</p>
          <div className="stats-tablewrap">
            <table className="stats-table stats-table--players">
              <thead>
                <tr>
                  <th scope="col"><button type="button" className="stats-sort" onClick={() => by('name')}>Player</button></th>
                  {cols.map((c) => (
                    <th key={c.key} scope="col" aria-sort={sort === c.key ? (dir === 'desc' ? 'descending' : 'ascending') : undefined}>
                      <button type="button" className="stats-sort" onClick={() => by(c.key)}>{c.label}{sort === c.key ? (dir === 'desc' ? ' ▼' : ' ▲') : ''}</button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((p) => (
                  <tr key={p.id}>
                    <th scope="row"><Link href={`/players/${p.id}`}>{p.name}</Link>{p.team && <div className="stats-dim stats-small"><Link href={`/teams/${p.team.id}`}>{p.team.name}</Link></div>}</th>
                    <td>{p.season.games}</td>
                    <td title={`over ${gamesWord(p.season.minutesGames)} with full minutes`}>{one(p.season.perGame.minutes)}</td>
                    <td>{one(p.season.perGame.points)}</td><td>{one(p.season.perGame.rebounds)}</td><td>{one(p.season.perGame.assists)}</td>
                    <td>{one(p.season.perGame.steals)}</td><td>{one(p.season.perGame.blocks)}</td><td>{one(p.season.perGame.threes)}</td>
                    <td>{one(p.season.perGame.turnovers)}</td>
                    <td title={`${p.season.shooting.fg.made}/${p.season.shooting.fg.attempted}`}>{pct(p.season.shooting.fg.pct)}</td>
                    <td title={`${p.season.shooting.threes.made}/${p.season.shooting.threes.attempted}`}>{pct(p.season.shooting.threes.pct)}</td>
                    <td title={`${p.season.shooting.ft.made}/${p.season.shooting.ft.attempted}`}>{pct(p.season.shooting.ft.pct)}</td>
                    <td>{pct(p.season.shooting.trueShootingPct)}</td>
                    {adv && PLAYER_ADV.map((k) => <td key={k}>{pct(p.advanced?.[k] ?? null)}</td>)}
                    <td>{p.season.totals.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="stats-pager">
            <button type="button" className="stats-linkbtn" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - limit))}>‹ Previous</button>
            <span className="stats-dim">{data.total === 0 ? 0 : offset + 1}–{Math.min(offset + limit, data.total)} of {data.total.toLocaleString('en-US')}</span>
            <button type="button" className="stats-linkbtn" disabled={offset + limit >= data.total} onClick={() => setOffset(offset + limit)}>Next ›</button>
          </div>
          <p className="stats-rule">G is games played. MIN is over the games whose minutes add up; TS% is true shooting (points per shooting chance). A dash means no attempts.</p>
        </>
      )}
    </>
  );
}

function HotColdTab({ sport }: { sport: string }) {
  const { data, err } = useRead<StatsHotCold>(() => getStatsHotCold(sport), [sport]);
  if (!data) return <Loading err={err} />;
  return (
    <>
      <p className="stats-rule stats-rule--lead"><strong>The rule:</strong> {data.rule} {data.eligible} player{data.eligible === 1 ? '' : 's'} meet it today.</p>
      <HotColdList hot={data.hot} cold={data.cold} />
    </>
  );
}

const FINDER_PRESETS: { stat: string; min?: number; label: string }[] = [
  { stat: 'points', min: 30, label: '30+ points' }, { stat: 'points', min: 40, label: '40+ points' },
  { stat: 'rebounds', min: 15, label: '15+ rebounds' }, { stat: 'assists', min: 10, label: '10+ assists' },
  { stat: 'threes', min: 6, label: '6+ threes' }, { stat: 'double-double', label: 'Double-double' }, { stat: 'triple-double', label: 'Triple-double' },
];
function FinderTab({ sport }: { sport: string }) {
  const [stat, setStat] = useState('points');
  const [min, setMin] = useState(30);
  const [season, setSeason] = useState<'current' | 'all'>('current');
  const [offset, setOffset] = useState(0);
  const feat = stat === 'double-double' || stat === 'triple-double';
  const { data, err } = useRead<StatsFinder>(() => getStatsFinder(sport, { stat, min: feat ? undefined : min, season, limit: 50, offset }), [sport, stat, min, season, offset]);
  return (
    <>
      <div className="stats-chips">
        {FINDER_PRESETS.map((p) => (
          <button key={p.label} type="button" className="stats-chip" aria-pressed={stat === p.stat && (p.min === undefined || p.min === min)} onClick={() => { setStat(p.stat); if (p.min) setMin(p.min); setOffset(0); }}>{p.label}</button>
        ))}
      </div>
      <div className="stats-filters">
        <select className="stats-filter__select" value={stat} onChange={(e) => { setStat(e.target.value); setOffset(0); }} aria-label="Stat">
          {['points', 'rebounds', 'assists', 'steals', 'blocks', 'threes'].map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
          <option value="double-double">Double-double</option><option value="triple-double">Triple-double</option>
        </select>
        {!feat && <label className="stats-filter__min">At least <input type="number" min={1} max={200} value={min} onChange={(e) => { setMin(Math.max(1, Number(e.target.value) || 1)); setOffset(0); }} /></label>}
        <select className="stats-filter__select" value={season} onChange={(e) => { setSeason(e.target.value as 'current' | 'all'); setOffset(0); }} aria-label="Season">
          <option value="current">This season</option><option value="all">Every season</option>
        </select>
      </div>
      {!data ? <Loading err={err} /> : (
        <>
          <h2 className="stats-h2">{data.label}: {data.total.toLocaleString('en-US')} game{data.total === 1 ? '' : 's'}</h2>
          {data.rows.length === 0 ? <p className="pubhome-muted">No game matches.</p> : (
            <div className="stats-tablewrap">
              {/* The player stays pinned while the line scrolls (375px walk, 2026-12-31), as on Players. */}
              <table className="stats-table stats-table--players">
                <thead><tr><th scope="col">Player</th><th scope="col">Date</th><th scope="col">Game</th><th scope="col">PTS</th><th scope="col">REB</th><th scope="col">AST</th><th scope="col">STL</th><th scope="col">BLK</th><th scope="col">3PM</th><th scope="col"><span className="sr-only">Box score</span></th></tr></thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={`${r.eventId}-${r.player.id}`}>
                      <th scope="row"><Link href={`/players/${r.player.id}`}>{r.player.name}</Link><div className="stats-dim stats-small"><Link href={`/teams/${r.team.id}`}>{r.team.name}</Link></div></th>
                      <td>{shortDate(r.date)}</td>
                      <td>{r.site === 'away' ? 'at' : 'vs'} {r.opponent}{r.result && <div className="stats-dim stats-small">{r.result}</div>}</td>
                      <td>{r.line.points}</td><td>{r.line.rebounds}</td><td>{r.line.assists}</td><td>{r.line.steals}</td><td>{r.line.blocks}</td><td>{r.line.threes}</td>
                      <td><Link href={`/games/${r.eventId}#box-score`}>Box score</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.total > 50 && (
            <div className="stats-pager">
              <button type="button" className="stats-linkbtn" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>‹ Previous</button>
              <span className="stats-dim">{offset + 1}–{Math.min(offset + 50, data.total)} of {data.total.toLocaleString('en-US')}</span>
              <button type="button" className="stats-linkbtn" disabled={offset + 50 >= data.total} onClick={() => setOffset(offset + 50)}>Next ›</button>
            </div>
          )}
        </>
      )}
    </>
  );
}

function CompareTab() {
  const router = useRouter();
  const [pa, setPa] = useState<{ id: string; name: string } | null>(null);
  const [pb, setPb] = useState<{ id: string; name: string } | null>(null);
  const [ta, setTa] = useState<{ id: string; name: string } | null>(null);
  const [tb, setTb] = useState<{ id: string; name: string } | null>(null);
  return (
    <div className="stats-compare-pick">
      <section className="stats-card">
        <h2 className="stats-h2">Compare two players</h2>
        <PlayerPicker label="First player" chosen={pa} onPick={(p) => setPa({ id: p.id, name: p.name })} />
        <PlayerPicker label="Second player" chosen={pb} onPick={(p) => setPb({ id: p.id, name: p.name })} />
        <button type="button" className="stats-go" disabled={!pa || !pb || pa.id === pb.id} onClick={() => router.push(`/stats/compare/players?a=${pa!.id}&b=${pb!.id}`)}>Compare{pa && pb ? ` ${pa.name} and ${pb.name}` : ''}</button>
      </section>
      <section className="stats-card">
        <h2 className="stats-h2">Compare two teams</h2>
        <TeamPicker label="First team" chosen={ta} onPick={(t) => setTa({ id: t.id, name: t.school?.shortName ?? t.name })} />
        <TeamPicker label="Second team" chosen={tb} onPick={(t) => setTb({ id: t.id, name: t.school?.shortName ?? t.name })} />
        <button type="button" className="stats-go" disabled={!ta || !tb || ta.id === tb.id} onClick={() => router.push(`/stats/compare/teams?a=${ta!.id}&b=${tb!.id}`)}>Compare{ta && tb ? ` ${ta.name} and ${tb.name}` : ''}</button>
      </section>
    </div>
  );
}

const EVENT_LEAGUE: Record<string, string> = { nba: 'nba', 'mens-college-basketball': 'mcbb' };

function SportPage() {
  const hub = useStatsHub();
  const { sport: slug } = useParams<{ sport: string }>();
  const params = useSearchParams();
  const router = useRouter();
  // Before the early returns (a hook); keyed on the asked tab AND the hub, so it runs again once
  // the tabs exist.
  const tabsRef = useSelectedTabInView<HTMLDivElement>(`${params.get('tab') ?? ''}|${hub ? 'ready' : ''}`);
  if (hub === null) notFound();
  if (hub === undefined) return <main className="stats-page"><p className="pubhome-muted">Loading…</p></main>;
  const sport = sportOf(hub, slug);
  if (!sport) notFound();
  // NFL (NFL_STATS_ENABLED): the football tabs (football.tsx), same trail and layout.
  if (sport.family === 'football') return <FootballSport sport={sport} />;
  // NHL (NHL_STATS_ENABLED): the hockey tabs (hockey.tsx).
  if (sport.family === 'hockey') return <HockeySport sport={sport} />;
  const tabs = TABS.filter((t) => t.has(sport));
  const asked = params.get('tab') as Tab | null;
  const tab = tabs.find((t) => t.key === asked)?.key ?? tabs[0].key;
  return (
    <main className="stats-page">
      <StatsTrail crumbs={[{ href: '/stats', label: 'Stats' }, { label: sport.shortLabel }]} />
      <h1 className="stats-h1">{sport.label}</h1>
      <p className="stats-dim">{sport.season} season · {sport.players.toLocaleString('en-US')} players with box scores · {sport.teams} teams</p>
      <div ref={tabsRef} className="stats-tabs" role="tablist" aria-label={`${sport.label} sections`}>
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={t.key === tab} className="stats-tab"
            onClick={() => router.replace(`/stats/${sport.slug}?tab=${t.key}`, { scroll: false })}>{t.label}</button>
        ))}
      </div>
      <div className="stats-tabpanel" role="tabpanel">
        {tab === 'leaders' && <LeadersTab sport={sport.slug} />}
        {tab === 'scores' && <ScoresTab sport={sport.slug} eventLeague={EVENT_LEAGUE[sport.slug] ?? 'all'} />}
        {tab === 'teams' && <TeamsTab sport={sport.slug} adv={hub?.advanced ?? null} />}
        {tab === 'players' && <PlayersTab sport={sport.slug} adv={hub?.advanced ?? null} />}
        {tab === 'hot-cold' && <HotColdTab sport={sport.slug} />}
        {tab === 'finder' && <FinderTab sport={sport.slug} />}
        {tab === 'rating' && <RatingTab sport={sport.slug} />}
        {tab === 'standings' && <StandingsTab sport={sport.slug} />}
        {tab === 'compare' && <CompareTab />}
      </div>
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={<main className="stats-page"><p className="pubhome-muted">Loading…</p></main>}><SportPage /></Suspense>;
}
