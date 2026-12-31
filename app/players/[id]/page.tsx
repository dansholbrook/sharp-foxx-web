'use client';

import { CallShotForPlayer } from '../../shot/shots-on';
import { MakePictureButton } from '../../s/share-studio-on';
// ============================================================================
// A PROVIDER PLAYER'S PAGE (/players/[id]) -- from GET /players/:id. The id is
// provider_players.id, reached from a name in a box score. NOT an athlete page:
// /athletes/:id is the consent and NIL entity, and a provider player agreed to
// nothing. The two never link.
//
// NOTHING IS COMPUTED HERE beyond formatting. Every rate is the API's stats library
// over stored lines; this file chooses words and decimal places.
//
// THE HONESTY RULES, each with its own sentence (all in describe* below; not
// exported, because a Next page file may export only the page):
//   * a game with no line for the player -- the side unpublished, the box score
//     refused or not fetched, no row -- is ABSENT, not a zero row, and the coverage
//     lines say how many and why;
//   * per-game figures say what they are over when that differs from the team's
//     finals;
//   * a row whose minutes are withheld says so ON THE ROW, with the provider's
//     number, rather than leaving a blank cell; the season's minute-based figures
//     say how many games they are over;
//   * a stat-less row on an unreconciled side is in the log, marked, and is not a
//     game played;
//   * preseason games are in the log, not the season line, and the page says so.
// NO VERDICTS: numbers and their context.
// ============================================================================

import { useCallback, useEffect, useState } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { loginHrefHere } from '../../safe-next';
import { useLeadersSwitch } from '../../leaders/leaders-data';
import Link from 'next/link';
import { useAuth } from '../../auth-context';
import { AccessDenied } from '../../nav';
import { canAccess } from '../../roles';
import { BackLink } from '../../back-link';
import { useStatsTeam } from '../../stats/team-summary';
import { defOf, useStatsPlayerAdvanced } from '../../stats/advanced-ui';
import { StatsNewsList } from '../../stats/news-list';
import type { StatsPlayerAdvancedView } from '../../api';
import { teamTheme, themeVars } from '../../stats/stats-data';
import { CompareWithLink, FollowPlayerButton, NextGamePlay, SPORT_OF_PLAYER_LEAGUE, StatsTrailFor } from '../../stats/stats-ui';
import { etDateTime, getPlayer, PlayerGameRow, PlayerRecent, PlayerSeason, PlayerView, ProviderBoxStats } from '../../api';
import { fanError } from '../../fan-error';

const LEAGUE_LABEL: Record<string, string> = { cbb: 'College basketball', nba: 'NBA' };
const n1 = (x: number | null) => (x === null ? '—' : x.toFixed(1));
const pct = (x: number | null) => (x === null ? '—' : `${x.toFixed(1)}%`);
const games = (n: number) => `${n} game${n === 1 ? '' : 's'}`;
const possessive = (name: string) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);
const shortDate = (ymd: string) => etDateTime(`${ymd}T16:00:00Z`, { month: 'short', day: 'numeric' }) || ymd;

// ---- THE PLAIN LINE ABOUT MISSING STATS (2026-12-30), above everything else: how many of
// the team's games have no stats for this player, in one sentence. The itemised reasons
// stay in the season section (describeCoverage).
function missingLine(v: PlayerView): string | null {
  const s = v.season;
  if (!s) return v.games.length === 0 ? `We don't have any box scores with ${v.player.name} in them yet.` : null;
  const c = s.coverage;
  if (!c.team) return null;
  const m = c.missing;
  const noStats = m.sideUnpublished + m.refused + m.notFetched + m.statLessRow;
  if (noStats === 0) return null;
  return `Stats are missing for ${noStats} of ${c.team.name}'s ${c.teamFinals} games this season, so the averages below are over the ${games(s.games)} with stats.`;
}

