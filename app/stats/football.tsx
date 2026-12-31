'use client';

// ============================================================================
// NFL IN THE STATS SECTION (2026-12-30), behind NFL_STATS_ENABLED. The same Stats pages as
// basketball: /stats/nfl draws these tabs when GET /stats/hub marks the sport `football`.
// Tabs: Standings, Leaders, Players (passing, rushing, receiving, defense, kicking), Teams,
// Injuries. Every figure says what it is over: season totals with games beside them, the
// records and their "as of" from the provider, the injury list with its update time.
// Facts only: never who to pick.
//
// 2026-12-30 (finish): Leaders, Players and Teams switch between Regular season and Playoffs
// once a playoff game is stored (never added together; ?season=playoffs). Every NFL table
// is .nfl-table: numbers and their headings right-aligned, text columns (player, team,
// opponent) left-aligned and kept on one line.
// ============================================================================

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  etDateTime, getNflInjuries, getNflLeaders, getNflPlayers, getNflStandings, getNflTeams,
  NflBoard, NflCol, NflInjuries, NflLeaders, NflPlayers, NflSeasonType, NflStandings, NflTeams, StatsSportSummary,
} from '../api';
import { gamesWord, shortDate, teamTheme, themeVars } from './stats-data';
import { StatsTrail, useSelectedTabInView } from './stats-ui';

