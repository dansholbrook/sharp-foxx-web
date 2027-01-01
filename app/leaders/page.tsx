'use client';
import { MakePictureButton } from '../s/share-studio-on';

// ============================================================================
// NIGHTLY LEADERS (/leaders, 2026-12-29) -- GET /leaders/nightly. Open to logged-out
// visitors (public-paths.ts BROWSE) and on the new look. Plan:
// notes/2026-12-27-nightly-leaders-v1-plan.md.
//
//   * A tab per sport, the one that played last first (the API's order). College, the NBA and the
//     NHL go by night, the NFL by week, "NFL · Week 16, Dec 24 to Dec 28". A sport with no games
//     last night says so. A heading per league with its night:
//     "College basketball · Wednesday, Dec 23", or "Last night, ..." only when it was.
//   * A row: place, value, player (links to the player page), team, "at Seton Hall"
//     (links to the game, if it has a page here), minutes in small type.
//   * Coverage: "10 of 10 games". "Updated 10:05 AM" when a correction changed the boards
//     after they were first shown. A league under the 90% rule says it isn't ready.
//   * Ties: a board of 8 rows or fewer is shown whole; longer, the places above the tie,
//     then "13 players tied with 3 threes", which opens to the full list.
//   * Hidden (the not-found page) when the switch is off or no board exists.
// Box score lines only: no betting numbers, no fan activity, no photos.
// ============================================================================

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { etDateKey, etDateTime, etTime, LeaderBoard, LeaderLeague, LeaderRow, LeaderStat, LeagueLeaders } from '../api';
import {
  foldBoard, lastNightWords, LEAGUE_NAME, LEAGUE_TAB, nightWords, notReadyWords, opponentWords, playerHref, STAT_TITLE, statWord, STATS, useNightlyLeaders,
} from './leaders-data';

function Row({ r, stat, league }: { r: LeaderRow; stat: LeaderStat; league: LeaderLeague }) {
  return (
    <li className="lead-row">
      <span className="lead-place" aria-label={`Place ${r.rank}`}>{r.rank}</span>
      <span className="lead-value">{r.value}<span className="sr-only"> {statWord(stat, r.value)}</span></span>
      <span className="lead-who">
        <Link href={playerHref(league, r.player.id)} className="lead-player">{r.player.name}</Link>
        <span className="lead-meta">
          <Link href={`/teams/${r.team.id}`} className="lead-team">{r.team.name}</Link>{' '}
          {r.eventId ? <Link href={`/games/${r.eventId}`} className="lead-opp">{opponentWords(r)}</Link> : opponentWords(r)}
          {r.minutes !== null && <span className="lead-min"> · {r.minutes} min</span>}
        </span>
      </span>
    </li>
  );
}

function Board({ stat, board, league }: { stat: LeaderStat; board: LeaderBoard; league: LeaderLeague }) {
  const [open, setOpen] = useState(false);
  const { above, tied, tiedCount } = foldBoard(board.rows, board.tiedBeyond);
  const titleId = `lead-${league}-${stat}`;
  return (
    <section className="lead-board" aria-labelledby={titleId}>
      <h3 id={titleId} className="lead-board-title">{STAT_TITLE[stat]}</h3>
      {board.rows.length === 0 ? (
        <p className="pubhome-muted">No one recorded {statWord(stat, 2)}.</p>
      ) : (
        <ol className="lead-list">
          {above.map((r) => <Row key={r.player.id} r={r} stat={stat} league={league} />)}
          {tied.length > 0 && (
            <li className="lead-tie">
              <button type="button" className="lead-tie-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
                <span className="lead-place" aria-hidden="true">{tied[0].rank}</span>
                <span className="lead-tie-text">
                  {tiedCount} players tied with {tied[0].value} {statWord(stat, tied[0].value)}
                </span>
                <span className="lead-tie-caret" aria-hidden="true">{open ? '−' : '+'}</span>
              </button>
              {open && (
                <ol className="lead-list lead-list--tied">
                  {tied.map((r) => <Row key={r.player.id} r={r} stat={stat} league={league} />)}
                  {board.tiedBeyond > 0 && <li className="lead-more">and {board.tiedBeyond} more</li>}
                </ol>
              )}
            </li>
          )}
        </ol>
      )}
    </section>
  );
}

