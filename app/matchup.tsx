// ============================================================================
// THE MATCHUP -- the inputs to the game, side by side. Facts, never verdicts.
// All six before and DURING a game (each is true while it is played); three on
// a final -- see below.
//
// Nothing here says who is hot, where an edge is, or what to pick. Every line is
// a count, a score or a date, and every block says where its numbers came from
// and how fresh they are. PARTIAL DATA IS LABELLED: a record over 11 of 14 games
// says "11 of 14", never a bare figure that quietly dropped three.
//
// All wording is decided in pure describe* functions so each case is testable
// without a browser.
//
// ****************************************************************************
// ON A FINAL, THREE OF THE SIX, EACH SAYING WHEN IT IS FROM.
//
//   Shown: against the closing line, season stats, head to head. Each is the
//   season TO DATE, so on a game from three weeks ago it describes the season as
//   of today, not as of that game -- true only if it says so. So on a final each
//   panel OPENS with its "as of" ("…, as of Nov 7, 2026, not as of this game"),
//   where it is read, instead of leaving it in the small footer.
//   Not shown: injuries (who is hurt today says nothing about a game three weeks
//   ago, and no label fixes that) and recent form (it would list games played
//   after this one).
//   And only when the game is IN the season these describe (seasonCoversGame):
//   "this season" is the provider's current one, and last April's final must not
//   be shown this November's numbers.
// ****************************************************************************
// ============================================================================

import { etDateTime, InjuredPlayer, Matchup, TeamForm, TeamGame, TeamInjuries, TeamStats, TeamVsClose } from './api';

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// SportsDataIO names a split-year season by its END year (nba 2027 = 2026-27). A
// fan says "2026–27", so those leagues get the pair; single-year leagues do not.
const SPLIT_YEAR = new Set(['nba', 'nhl', 'cbb', 'cwbb']);
export const seasonLabel = (league: string, season: number) =>
  SPLIT_YEAR.has(league) ? `${season - 1}–${String(season).slice(2)}` : String(season);

// ---------------------------------------------------------------------------
// 1. AGAINST THE CLOSING LINE
// ---------------------------------------------------------------------------
export interface VsCloseRow { label: string; away: string; home: string }
export interface VsCloseCopy { rows: VsCloseRow[]; foot: string[]; lead: string | null }

// The API's coverage note, in this page's words.
const plain = (note: string) => note.replace(/a closing spread from 3\+ books/g, 'an estimate').replace(/closing spread from 3\+ books/g, 'estimate').replace(/a closing total/g, 'an expected total');

// The "as of" line a final's panel opens with.
const asOfLead = (what: string, iso: string) =>
  `${what}, as of ${etDateTime(iso, { zone: true })}, not as of this game.`;

const etYmd = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(iso));

// The game falls in the season these sections describe: on or after the
// provider's current regular-season start (after its end is that season's
// postseason). Unknown window -> false: not confirmed is not shown.
export function seasonCoversGame(m: Matchup | null, scheduledAt: string): boolean {
  const w = m?.vsClose.home?.window ?? m?.vsClose.away?.window;
  return !!w && etYmd(scheduledAt) >= w.start;
}

// THE API'S `note` ON A MISSING SIDE IS NEVER SHOWN: it is a diagnostic for us ("team has
// no sportsdataio ref"), and a team without that feed is normal -- every Sidearm team.
function cells(v: TeamVsClose | null) {
  if (!v) {
    return { season: 'Not available', spreadGames: '—', su: '—', ats: '—', totals: '—' };
  }
  const played = v.gamesPlayed;
  const su = v.straightUpInSpreadGames;
  return {
    season: played !== null ? `${count(played, 'game')} played` : '—',
    spreadGames: played !== null ? `${v.withSpread} of ${played}` : String(v.withSpread),
    su: v.withSpread ? `${su.wins}–${su.losses}${su.ties ? `–${su.ties}` : ''}` : '—',
    ats: v.withSpread
      ? `${v.vsSpread.covered} better · ${v.vsSpread.notCovered} worse · ${v.vsSpread.pushes} exact`
      : '—',
    totals: v.withTotal
      ? `${v.vsTotal.over} higher · ${v.vsTotal.under} lower · ${v.vsTotal.pushes} exact`
        + (v.withTotal !== v.withSpread ? ` (${count(v.withTotal, 'game')})` : '')
      : '—',
  };
}