// ---- coverage: what the season line is computed from -----------------------------
function describeCoverage(v: PlayerView, s: PlayerSeason): string[] {
  const name = v.player.name;
  const c = s.coverage;
  const team = c.team?.name ?? 'the team';
  const out: string[] = [];
  const m = c.missing;
  const gap = c.teamFinals - c.gamesForTeam;
  if (c.team && gap === 0) {
    out.push(`${s.season} season: ${name} played in ${c.teamFinals === 1 ? 'the 1' : `all ${c.teamFinals}`} ${team} game${c.teamFinals === 1 ? '' : 's'} on record.`);
  } else if (c.team) {
    out.push(`${s.season} season: ${name} played in ${c.gamesForTeam} of the ${c.teamFinals} ${team} games on record. Per-game figures are over the ${games(s.games)} played, not ${c.teamFinals}.`);
    const why: string[] = [];
    if (m.sideUnpublished) why.push(`${m.sideUnpublished} where ${v.player.provider} published no player lines for ${team} (absent here, not zeros)`);
    if (m.refused) why.push(`${m.refused} whose box score did not add up and is not stored`);
    if (m.notFetched) why.push(`${m.notFetched} whose box score is not available yet`);
    if (m.notOnBoxScore) why.push(`${m.notOnBoxScore} where the box score has no line for ${name}`);
    if (m.didNotPlay) why.push(`${m.didNotPlay} listed as did not play`);
    if (m.statLessRow) why.push(`${m.statLessRow} with a row that has no stats on a side whose minutes do not add up, so not counted as a game`);
    out.push(`The other ${games(gap)}: ${why.join('; ')}.`);
  }
  for (const o of c.otherTeams) out.push(`Also ${games(o.games)} for ${o.name} this season, included in the season line.`);
  const x = s.excludedFromSeason;
  const ex: string[] = [];
  if (x.preseason) ex.push(`${x.preseason} preseason`);
  if (x.noSeasonType) ex.push(`${x.noSeasonType} the provider gave no season type`);
  if (x.otherSeasons) ex.push(`${x.otherSeasons} from other seasons`);
  if (ex.length) out.push(`In the game log but not the season line: ${ex.join(', ')}.`);
  return out;
}

function describeMinutes(v: PlayerView, s: PlayerSeason): string | null {
  const a = s.advanced;
  const basis = a.perRate.basisMinutes;
  const parts: string[] = [];
  if (a.minutesWithheldGames > 0) {
    parts.push(`Minutes, per-${basis} and usage are over ${a.minutesGames} of the ${games(s.games)}: in ${a.minutesWithheldGames}, ${v.player.provider}'s player minutes for the team do not add up, so minutes are withheld (marked in the game log).`);
  }
  if (a.usageGames < a.minutesGames) {
    parts.push(`Usage is over ${a.usageGames} of those: ${a.minutesGames - a.usageGames} ${a.minutesGames - a.usageGames === 1 ? 'game has' : 'games have'} no period scores, so the overtime count is unknown.`);
  }
  return parts.length ? parts.join(' ') : null;
}

// What the log row says beside its numbers, or null.
function describeRow(v: PlayerView, g: PlayerGameRow): string | null {
  const notes: string[] = [];
  if (!g.inSeasonLine) {
    notes.push(g.seasonType === 'preseason' ? 'Preseason: not in the season line.'
      : g.seasonType === null ? 'No season type from the provider: not in the season line.'
      : `${g.season}: not in this season's line.`);
  }
  if (g.played && !g.countsAsGame) {
    notes.push('No stats on this row, on a side whose minutes do not add up: not counted as a game played.');
  }
  if (g.minutesWithheld) {
    notes.push(g.sideMinutesSum === 0
      ? `Minutes withheld: ${v.player.provider} published no minutes for ${g.teamName} in this game.`
      : `Minutes withheld: ${v.player.provider}'s player minutes for ${g.teamName} add up to ${g.sideMinutesSum}, not ${g.sideMinutesExpected}.`);
  }
  return notes.length ? notes.join(' ') : null;
}

const minutesCell = (s: ProviderBoxStats, display: PlayerView['minutesDisplay']) =>
  s.minutes === null ? '—'
    : display === 'clock' && s.seconds !== null ? `${s.minutes}:${String(s.seconds).padStart(2, '0')}`
    : String(s.minutes);
