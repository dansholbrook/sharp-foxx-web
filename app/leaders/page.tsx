'use client';
import { MakePictureButton } from '../s/share-studio-on';

// ============================================================================
// NIGHTLY LEADERS (/leaders, 2026-12-29) -- GET /leaders/nightly. Open to logged-out
// visitors (public-paths.ts BROWSE) and on the new look. Plan:
// notes/2026-12-27-nightly-leaders-v1-plan.md.
//
//   * College and NBA tabs, four boards each. A heading per league with its night:
//     "College basketball · Wednesday, Dec 23", or "Last night, ..." only when it was.
//   * A row: place, value, player (links to the player page), team, "at Seton Hall"
//     (links to the game), minutes in small type.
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
  foldBoard, LEAGUE_NAME, LEAGUE_TAB, nightWords, notReadyWords, opponentWords, STAT_TITLE, statWord, STATS, useNightlyLeaders,
} from './leaders-data';

function Row({ r, stat }: { r: LeaderRow; stat: LeaderStat }) {
  return (
    <li className="lead-row">
      <span className="lead-place" aria-label={`Place ${r.rank}`}>{r.rank}</span>
      <span className="lead-value">{r.value}<span className="sr-only"> {statWord(stat, r.value)}</span></span>
      <span className="lead-who">
        <Link href={`/players/${r.player.id}`} className="lead-player">{r.player.name}</Link>
        <span className="lead-meta">
          <Link href={`/teams/${r.team.id}`} className="lead-team">{r.team.name}</Link>{' '}
          <Link href={`/games/${r.eventId}`} className="lead-opp">{opponentWords(r)}</Link>
          {r.minutes !== null && <span className="lead-min"> · {r.minutes} min</span>}
        </span>
      </span>
    </li>
  );
}

function Board({ stat, board }: { stat: LeaderStat; board: LeaderBoard }) {
  const [open, setOpen] = useState(false);
  const { above, tied, tiedCount } = foldBoard(board.rows, board.tiedBeyond);
  const titleId = `lead-${stat}`;
  return (
    <section className="lead-board" aria-labelledby={titleId}>
      <h3 id={titleId} className="lead-board-title">{STAT_TITLE[stat]}</h3>
      {board.rows.length === 0 ? (
        <p className="pubhome-muted">No one recorded {statWord(stat, 2)}.</p>
      ) : (
        <ol className="lead-list">
          {above.map((r) => <Row key={r.player.id} r={r} stat={stat} />)}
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
                  {tied.map((r) => <Row key={r.player.id} r={r} stat={stat} />)}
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
  const headId = `lead-head-${l.league}`;
  return (
    <section className="lead-league" aria-labelledby={headId}>
      <h2 id={headId} className="lead-league-title">
        {LEAGUE_NAME[l.league]} <span className="lead-dot" aria-hidden="true">·</span> <span className="lead-night">{nightWords(l.night, today)}</span>
      </h2>
      {l.included && l.boards ? (
        <>
          <p className="lead-coverage">
            {l.coverage.gamesWithLines} of {l.coverage.finals} game{l.coverage.finals === 1 ? '' : 's'}
            {l.updatedAt && <> · <span className="lead-updated">Updated {updatedWords(l.updatedAt, today)}</span></>}
          </p>
          <div className="lead-boards">
            {STATS.map((s) => <Board key={s} stat={s} board={l.boards![s]} />)}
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
          <p className="lead-sub">The top five in points, rebounds, assists and threes, from each night&rsquo;s box scores.</p>
          <MakePictureButton query={{ kind: 'leaderboard', sport: 'nba' }} label="Make your own leaderboard" />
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
            <p className="lead-foot">Stats from SportsDataIO box scores. Preseason games aren&rsquo;t counted.</p>
          </>
        )}
      </main>
    </div>
  );
}
