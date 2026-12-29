'use client';

// THE HOME PAGE'S LEADERS (2026-12-29), below "More to play today": for each league with a
// board, the #1 in each stat with its night, and a link to /leaders. A row is the page's:
// place, value, player, team, opponent.
//
// TITLE: "Last night's leaders" only when every league shown is from last night; otherwise
// "Latest leaders", and each league says its own day and date.
// TIE FOR FIRST: "Joel Foxwell and Jackson Paveletzke" with both teams; three or more tied
// read "3 players tied", and /leaders has them all.
// HIDDEN while loading, when the switch is off, when no league has published boards, and
// when the read fails: nothing guessed.

import Link from 'next/link';
import { LeaderRow, LeaderStat, LeagueLeaders } from '../api';
import { isLastNight, LEAGUE_NAME, nightWords, opponentWords, STAT_TITLE, statWord, STATS, useNightlyLeaders } from '../leaders/leaders-data';

function names(rows: LeaderRow[]) {
  if (rows.length > 2) return <>{rows.length} players tied</>;
  return rows.map((r, i) => (
    <span key={r.player.id}>
      {i > 0 && ' and '}
      <Link href={`/players/${r.player.id}`} className="hlead-player">{r.player.name}</Link>
    </span>
  ));
}

function TopLine({ stat, rows }: { stat: LeaderStat; rows: LeaderRow[] }) {
  const first = rows.filter((r) => r.rank === 1);
  if (first.length === 0) return null;
  const v = first[0].value;
  return (
    <li className="hlead-row">
      <span className="lead-place" aria-label="Place 1">1</span>
      <span className="lead-value">{v}</span>
      <span className="lead-who">
        <span className="hlead-stat">{STAT_TITLE[stat]}<span className="sr-only">, {v} {statWord(stat, v)}</span></span>
        <span className="hlead-names">{names(first)}</span>
        {first.length <= 2 && (
          <span className="lead-meta">
            {first.map((r, i) => (
              <span key={r.player.id}>
                {i > 0 && ' · '}
                <span className="lead-team">{r.team.name}</span>{' '}
                <Link href={`/games/${r.eventId}`} className="lead-opp">{opponentWords(r)}</Link>
              </span>
            ))}
          </span>
        )}
      </span>
    </li>
  );
}

function LeagueTops({ l, today }: { l: LeagueLeaders; today: string }) {
  return (
    <div className="hlead-league">
      <h3 className="hlead-league-title">{LEAGUE_NAME[l.league]} <span className="lead-dot" aria-hidden="true">·</span> <span className="lead-night">{nightWords(l.night, today)}</span></h3>
      <ul className="hlead-list">
        {STATS.map((s) => <TopLine key={s} stat={s} rows={l.boards![s].rows} />)}
      </ul>
    </div>
  );
}

export function HomeLeaders() {
  const data = useNightlyLeaders();
  if (!data) return null;
  const shown = data.leagues.filter((l) => l.included && l.boards);
  if (shown.length === 0) return null;
  const allLastNight = shown.every((l) => isLastNight(l.night, data.today));
  return (
    <section className="pubhome-section" aria-labelledby="home-leaders">
      <div className="pubhome-section-head">
        <h2 id="home-leaders" className="pubhome-section-title">{allLastNight ? 'Last night’s leaders' : 'Latest leaders'}</h2>
        <Link href="/leaders" className="pubhome-section-link">All leaders <span aria-hidden="true">→</span></Link>
      </div>
      <div className="hlead-grid">
        {shown.map((l) => <LeagueTops key={l.league} l={l} today={data.today} />)}
      </div>
    </section>
  );
}