const ma = (m: number, a: number) => `${m}-${a}`;
const COLS: { key: string; label: string; title: string; cell: (s: ProviderBoxStats, d: PlayerView['minutesDisplay']) => string | number }[] = [
  { key: 'min', label: 'MIN', title: 'Minutes', cell: minutesCell },
  { key: 'pts', label: 'PTS', title: 'Points', cell: (s) => s.points },
  { key: 'fg', label: 'FG', title: 'Field goals made-attempted', cell: (s) => ma(s.fgm, s.fga) },
  { key: '3pt', label: '3PT', title: 'Three-pointers made-attempted', cell: (s) => ma(s.tpm, s.tpa) },
  { key: 'ft', label: 'FT', title: 'Free throws made-attempted', cell: (s) => ma(s.ftm, s.fta) },
  { key: 'oreb', label: 'OREB', title: 'Offensive rebounds', cell: (s) => s.orb },
  { key: 'dreb', label: 'DREB', title: 'Defensive rebounds', cell: (s) => s.drb },
  { key: 'reb', label: 'REB', title: 'Total rebounds', cell: (s) => s.reb },
  { key: 'ast', label: 'AST', title: 'Assists', cell: (s) => s.ast },
  { key: 'stl', label: 'STL', title: 'Steals', cell: (s) => s.stl },
  { key: 'blk', label: 'BLK', title: 'Blocks', cell: (s) => s.blk },
  { key: 'to', label: 'TO', title: 'Turnovers', cell: (s) => s.tov },
  { key: 'pf', label: 'PF', title: 'Personal fouls', cell: (s) => s.pf },
];
const opponentLabel = (g: PlayerGameRow) => `${g.site === 'away' ? '@' : 'vs'} ${g.opponent}${g.site === 'neutral' ? ' (neutral)' : ''}`;
const resultLabel = (g: PlayerGameRow) =>
  g.result === null || g.teamScore === null || g.opponentScore === null ? 'Final' : `${g.result} ${g.teamScore}–${g.opponentScore}`;