// "Updated 10:05 AM ET" today; an earlier day says which: "Updated Tue, Dec 29, 10:05 AM ET".
function updatedWords(iso: string, today: string): string {
  return etDateKey(iso) === today
    ? etTime(iso, { zone: true })
    : etDateTime(iso, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true });
}

function League({ l, today }: { l: LeagueLeaders; today: string }) {
  const headId = `lead-head-${l.league}`; const older = lastNightWords(l);
  return (
    <section className="lead-league" aria-labelledby={headId}>
      <h2 id={headId} className="lead-league-title">
        {LEAGUE_NAME[l.league]} <span className="lead-dot" aria-hidden="true">·</span> <span className="lead-night">{nightWords(l, today)}</span>
      </h2>
      {older && <p className="lead-older">{older}</p>}
      {l.included && l.boards ? (
        <>
          <p className="lead-coverage">
            {l.coverage.gamesWithLines} of {l.coverage.finals} game{l.coverage.finals === 1 ? '' : 's'}{l.soFar && ' so far'}
            {l.updatedAt && <> · <span className="lead-updated">Updated {updatedWords(l.updatedAt, today)}</span></>}
          </p>
          <div className={`lead-boards lead-boards--${l.league}`}>
            {STATS[l.league].map((s) => l.boards![s] && <Board key={s} stat={s} league={l.league} board={l.boards![s]!} />)}
          </div>
        </>
      ) : (
        <p className="lead-notready">{notReadyWords(l)}</p>
      )}
    </section>
  );
}

export default function LeadersPage() {
  const data = useNightlyLeaders();
  const [tab, setTab] = useState<LeaderLeague | null>(null);
  useEffect(() => {
    if (data && !tab) setTab((data.leagues.find((l) => l.included) ?? data.leagues[0]).league);
  }, [data, tab]);

  if (data === null) notFound();
  return (
    <div className="pubhome lead">
      <main className="pubhome-main">
        <header className="play-head">
          <h1 className="play-title">Leaders</h1>
          <p className="lead-sub">The top five in each stat, from the box scores. The NFL goes by week, everyone else by night.</p>
          {/* Share Studio ranks basketball seasons only; for the NHL and NFL it makes player cards. */}
          {tab === 'nhl' || tab === 'nfl' ? <MakePictureButton query={{ kind: 'player' }} label="Make a player card" />
            : <MakePictureButton query={{ kind: 'leaderboard', sport: tab === 'cbb' ? 'mens-college-basketball' : 'nba' }} label="Make your own leaderboard" />}
        </header>
        {data === undefined && <p className="pubhome-muted lead-loading" aria-live="polite">Loading leaders…</p>}
        {data && (
          <>
            {data.leagues.length > 1 && (
              <div className="lead-tabs" role="tablist" aria-label="League">
                {data.leagues.map((l) => (
                  <button key={l.league} type="button" role="tab" id={`lead-tab-${l.league}`} aria-controls={`lead-panel-${l.league}`}
                    aria-selected={tab === l.league} className="lead-tab" onClick={() => setTab(l.league)}>
                    {LEAGUE_TAB[l.league]}
                  </button>
                ))}
              </div>
            )}
            {data.leagues.map((l) => (
              <div key={l.league} id={`lead-panel-${l.league}`} role={data.leagues.length > 1 ? 'tabpanel' : undefined}
                aria-labelledby={data.leagues.length > 1 ? `lead-tab-${l.league}` : undefined}
                hidden={data.leagues.length > 1 && tab !== l.league}>
                <League l={l} today={data.today} />
              </div>
            ))}
            <p className="lead-foot">Stats from SportsDataIO box scores. Preseason games aren&rsquo;t counted.{tab === 'nfl' && ' Touchdowns are the ones a player scored: running, catching, on defense or on a return.'}</p>
          </>
        )}
      </main>
    </div>
  );
}