export function describeVsClose(m: Matchup | null, home: string, away: string, onFinal = false): VsCloseCopy | null {
  if (!m) return null;
  const { home: h, away: a } = m.vsClose;
  if (!h && !a) return null;
  // ABSENT WHEN THERE IS NOTHING TO SAY, the line-movement rule. When neither
  // team has a single game with a closing line -- every cbb game today, since
  // cbb carries no line history -- the table is all dashes and "0 of N": an
  // empty grid that reads as broken rather than as "no closes held". With any
  // coverage at all, the section renders exactly as before.
  const covered = (v: TeamVsClose | null) => !!v && (v.withSpread > 0 || v.withTotal > 0);
  if (!covered(h) && !covered(a)) return null;
  const A = cells(a); const H = cells(h);
  const rows: VsCloseRow[] = [
    { label: 'This season', away: A.season, home: H.season },
    { label: 'Games with an estimate', away: A.spreadGames, home: H.spreadGames },
    { label: 'Record in those games', away: A.su, home: H.su },
    { label: 'Against the expected margin', away: A.ats, home: H.ats },
    { label: 'Against the expected total', away: A.totals, home: H.totals },
  ];
  const foot = [
    'Expected: the middle of 3 or more independent market estimates, the last before each game. Results are our final scores.',
  ];
  for (const [name, v] of [[away, a], [home, h]] as const) {
    if (v?.note) foot.push(`${name}: ${plain(v.note)}.`);
  }
  const fetched = h?.recordsFetchedAt ?? a?.recordsFetchedAt;
  const season = h ?? a;
  let lead: string | null = null;
  if (season) {
    const label = `${seasonLabel(season.league, season.season)} regular season`;
    if (onFinal && fetched) lead = asOfLead(`The ${label} to date`, fetched);
    foot.push(`Games played: the provider's ${label}`
      + `${fetched && !lead ? `, as of ${etDateTime(fetched, { zone: true })}` : ''}.`);
  }
  return { rows, foot, lead };
}

function SideBySide({ title, away, home, rows, foot, lead = null }: {
  title: string; away: string; home: string; rows: VsCloseRow[]; foot: string[]; lead?: string | null;
}) {
  return (
    <section className="matchup">
      <h2 className="matchup__title">{title}</h2>
      <div className="matchup__panel">
        {lead && <p className="matchup__asof">{lead}</p>}
        <table className="matchup__table">
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Measure</span></th>
              <th scope="col">{away}</th>
              <th scope="col">{home}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <th scope="row">{r.label}</th>
                <td>{r.away}</td>
                <td>{r.home}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {foot.map((f) => <p key={f} className="matchup__foot">{f}</p>)}
      </div>
    </section>
  );
}

export function VsCloseSection({ matchup, home, away, onFinal = false }: { matchup: Matchup | null; home: string; away: string; onFinal?: boolean }) {
  const copy = describeVsClose(matchup, home, away, onFinal);
  if (!copy) return null;
  return <SideBySide title="This season against what was expected" away={away} home={home} rows={copy.rows} foot={copy.foot} lead={copy.lead} />;
}

// ---------------------------------------------------------------------------
// 2. INJURIES. Shown even when empty: before a game, "nobody out" is information.
// But "no feed" is NOT "nobody out", and says so in words.
// ---------------------------------------------------------------------------
export interface InjuryColumn { team: string; headline: string | null; lines: string[] }

const shortDate = (ymd: string) => etDateTime(`${ymd}T16:00:00Z`, { month: 'short', day: 'numeric' });

export function injuryLine(p: InjuredPlayer): string {
  const detail = [p.bodyPart, p.since ? `since ${shortDate(p.since)}` : null].filter(Boolean).join(', ');
  return `${p.name}${p.position ? ` (${p.position})` : ''} — ${p.status}${detail ? `, ${detail}` : ''}`
    + (p.practice ? `. Practice: ${p.practice}` : '');
}

export function describeInjuryColumn(team: string, t: TeamInjuries): InjuryColumn {
  if (t.status === 'no-feed') {
    return { team, headline: 'No injury report exists for this league', lines: ['We cannot say who is out — this is not the same as nobody being out.'] };
  }
  if (t.status === 'unavailable') return { team, headline: 'Injury report unavailable', lines: [] };
  if (!t.players.length) return { team, headline: 'No injuries reported', lines: [] };
  return { team, headline: null, lines: t.players.map(injuryLine) };
}