function SeasonSection({ v, s, adv }: { v: PlayerView; s: PlayerSeason; adv: StatsPlayerAdvancedView | null }) {
  const a = s.advanced;
  const basis = a.perRate.basisMinutes;
  const minutesNote = describeMinutes(v, s);
  const split = (k: 'fg' | 'threes' | 'ft') => `${ma(s.shooting[k].made, s.shooting[k].attempted)} (${pct(s.shooting[k].pct)})`;
  return (
    <>
      <section className="card team-section">
        <span className="game-kicker">Season</span>
        <h2 className="team-section__title">Season line</h2>
        {describeCoverage(v, s).map((l, i) => <p key={i} className="tseason__lead">{l}</p>)}
        {s.games === 0 ? <p className="tseason__note">No games played in the season line yet.</p> : (
          <table className="tseason__table">
            <tbody>
              <tr><th scope="row">Games played</th><td className="tseason__num">{s.games}</td><td className="tseason__ctx" /></tr>
              <tr><th scope="row">Points per game</th><td className="tseason__num">{n1(s.perGame.points)}</td><td className="tseason__ctx">{s.totals.points} total</td></tr>
              <tr><th scope="row">Rebounds per game</th><td className="tseason__num">{n1(s.perGame.rebounds)}</td><td className="tseason__ctx">{s.totals.reb} total</td></tr>
              <tr><th scope="row">Assists per game</th><td className="tseason__num">{n1(s.perGame.assists)}</td><td className="tseason__ctx">{s.totals.ast} total</td></tr>
              <tr><th scope="row">Field goals</th><td className="tseason__num">{split('fg')}</td><td className="tseason__ctx" /></tr>
              <tr><th scope="row">Three-pointers</th><td className="tseason__num">{split('threes')}</td><td className="tseason__ctx" /></tr>
              <tr><th scope="row">Free throws</th><td className="tseason__num">{split('ft')}</td><td className="tseason__ctx" /></tr>
            </tbody>
          </table>
        )}
      </section>

      {s.games > 0 && (
        <section className="card team-section">
          <span className="game-kicker">Season</span>
          <h2 className="team-section__title">Advanced</h2>
          {minutesNote && <p className="tseason__lead">{minutesNote}</p>}
          <table className="tseason__table">
            <tbody>
              <tr><th scope="row">True shooting</th><td className="tseason__num">{pct(a.trueShootingPct)}</td><td className="tseason__ctx">points per shooting attempt, free throws included</td></tr>
              <tr><th scope="row">Effective FG%</th><td className="tseason__num">{pct(a.effectiveFgPct)}</td><td className="tseason__ctx">a three counts as 1.5 field goals</td></tr>
              <tr><th scope="row">Usage</th><td className="tseason__num">{pct(a.usagePct)}</td><td className="tseason__ctx">share of the team&apos;s possessions used while on the floor</td></tr>
              {/* Stats section, ADVANCED_STATS_ENABLED: rebound % and turnover %, same box scores. */}
              {adv?.advanced && (['reboundPct', 'turnoverPct'] as const).map((k) => (
                <tr key={k}><th scope="row">{defOf(adv.defs, k)?.label}</th><td className="tseason__num">{pct(adv.advanced![k])}</td>
                  <td className="tseason__ctx">{defOf(adv.defs, k)?.plain}{k === 'reboundPct' ? ` Over ${adv.advanced!.games === 1 ? '1 game' : `${adv.advanced!.games} games`} with full box scores.` : ''}</td></tr>
              ))}
              <tr><th scope="row">Minutes per game</th><td className="tseason__num">{n1(a.minutesPerGame)}</td><td className="tseason__ctx">{a.minutesWithheldGames ? `over ${games(a.minutesGames)}` : ''}</td></tr>
              <tr><th scope="row">Points per {basis}</th><td className="tseason__num">{n1(a.perRate.points)}</td><td className="tseason__ctx">per {basis} minutes played</td></tr>
              <tr><th scope="row">Rebounds per {basis}</th><td className="tseason__num">{n1(a.perRate.rebounds)}</td><td className="tseason__ctx" /></tr>
              <tr><th scope="row">Assists per {basis}</th><td className="tseason__num">{n1(a.perRate.assists)}</td><td className="tseason__ctx" /></tr>
              <tr><th scope="row">Double-doubles</th><td className="tseason__num">{a.doubleDoubles}</td><td className="tseason__ctx">10 or more in two of points, rebounds, assists, steals, blocks</td></tr>
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}

// ---- LAST 5 AGAINST THE SEASON (2026-12-30). The API sums the newest counted games and
// divides once; this formats and marks which way each figure moved. No verdict words.
function RecentSection({ v, s, r }: { v: PlayerView; s: PlayerSeason; r: PlayerRecent }) {
  const x = v.seasonPerGameExtra;
  const rows: { label: string; recent: number | null; season: number | null; fmt: (n: number | null) => string; lowerIsMore?: boolean }[] = [
    { label: 'Points', recent: r.perGame.points, season: s.perGame.points, fmt: n1 },
    { label: 'Rebounds', recent: r.perGame.rebounds, season: s.perGame.rebounds, fmt: n1 },
    { label: 'Assists', recent: r.perGame.assists, season: s.perGame.assists, fmt: n1 },
    { label: 'Steals', recent: r.perGame.steals, season: x?.steals ?? null, fmt: n1 },
    { label: 'Blocks', recent: r.perGame.blocks, season: x?.blocks ?? null, fmt: n1 },
    { label: 'Turnovers', recent: r.perGame.turnovers, season: x?.turnovers ?? null, fmt: n1 },
    { label: 'Field goal %', recent: r.shooting.fg.pct, season: s.shooting.fg.pct, fmt: pct },
    { label: 'Three-point %', recent: r.shooting.threes.pct, season: s.shooting.threes.pct, fmt: pct },
    { label: 'Free throw %', recent: r.shooting.ft.pct, season: s.shooting.ft.pct, fmt: pct },
    { label: 'Minutes', recent: r.minutesPerGame, season: s.advanced.minutesPerGame, fmt: n1 },
  ];
  const arrow = (a: number | null, b: number | null) =>
    a === null || b === null || Math.abs(a - b) < 0.05 ? '' : a > b ? '▲' : '▼';
  const lead = r.games < r.wanted
    ? `${v.player.name} has played ${games(r.games)} this season, so this is all of them against the whole season.`
    : `The last ${r.games} games (${shortDate(r.from)} to ${shortDate(r.to)}) against all ${games(s.games)} this season. Per game.`;
  return (
    <section className="card team-section">
      <span className="game-kicker">Form</span>
      <h2 className="team-section__title">{r.games === 1 ? 'Last game' : `Last ${r.games} games`} against the season</h2>
      <p className="tseason__lead">{lead}</p>
      <table className="tseason__table precent__table">
        <thead>
          <tr><th scope="col" /><th scope="col" className="tseason__num">{r.games === 1 ? 'Last game' : `Last ${r.games}`}</th><th scope="col" className="tseason__num">Season</th><th scope="col"><span className="sr-only">Change</span></th></tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              <td className="tseason__num">{row.fmt(row.recent)}</td>
              <td className="tseason__num">{row.fmt(row.season)}</td>
              <td className="precent__dir" aria-label={arrow(row.recent, row.season) === '▲' ? 'higher in the last games' : arrow(row.recent, row.season) === '▼' ? 'lower in the last games' : 'about the same'}>{arrow(row.recent, row.season)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {r.minutesGames < r.games && (
        <p className="tseason__foot">Minutes over {games(r.minutesGames)} of the {r.games}: in the others the team&apos;s minutes don&apos;t add up, so they are withheld.</p>
      )}
      <p className="tseason__foot">▲ higher and ▼ lower in the {r.games === 1 ? 'last game' : `last ${r.games}`} than over the season.</p>
    </section>
  );
}

function GameLog({ v }: { v: PlayerView }) {
  const width = COLS.length + 3;
  return (
    <section className="card team-section">
      <span className="game-kicker">Games</span>
      <h2 className="team-section__title">Game log</h2>
      {v.games.length === 0 ? <p className="tseason__note">No box score lines for {v.player.name}.</p> : (
        <div className="boxscore__scroll">
          <table className="boxscore__table">
            <thead>
              <tr>
                <th scope="col" className="boxscore__name">Date</th>
                <th scope="col" className="boxscore__name boxscore__name--flow">Opponent</th>
                <th scope="col" className="boxscore__name boxscore__name--flow">Result</th>
                {COLS.map((c) => <th scope="col" key={c.key} title={c.title}><abbr title={c.title}>{c.label}</abbr></th>)}
              </tr>
            </thead>
            {v.games.map((g) => {
              const note = describeRow(v, g);
              return (
                <tbody key={g.eventId}>
                  <tr>
                    <th scope="row" className="boxscore__name">{shortDate(g.date)}</th>
                    <td className="boxscore__name boxscore__name--flow boxscore__name--wrap">{opponentLabel(g)}</td>
                    <td className="boxscore__name boxscore__name--flow"><Link href={`/games/${g.eventId}#box-score`} title="Box score">{resultLabel(g)}</Link></td>
                    {g.line
                      ? COLS.map((c) => <td key={c.key}>{c.cell(g.line!, v.minutesDisplay)}</td>)
                      : <td colSpan={COLS.length} className="boxscore__name">Did not play</td>}
                  </tr>
                  {note && (
                    <tr className="boxscore__group">
                      <td colSpan={width} className="boxscore__name"><span className="tseason__note">{note}</span></td>
                    </tr>
                  )}
                </tbody>
              );
            })}
          </table>
        </div>
      )}
      <p className="tseason__foot">
        Lines are {possessive(v.player.provider)} box scores as stored; each result opens that game&apos;s box score. A game with no line for {v.player.name} is not listed; the season line above says how many and why.
      </p>
    </section>
  );
}

export default function PlayerPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { token, user } = useAuth();
  // OPEN TO LOGGED-OUT VISITORS ONLY WHILE NIGHTLY LEADERS' SWITCH IS ON (2026-12-29;
  // GET /players/:id follows the same switch). With it off -- or while it is being read, or
  // when the read fails -- a logged-out visitor is sent to log in, exactly as before. The
  // page is on public-paths.ts BROWSE and open to search engines (2026-12-30: SportsDataIO
  // approved public player pages, no limits; the noindex layout is gone). It
  // shows the same for everyone: box score lines only, no link to /athletes, no fan activity.
  // 2026-12-30: with the switch on, EVERYONE -- a signed-in fan with no staff role included
  // (the API's assertPlayerAccess already let them; this page used to refuse them).
  const open = useLeadersSwitch();
  const anonymousOk = !token && open === true;
  const allowed = open === true || (!!token && canAccess(user?.roles ?? [], pathname));
  const [view, setView] = useState<PlayerView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token && open === false) router.replace(loginHrefHere());
  }, [token, open, router]);

  const load = useCallback(async (t: string | null) => {
    setLoading(true); setError(null); setNotFound(false);
    try {
      setView(await getPlayer(t, id));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load player';
      if (msg.startsWith('404') || msg.startsWith('400')) setNotFound(true); else setError(msg);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (allowed) load(token);
  }, [token, allowed, load]);

  // The team's colors on the header while Stats is on (2026-12-30), checked for reading.
  const statsTeam = useStatsTeam(view?.team?.id ?? null);
  const statsAdv = useStatsPlayerAdvanced(view ? id : null);
  const theme = statsTeam ? teamTheme(statsTeam.colors) : null;
  if (!token && !anonymousOk) return null;
  if (!allowed) return <AccessDenied />;
  // Back the way the person came; with no in-app history, the player's team page
  // (the team list until the team is known, or for a player with no team). back-link.tsx.
  const back = view?.team
    ? <BackLink fallbackHref={`/teams/${view.team.id}`} fallbackLabel={view.team.name} />
    : token ? <BackLink fallbackHref="/discover?tab=teams" fallbackLabel="teams" /> : <BackLink fallbackHref="/games" fallbackLabel="scores" />;
  if (loading) return <main className="feed-home team-page">{back}<p className="tseason__note">Loading…</p></main>;
  if (notFound) return <main className="feed-home team-page">{back}<p className="tseason__note">No such player.</p></main>;
  if (error || !view) return <main className="feed-home team-page">{back}<p className="tseason__note">Could not load this player. {fanError(error ?? '')}</p></main>;

  const p = view.player;
  return (
    <main className="feed-home team-page">
      {back}
      {/* The Stats trail (2026-12-30), only while the Stats section is on. */}
      <StatsTrailFor sport={SPORT_OF_PLAYER_LEAGUE[p.league] ?? null} team={view.team} player={p.name} />
      <section className={`card team-section${theme?.own ? ' phead--team' : ''}`} style={theme?.own ? themeVars(theme) : undefined}>
        <span className="game-kicker">{LEAGUE_LABEL[p.league] ?? p.league}</span>
        <h1 className="team-section__title">{p.name}</h1>
        <p className="tseason__lead">
          {[p.position, LEAGUE_LABEL[p.league] ?? p.league].filter(Boolean).join(' · ')}
          {view.team && <> · <Link href={`/teams/${view.team.id}`}>{view.team.name}</Link></>}
        </p>
        {view.season?.coverage.otherTeams.length ? (
          <p className="tseason__foot">Team shown is the team of the most recent game.</p>
        ) : null}
        {missingLine(view) && <p className="pmissing" role="note">{missingLine(view)}</p>}
        <div className="stats-actions">
          <FollowPlayerButton token={token} playerId={p.id} />
          <CallShotForPlayer playerId={p.id} />
        {SPORT_OF_PLAYER_LEAGUE[p.league] && <CompareWithLink kind="players" a={p.id} />}
          {SPORT_OF_PLAYER_LEAGUE[p.league] && <MakePictureButton query={{ kind: 'player', player: p.id }} label="Share" className="stats-linkbtn" />}
        </div>
      </section>
      <NextGamePlay token={token} teamId={view.team?.id ?? null} />
      {view.season ? <SeasonSection v={view} s={view.season} adv={statsAdv} /> : (
        <section className="card team-section">
          <span className="game-kicker">Season</span>
          <p className="tseason__note">{view.seasonNote}</p>
        </section>
      )}
      {/* One game played: last game against the season compares a game with itself, so not shown. */}
      {view.season && view.recent && view.season.games > 1 && <RecentSection v={view} s={view.season} r={view.recent} />}
      <StatsNewsList player={id} id="player-news" title="News" limit={4} />
      <GameLog v={view} />
    </main>
  );
}
