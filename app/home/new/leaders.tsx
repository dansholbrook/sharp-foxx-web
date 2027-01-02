'use client';

// LAST NIGHT'S LEADERS on the new home page, just below today's scores (2027-01-01). One sport at a
// time: the #1 in four stats, and a link to /leaders. The data and words are /leaders' own
// (leaders-data.ts), and so is the read: the bar at the top already makes it for its menu link, so
// this adds no request.
//
//   ORDER      last night's boards first, then the newest; the same night, the most games first.
//   NO BOARD   that sport has no tab. College is the exception: its tab says how many games have
//              stats. With no board in any sport the whole section is hidden.
//   TITLE      "Last night's leaders" only when the sport it opens on is from last night, otherwise
//              "Latest leaders". Each sport says its own date (the NFL's is a week).
//   TIES       two are named; three or more read "3 players tied". Either opens /leaders.
//
// Drawn by leaders-later.tsx, after the rest of the page has loaded.
import Link from 'next/link';
import { useState } from 'react';
import type { LeaderLeague, LeaderStat, LeagueLeaders, NightlyLeaders } from '../../api';
import { HOME_STATS, isLastNight, LEAGUE_NAME, LEAGUE_TAB, nightWords, opponentWords, playerHref, STAT_TITLE, statWord, useNightlyLeaders } from '../../leaders/leaders-data';

const firsts = (l: LeagueLeaders, s: LeaderStat) => (l.included ? l.boards?.[s]?.rows ?? [] : []).filter((r) => r.rank === 1);
const hasBoard = (l: LeagueLeaders) => HOME_STATS[l.league].some((s) => firsts(l, s).length > 0);

export function leaderTabs({ leagues, today }: NightlyLeaders): LeagueLeaders[] {
  const last = (l: LeagueLeaders) => Number(isLastNight(l.night, today));
  const ready = leagues.filter(hasBoard).sort((a, b) => last(b) - last(a) || b.night.localeCompare(a.night) || b.coverage.gamesWithLines - a.coverage.gamesWithLines);
  if (ready.length === 0) return [];
  return [...ready, ...leagues.filter((l) => l.league === 'cbb' && !l.included && l.coverage.finals > 0)];
}

function Leader({ l, stat }: { l: LeagueLeaders; stat: LeaderStat }) {
  const top = firsts(l, stat);
  if (top.length === 0) return null;
  const [one] = top;
  return (
    <li><Link href={top.length === 1 ? playerHref(l.league, one.player.id) : '/leaders'}>
      <span className="nh-leader">
        <small>{STAT_TITLE[stat]}</small>
        <b>{top.length > 2 ? `${top.length} players tied` : top.map((r) => r.player.name).join(' and ')}</b>
        {top.length <= 2 && <span>{top.length === 1 ? `${one.team.name} ${opponentWords(one)}` : top.map((r) => r.team.name).join(' and ')}</span>}
      </span>
      <strong>{one.value}<span className="sr-only"> {statWord(stat, one.value)}</span></strong>
    </Link></li>
  );
}

export default function Leaders() {
  const data = useNightlyLeaders();
  const [picked, setPicked] = useState<LeaderLeague | null>(null);
  const tabs = data ? leaderTabs(data) : [];
  if (!data || tabs.length === 0) return null;
  const on = tabs.find((l) => l.league === picked) ?? tabs[0];
  return (
    <section className="nh-sec" aria-labelledby="nh-leaders">
      <h2 id="nh-leaders">{isLastNight(tabs[0].night, data.today) ? 'Last night’s leaders' : 'Latest leaders'}</h2>
      {tabs.length > 1 && (
        <div className="lead-tabs nh-tabs" role="group" aria-label="Sport">
          {tabs.map((l) => <button key={l.league} type="button" className="lead-tab" aria-pressed={l === on} onClick={() => setPicked(l.league)}>{LEAGUE_TAB[l.league]}</button>)}
        </div>
      )}
      <div className="nh-row nh-night">
        <p>{tabs.length === 1 && `${LEAGUE_NAME[on.league]}, `}{nightWords(on, data.today).replace(/^(Last night|Today), /, '')}</p>
        <Link href="/leaders">All leaders <span aria-hidden="true">→</span></Link>
      </div>
      {hasBoard(on)
        ? <ul className="nh-leaders">{HOME_STATS[on.league].map((s) => <Leader key={s} l={on} stat={s} />)}</ul>
        : <p className="nh-notready">{on.coverage.gamesWithLines} of {on.coverage.finals} games have stats so far.</p>}
    </section>
  );
}