export function InjuriesSection({ matchup, home, away }: { matchup: Matchup | null; home: string; away: string }) {
  if (!matchup?.injuries) return null;
  // Nothing for either team: no section, rather than two columns of "unavailable".
  if (matchup.injuries.away.status === 'unavailable' && matchup.injuries.home.status === 'unavailable') return null;
  const cols = [describeInjuryColumn(away, matchup.injuries.away), describeInjuryColumn(home, matchup.injuries.home)];
  const fetched = [matchup.injuries.away, matchup.injuries.home]
    .map((t) => (t.status === 'ok' ? t.fetchedAt : null)).filter((x): x is string => !!x).sort()[0];
  return (
    <section className="matchup">
      <h2 className="matchup__title">Injuries</h2>
      <div className="matchup__panel">
        <div className="matchup__cols">
          {cols.map((c) => (
            <div key={c.team} className="matchup__col">
              <h3 className="matchup__colhead">{c.team}</h3>
              {c.headline && <p className="matchup__empty">{c.headline}</p>}
              {c.lines.length > 0 && (
                <ul className="matchup__list">
                  {c.lines.map((l) => <li key={l}>{l}</li>)}
                </ul>
              )}
            </div>
          ))}
        </div>
        {fetched && <p className="matchup__foot">From the SportsDataIO injury report, as of {etDateTime(fetched, { zone: true })}.</p>}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 4. SEASON STATS, side by side. The same handful per sport for both teams; a
// value the provider does not publish says so in its cell.
// ---------------------------------------------------------------------------
export function describeTeamStats(m: Matchup | null, home: string, away: string, onFinal = false): VsCloseCopy | null {
  const h = m?.teamStats?.home; const a = m?.teamStats?.away;
  if (!h || !a) return null;
  const ok = (t: TeamStats) => (t.status === 'ok' ? t : null);
  const H = ok(h); const A = ok(a);
  const base = H ?? A;
  if (!base) return null;
  const rows: VsCloseRow[] = [
    { label: 'Games played', away: A ? String(A.games) : '—', home: H ? String(H.games) : '—' },
    ...base.stats.map((s) => ({
      label: s.label,
      away: A?.stats.find((x) => x.key === s.key)?.display ?? '—',
      home: H?.stats.find((x) => x.key === s.key)?.display ?? '—',
    })),
  ];
  const foot = [`The provider's ${seasonLabel(base.league, base.season)} regular season to date. Per-game figures are season totals divided by games played.`];
  for (const [name, t] of [[away, a], [home, h]] as const) if (t.status !== 'ok') foot.push(`Season stats are not available for ${name}.`);
  if (base.stats.some((s) => s.value === null) || (A && A.stats.some((s) => s.value === null))) {
    foot.push('"Not published" means SportsDataIO does not report that figure for this league.');
  }
  const lead = onFinal ? asOfLead(`The ${seasonLabel(base.league, base.season)} regular season to date`, base.fetchedAt) : null;
  foot.push(lead ? 'From SportsDataIO team season stats.' : `From SportsDataIO team season stats, as of ${etDateTime(base.fetchedAt, { zone: true })}.`);
  return { rows, foot, lead };
}

export function TeamStatsSection({ matchup, home, away, onFinal = false }: { matchup: Matchup | null; home: string; away: string; onFinal?: boolean }) {
  const copy = describeTeamStats(matchup, home, away, onFinal);
  if (!copy) return null;
  return <SideBySide title="Season stats" away={away} home={home} rows={copy.rows} foot={copy.foot} lead={copy.lead} />;
}

// ---------------------------------------------------------------------------
// 5. RECENT FORM -- the most recent finals WE HOLD, each against its own close.
// "W 4–2, covered" is a different sentence from "W 4–2". The column says how many
// we hold of how many were played, so an archive gap cannot pass for a team's
// actual last five.
// ---------------------------------------------------------------------------
// A team's own number: below zero, it was expected to win by that many.
const expected = (n: number) => (n === 0 ? 'an even game' : n < 0 ? `to win by ${Math.abs(n)}` : `to lose by ${n}`);
const DID = { covered: 'did better', 'not covered': 'did worse', push: 'exactly that' } as const;
const TOTAL = { over: 'went higher', under: 'went lower', push: 'exactly that' } as const;

export function formLine(g: TeamGame): string {
  const score = `${g.result} ${g.teamScore}–${g.opponentScore}`;
  // A neutral site has no home team: "vs X (neutral site)", never "at X".
  const where = g.neutralSite ? `vs ${g.opponent} (neutral site)` : `${g.isHome ? 'vs' : 'at'} ${g.opponent}`;
  const close = g.vsSpread
    ? `expected ${expected(g.closeSpread!)}, ${DID[g.vsSpread]}`
    : 'no estimate on record';
  const total = g.vsTotal ? ` · expected total ${g.closeTotal}, ${TOTAL[g.vsTotal]}` : '';
  return `${score} ${where} · ${shortDate(g.date)} · ${close}${total}`;
}

// "The only final on record" / "Both finals on record" / "All 4 finals on record" /
// "Most recent 5 of 9 finals on record" -- read aloud, never "1 of the 1 finals".
// (2026-12-30: "on record", not "we hold", on fan pages.)
function heldPhrase(shown: number, held: number): string {
  if (held === 1) return 'The only final on record';
  if (shown === held) return held === 2 ? 'Both finals on record' : `All ${held} finals on record`;
  return `Most recent ${shown} of ${held} finals on record`;
}

export function describeFormColumn(team: string, f: TeamForm | null): InjuryColumn {
  if (!f) return { team, headline: 'Not available', lines: [] };
  if (!f.games.length) return { team, headline: 'No finals on record this season yet', lines: [] };
  const lines = f.games.map(formLine);
  const n = f.games.length;
  const held = f.gamesPlayed !== null
    ? `${heldPhrase(n, f.finalsHeld)}; ${count(f.gamesPlayed, 'game')} played this season.`
    : `${heldPhrase(n, f.finalsHeld)}.`;
  const gap = f.gamesPlayed !== null && f.finalsHeld < f.gamesPlayed
    ? ' Some of this season\'s games are missing here, so these may not be the most recent games played.'
    : '';
  lines.push(held + gap);
  return { team, headline: null, lines };
}

export function FormSection({ matchup, home, away }: { matchup: Matchup | null; home: string; away: string }) {
  if (!matchup?.form || (!matchup.form.home && !matchup.form.away)) return null;
  const cols = [
    describeFormColumn(away, matchup.form.away),
    describeFormColumn(home, matchup.form.home),
  ];
  // The footer names a close only when one is shown: with no closing line on any
  // listed game (all of cbb today), "each against its closing line ... the same
  // close as above" would point at a section that is not there.
  const anyClose = [matchup.form.home, matchup.form.away].some((f) => f?.games.some((g) => g.vsSpread !== null || g.vsTotal !== null));
  return (
    <section className="matchup">
      <h2 className="matchup__title">Recent form</h2>
      <div className="matchup__panel">
        <div className="matchup__cols">
          {cols.map((c) => (
            <div key={c.team} className="matchup__col">
              <h3 className="matchup__colhead">{c.team}</h3>
              {c.headline && <p className="matchup__empty">{c.headline}</p>}
              {c.lines.length > 0 && (
                <ul className="matchup__list">
                  {c.lines.map((l, i) => <li key={l} className={i === c.lines.length - 1 && !c.headline ? 'matchup__listfoot' : undefined}>{l}</li>)}
                </ul>
              )}
            </div>
          ))}
        </div>
        <p className="matchup__foot">
          {anyClose
            ? 'Our final scores, each against what was expected (the middle of 3 or more independent market estimates).'
            : 'Our final scores.'}
        </p>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 6. HEAD TO HEAD -- this season's other meetings, with scores; never the game
// being viewed (the API leaves it out). ABSENT when there are none: an empty
// block on most games would say nothing. When a side's archive is incomplete,
// the foot says a meeting could be missing. Before a game every held meeting is
// an earlier one; on an old final a later rematch can be listed too, so a final
// says "other meetings" and when they were read, not "earlier".
// ---------------------------------------------------------------------------
export function describeHeadToHead(m: Matchup | null, home: string, away: string, onFinal = false): { lines: string[]; foot: string[]; lead: string | null } | null {
  const h = m?.headToHead;
  if (!h || !h.meetings.length) return null;
  const lines = h.meetings.map((g) => {
    // g is from THIS game's home team's side.
    const [hs, as] = [g.teamScore, g.opponentScore];
    const winner = hs > as ? `${home} ${hs}, ${away} ${as}` : as > hs ? `${away} ${as}, ${home} ${hs}` : `${home} ${hs}, ${away} ${as} (tied)`;
    const venue = g.neutralSite ? 'neutral site' : g.isHome ? `at ${home}` : `at ${away}`;
    const close = g.vsSpread ? ` · ${home} expected ${expected(g.closeSpread!)}, ${DID[g.vsSpread]}` : '';
    return `${shortDate(g.date)} · ${winner} · ${venue}${close}`;
  });
  const foot = [onFinal
    ? 'Our final scores for the other meetings between these teams this regular season.'
    : 'Our final scores for earlier meetings this regular season.'];
  const gaps = (['away', 'home'] as const).filter((k) => {
    const c = h.coverage[k]; return c && c.gamesPlayed !== null && c.finalsHeld < c.gamesPlayed;
  });
  if (gaps.length) foot.push(`We do not hold every game these teams have played, so ${onFinal ? 'a' : 'an earlier'} meeting could be missing.`);
  const lead = onFinal ? asOfLead('This regular season', h.asOf) : null;
  return { lines, foot, lead };
}

export function HeadToHeadSection({ matchup, home, away, onFinal = false }: { matchup: Matchup | null; home: string; away: string; onFinal?: boolean }) {
  const copy = describeHeadToHead(matchup, home, away, onFinal);
  if (!copy) return null;
  return (
    <section className="matchup">
      <h2 className="matchup__title">Head to head this season</h2>
      <div className="matchup__panel">
        {copy.lead && <p className="matchup__asof">{copy.lead}</p>}
        <ul className="matchup__list">{copy.lines.map((l) => <li key={l}>{l}</li>)}</ul>
        {copy.foot.map((f) => <p key={f} className="matchup__foot">{f}</p>)}
      </div>
    </section>
  );
}