type Tab = 'standings' | 'leaders' | 'players' | 'teams' | 'injuries';
const TABS: { key: Tab; label: string; has: (s: StatsSportSummary) => boolean }[] = [
  { key: 'standings', label: 'Standings', has: (s) => s.tabs.standings },
  { key: 'leaders', label: 'Leaders', has: (s) => s.tabs.leaders },
  { key: 'players', label: 'Players', has: (s) => s.tabs.players },
  { key: 'teams', label: 'Teams', has: (s) => s.tabs.teams },
  { key: 'injuries', label: 'Injuries', has: (s) => !!s.tabs.injuries },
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

export const nflPlayerHref = (id: string) => `/stats/nfl/players/${id}`;
export const fmtVal = (v: number | null | undefined, digits = 0) => (v === null || v === undefined ? '–' : digits > 0 ? v.toFixed(digits) : v.toLocaleString('en-US'));
const rec = (r: { wins: number; losses: number; ties: number } | null) => (r ? `${r.wins}–${r.losses}${r.ties ? `–${r.ties}` : ''}` : '–');
const mmss = (secs: number | null) => (secs === null ? '–' : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`);
const signed = (n: number | null) => (n === null ? '–' : n > 0 ? `+${n}` : String(n));

// ---- leaders --------------------------------------------------------------------------
function NflBoardCard({ b }: { b: NflBoard }) {
  return (
    <div className="stats-board">
      <h3 className="stats-h3">{b.label}</h3>
      {b.plain && <p className="stats-board__plain">{b.plain}</p>}
      {b.rows.length === 0 ? <p className="pubhome-muted">No one qualifies yet.</p> : (
        <ol className="stats-board__list">
          {b.rows.map((r, i) => (
            <li key={r.player.id}>
              <span className="stats-board__place">{i + 1}</span>
              <span className="stats-board__who">
                <Link href={nflPlayerHref(r.player.id)}>{r.player.name}</Link>
                <span className="stats-dim">{r.player.position ? `${r.player.position} · ` : ''}{r.player.team ? <><Link href={`/teams/${r.player.team.id}`}>{r.player.team.name}</Link> · </> : null}{gamesWord(r.games)}</span>
              </span>
              <span className="stats-board__value">{fmtVal(r.value, b.digits)}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="stats-rule">{b.rule}</p>
    </div>
  );
}

function LeadersTab({ st }: { st: NflSeasonType }) {
  const { data, err } = useRead<NflLeaders>(() => getNflLeaders(st), [st]);
  if (!data) return <Loading err={err} />;
  return (
    <>
      <div className="stats-boards">{data.boards.map((b) => <NflBoardCard key={b.key} b={b} />)}</div>
      <p className="stats-rule">{data.note}</p>
    </>
  );
}

// The Stats home's leader cards for the NFL: the top four boards, totals.
export function NflLeaderCards({ leaders }: { leaders: NflLeaders }) {
  return (
    <section className="lcards-wrap" aria-labelledby="lcards-nfl-h">
      <h2 id="lcards-nfl-h" className="stats-h2">Leaders <Link href="/stats/nfl?tab=leaders" className="stats-more">All leaders ›</Link></h2>
      <ul className="lcards">
        {leaders.boards.filter((b) => b.rows.length > 0).map((b) => {
          const top = b.rows[0];
          return (
            <li key={b.key} className="lcard" style={themeVars(teamTheme(top.player.team?.colors))}>
              <span className="lcard__stat">{b.label}</span>
              <span className="lcard__num">{fmtVal(top.value, b.digits)}</span>
              <Link href={nflPlayerHref(top.player.id)} className="lcard__name">{top.player.name}</Link>
              <span className="lcard__team">{top.player.team?.name ?? ''} · {gamesWord(top.games)}</span>
              {b.rows[1] && <span className="lcard__next">2. {b.rows[1].player.name} {fmtVal(b.rows[1].value, b.digits)}</span>}
            </li>
          );
        })}
      </ul>
      <p className="stats-rule">{leaders.note}</p>
    </section>
  );
}

// ---- players --------------------------------------------------------------------------
function PlayersTab({ st }: { st: NflSeasonType }) {
  const [group, setGroup] = useState('passing');
  const [sort, setSort] = useState<string | undefined>(undefined);
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');
  const [team, setTeam] = useState('');
  const [q, setQ] = useState('');
  const [offset, setOffset] = useState(0);
  const limit = 50;
  const { data, err } = useRead<NflPlayers>(() => getNflPlayers({ seasonType: st, group, sort, dir, team: team || undefined, q: q.trim() || undefined, offset, limit }), [st, group, sort, dir, team, q, offset]);
  const by = (k: string) => { if (k === (data?.sort ?? sort)) setDir(dir === 'desc' ? 'asc' : 'desc'); else { setSort(k); setDir('desc'); } setOffset(0); };
  const groups = data?.groups ?? [{ key: 'passing', label: 'Passing' }, { key: 'rushing', label: 'Rushing' }, { key: 'receiving', label: 'Receiving' }, { key: 'defense', label: 'Defense' }, { key: 'kicking', label: 'Kicking' }];
  return (
    <>
      <div className="stats-switch" role="tablist" aria-label="Kind of stats">
        {groups.map((g) => (
          <button key={g.key} type="button" role="tab" aria-selected={g.key === group} className="stats-switch__tab"
            onClick={() => { setGroup(g.key); setSort(undefined); setDir('desc'); setOffset(0); }}>{g.label}</button>
        ))}
      </div>
      <div className="stats-filters">
        <input className="stats-filter__input" type="search" placeholder="Player" value={q} onChange={(e) => { setQ(e.target.value); setOffset(0); }} aria-label="Filter by player" />
        {data && (
          <select className="stats-filter__select" value={team} onChange={(e) => { setTeam(e.target.value); setOffset(0); }} aria-label="Team">
            <option value="">All teams</option>
            {data.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
      </div>
      {!data ? <Loading err={err} /> : (
        <>
          <p className="stats-dim stats-small">{data.total.toLocaleString('en-US')} players · {data.season} {st === 'postseason' ? 'playoffs' : 'regular season'} · totals{data.qualifiedOnly && data.qualifyRule ? ` · qualified players only (${data.qualifyRule})` : ''}</p>
          <div className="stats-tablewrap">
            <table className="stats-table stats-table--players nfl-table">
              <thead>
                <tr>
                  <th scope="col" className="nfl-l">Player</th>
                  <th scope="col" title="Games played">G</th>
                  {data.columns.map((c) => (
                    <th key={c.key} scope="col" title={c.plain ?? c.label} aria-sort={data.sort === c.key ? (data.dir === 'desc' ? 'descending' : 'ascending') : undefined}>
                      <button type="button" className="stats-sort" onClick={() => by(c.key)}>{c.short}{data.sort === c.key ? (data.dir === 'desc' ? ' ▼' : ' ▲') : ''}</button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.player.id}>
                    <th scope="row" className="nfl-l"><Link href={nflPlayerHref(r.player.id)}>{r.player.name}</Link>
                      <div className="stats-dim stats-small">{r.player.position ?? ''}{r.player.team && <> · <Link href={`/teams/${r.player.team.id}`}>{r.player.team.name}</Link></>}</div></th>
                    <td>{r.games}</td>
                    {data.columns.map((c) => <td key={c.key}>{fmtVal(r.values[c.key], c.digits)}</td>)}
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
          <ColumnKey cols={data.columns} extra="G is games played. Passing yards are gross, before yards lost to sacks. A dash means no attempts." />
        </>
      )}
    </>
  );
}

function ColumnKey({ cols, extra }: { cols: NflCol[]; extra: string }) {
  return (
    <p className="stats-rule">
      {cols.map((c) => `${c.short}: ${c.label.toLowerCase()}${c.plain ? ` (${c.plain.replace(/\.$/, '')})` : ''}`).join('. ')}. {extra}
    </p>
  );
}

// ---- teams ----------------------------------------------------------------------------
function TeamsTab({ st }: { st: NflSeasonType }) {
  const { data, err } = useRead<NflTeams>(() => getNflTeams(st), [st]);
  const [sort, setSort] = useState<string>('name');
  const [dir, setDir] = useState<'asc' | 'desc'>('asc');
  if (!data) return <Loading err={err} />;
  const by = (k: string) => { if (k === sort) setDir(dir === 'desc' ? 'asc' : 'desc'); else { setSort(k); setDir(k === 'name' ? 'asc' : 'desc'); } };
  const sgn = dir === 'asc' ? 1 : -1;
  const rows = [...data.rows].sort((a, b) => {
    if (sort === 'name') return a.team.name.localeCompare(b.team.name) * sgn;
    const x = a.values[sort] ?? -Infinity; const y = b.values[sort] ?? -Infinity;
    return (x - y) * sgn || a.team.name.localeCompare(b.team.name);
  });
  return (
    <>
      <div className="stats-tablewrap">
        <table className="stats-table stats-table--players nfl-table">
          <thead>
            <tr>
              <th scope="col" className="nfl-l"><button type="button" className="stats-sort" onClick={() => by('name')}>Team</button></th>
              <th scope="col">Record</th>
              {data.columns.map((c) => (
                <th key={c.key} scope="col" title={c.plain ?? c.label} aria-sort={sort === c.key ? (dir === 'desc' ? 'descending' : 'ascending') : undefined}>
                  <button type="button" className="stats-sort" onClick={() => by(c.key)}>{c.short}{sort === c.key ? (dir === 'desc' ? ' ▼' : ' ▲') : ''}</button>
                </th>
              ))}
              <th scope="col" title="Time of possession per game">TOP</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.team.id}>
                <th scope="row" className="nfl-l"><Link href={`/teams/${r.team.id}`}>{r.team.name}</Link><div className="stats-dim stats-small">{gamesWord(r.games)}</div></th>
                <td>{rec(r.record)}</td>
                {data.columns.map((c) => <td key={c.key}>{c.key === 'to' ? signed(r.values[c.key]) : fmtVal(r.values[c.key], c.digits)}</td>)}
                <td>{mmss(r.possessionPerGame)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="stats-rule">{data.recordsNote} Per-game figures are totals divided by games, {st === 'postseason' ? 'playoffs only' : 'regular season only'}. TOP: time of possession per game.</p>
      <ColumnKey cols={data.columns} extra="" />
    </>
  );
}

// ---- standings ------------------------------------------------------------------------
const CLINCH: Record<string, string> = { bye: 'Clinched first-round bye', division: 'Clinched division', 'wild card': 'Clinched wild card', eliminated: 'Eliminated' };
function StandingsTab() {
  const { data, err } = useRead<NflStandings>(() => getNflStandings(), []);
  if (!data) return <Loading err={err} />;
  if (data.conferences.length === 0) return <p className="pubhome-muted">{data.note}</p>;
  return (
    <>
      {data.conferences.map((c) => (
        <div key={c.name} className="nfl-conf">
          <h2 className="stats-h2">{c.name}</h2>
          <div className="nfl-divs">
            {c.divisions.map((d) => (
              <section key={d.name} className="stats-card stand-group">
                <h3 className="stats-h3">{d.name}</h3>
                <div className="stats-tablewrap">
                  <table className="stats-table stats-table--stand nfl-table">
                    <thead><tr><th scope="col" className="nfl-l">Team</th><th scope="col">W</th><th scope="col">L</th><th scope="col">T</th><th scope="col">Pct</th><th scope="col">PF</th><th scope="col">PA</th><th scope="col">Diff</th><th scope="col">Home</th><th scope="col">Away</th><th scope="col">Div</th><th scope="col">Conf</th><th scope="col">Streak</th></tr></thead>
                    <tbody>
                      {d.rows.map((r, i) => (
                        <tr key={r.team?.id ?? i}>
                          <th scope="row" className="nfl-l">{r.team ? <Link href={`/teams/${r.team.id}`}>{r.team.name}</Link> : '?'}{r.clinched && <span className={`stats-tag ${r.clinched === 'eliminated' ? 'stats-tag--cold' : 'stats-tag--hot'}`} title={CLINCH[r.clinched]}>{r.clinched === 'eliminated' ? 'Elim' : r.clinched === 'bye' ? 'Bye' : r.clinched === 'division' ? 'Div' : 'WC'}</span>}</th>
                          <td>{r.wins}</td><td>{r.losses}</td><td>{r.ties}</td>
                          <td>{r.pct !== null ? r.pct.toFixed(3).replace(/^0/, '') : '–'}</td>
                          <td>{r.pointsFor}</td><td>{r.pointsAgainst}</td><td>{signed(r.diff)}</td>
                          <td>{r.home}</td><td>{r.away}</td><td>{r.division}</td><td>{r.conference}</td><td>{r.streak ?? '–'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        </div>
      ))}
      <p className="stats-rule">{data.note} Bye: clinched a first-round bye. Div: clinched the division. WC: clinched a wild card. Elim: eliminated from the playoffs.</p>
    </>
  );
}

// ---- injuries -------------------------------------------------------------------------
function InjuriesTab() {
  const [team, setTeam] = useState('');
  const { data, err } = useRead<NflInjuries>(() => getNflInjuries(), []);
  if (!data) return <Loading err={err} />;
  if (!data.available) return <p className="pubhome-muted">{data.note}</p>;
  const teams = data.teams.filter((t) => !team || t.team?.id === team);
  return (
    <>
      <p className="nfl-updated">Updated {data.updatedAt ? etDateTime(data.updatedAt, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true }) : '–'}</p>
      <div className="stats-filters">
        <select className="stats-filter__select" value={team} onChange={(e) => setTeam(e.target.value)} aria-label="Team">
          <option value="">All teams</option>
          {data.teams.map((t) => t.team && <option key={t.team.id} value={t.team.id}>{t.team.name}</option>)}
        </select>
      </div>
      {teams.map((t) => (
        <section key={t.team?.id ?? 'x'} className="stats-card stand-group">
          <h2 className="stats-h3">{t.team ? <Link href={`/teams/${t.team.id}`}>{t.team.name}</Link> : 'Team'}</h2>
          <div className="stats-tablewrap">
            <table className="stats-table nfl-table nfl-table--text">
              <thead><tr><th scope="col" className="nfl-l">Player</th><th scope="col" className="nfl-l">Pos</th><th scope="col" className="nfl-l">Status</th><th scope="col" className="nfl-l">Injury</th><th scope="col" className="nfl-l">Since</th><th scope="col" className="nfl-l">Roster</th></tr></thead>
              <tbody>
                {t.players.map((p) => (
                  <tr key={p.player.id}>
                    <th scope="row" className="nfl-l"><Link href={nflPlayerHref(p.player.id)}>{p.player.name}</Link></th>
                    <td>{p.player.position ?? '–'}</td>
                    <td><span className={`nfl-status nfl-status--${p.status.toLowerCase()}`}>{p.status}</span>{p.statusSince && <div className="stats-dim stats-small">since {etDateTime(p.statusSince, { month: 'short', day: 'numeric' })}</div>}</td>
                    <td>{p.bodyPart ?? '–'}</td>
                    <td>{p.injuredSince ? shortDate(p.injuredSince) : '–'}</td>
                    <td>{p.rosterStatus ?? '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <p className="stats-rule">{data.note} The list is not shown once it is more than 12 hours old.</p>
    </>
  );
}

// ---- the page -------------------------------------------------------------------------
export function FootballSport({ sport }: { sport: StatsSportSummary }) {
  const params = useSearchParams();
  const router = useRouter();
  const tabs = TABS.filter((t) => t.has(sport));
  const asked = params.get('tab') as Tab | null;
  const tab = tabs.find((t) => t.key === asked)?.key ?? tabs[0].key;
  const tabsRef = useSelectedTabInView<HTMLDivElement>(tab);
  const hasPlayoffs = !!sport.seasonTypes?.includes('postseason');
  const st: NflSeasonType = hasPlayoffs && params.get('season') === 'playoffs' ? 'postseason' : 'regular';
  const go = (t: Tab, s: NflSeasonType) => router.replace(`/stats/${sport.slug}?tab=${t}${s === 'postseason' ? '&season=playoffs' : ''}`, { scroll: false });
  const splits = tab === 'leaders' || tab === 'players' || tab === 'teams';
  return (
    <main className="stats-page">
      <StatsTrail crumbs={[{ href: '/stats', label: 'Stats' }, { label: sport.shortLabel }]} />
      <h1 className="stats-h1">{sport.label}</h1>
      <p className="stats-dim">{sport.season} season · {sport.players.toLocaleString('en-US')} players with box scores · {sport.teams} teams</p>
      <div ref={tabsRef} className="stats-tabs" role="tablist" aria-label={`${sport.label} sections`}>
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={t.key === tab} className="stats-tab"
            onClick={() => go(t.key, st)}>{t.label}</button>
        ))}
      </div>
      <div className="stats-tabpanel" role="tabpanel">
        {hasPlayoffs && splits && (
          <div className="stats-switch nfl-season" role="tablist" aria-label="Regular season or playoffs">
            <button type="button" role="tab" aria-selected={st === 'regular'} className="stats-switch__tab" onClick={() => go(tab, 'regular')}>Regular season</button>
            <button type="button" role="tab" aria-selected={st === 'postseason'} className="stats-switch__tab" onClick={() => go(tab, 'postseason')}>Playoffs</button>
          </div>
        )}
        {tab === 'standings' && <StandingsTab />}
        {tab === 'leaders' && <LeadersTab key={st} st={st} />}
        {tab === 'players' && <PlayersTab key={st} st={st} />}
        {tab === 'teams' && <TeamsTab key={st} st={st} />}
        {tab === 'injuries' && <InjuriesTab />}
      </div>
    </main>
  );
}
