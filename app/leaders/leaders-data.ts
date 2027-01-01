'use client';

// NIGHTLY LEADERS, the shared read and its words (2026-12-29). One request per five
// minutes, shared by the menu link, the /leaders page and the home section, so a visitor's
// first page makes one call however many of them are drawn.
//
// AVAILABLE means the switch is on (enabled) AND at least one league has a board. Otherwise
// the link, the page and the home section are all hidden. A failed read is treated as not
// available: nothing guessed, nothing shown.
//
// "LAST NIGHT" ONLY WHEN IT WAS: a league's night is yesterday's ET date (the API sends
// `today`, its own ET date, so a visitor's clock cannot change the words). Any other night
// shows its day and date. The NFL goes by week ("Week 16, Dec 24 to Dec 28"), and a sport with
// no games last night says so. The API orders the leagues: whichever played last comes first.

import { useEffect, useState } from 'react';
import { getNightlyLeaders, LeaderLeague, LeaderRow, LeaderStat, LeagueLeaders, NightlyLeaders } from '../api';

const TTL_MS = 5 * 60_000;
let cache: { at: number; p: Promise<NightlyLeaders | null> } | null = null;

export function loadNightlyLeaders(): Promise<NightlyLeaders | null> {
  if (!cache || Date.now() - cache.at > TTL_MS) {
    cache = {
      at: Date.now(),
      p: getNightlyLeaders().catch((err) => {
        if (process.env.NODE_ENV !== 'production') console.error('leaders: read failed', err);
        cache = null;
        return null;
      }),
    };
  }
  return cache.p;
}

// undefined while loading; null when not available (off, no boards, or the read failed).
export function useNightlyLeaders(): NightlyLeaders | null | undefined {
  const [v, setV] = useState<NightlyLeaders | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    loadNightlyLeaders().then((r) => { if (live) setV(r && leadersAvailable(r) ? r : null); });
    return () => { live = false; };
  }, []);
  return v;
}

// THE SWITCH ITSELF (NIGHTLY_LEADERS_ENABLED), for the player pages: open to logged-out
// visitors only while it is on, boards or not. undefined while loading; a failed read is
// false, so a page that cannot tell stays as it was before 2026-12-29 (sign-in only).
export function useLeadersSwitch(): boolean | undefined {
  const [v, setV] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    let live = true;
    loadNightlyLeaders().then((r) => { if (live) setV(!!r?.enabled); });
    return () => { live = false; };
  }, []);
  return v;
}

export const leadersAvailable = (v: NightlyLeaders | null | undefined): v is NightlyLeaders =>
  !!v && v.enabled && v.leagues.length > 0;

export const LEAGUE_NAME: Record<LeaderLeague, string> = { cbb: 'College basketball', nba: 'NBA', nhl: 'NHL', nfl: 'NFL' };
export const LEAGUE_TAB: Record<LeaderLeague, string> = { cbb: 'College', nba: 'NBA', nhl: 'NHL', nfl: 'NFL' };
const HOOPS: LeaderStat[] = ['points', 'rebounds', 'assists', 'threes'];
export const STATS: Record<LeaderLeague, LeaderStat[]> = {
  cbb: HOOPS, nba: HOOPS, nhl: ['points', 'goals', 'assists', 'shots', 'saves'],
  nfl: ['pass_yds', 'rush_yds', 'rec_yds', 'touchdowns', 'receptions', 'sacks', 'interceptions'],
};
// The home page's four for each, so every card is the same height.
export const HOME_STATS: Record<LeaderLeague, LeaderStat[]> = {
  cbb: HOOPS, nba: HOOPS, nhl: ['points', 'goals', 'shots', 'saves'], nfl: ['pass_yds', 'rush_yds', 'rec_yds', 'touchdowns'],
};
export const STAT_TITLE: Record<LeaderStat, string> = {
  points: 'Points', rebounds: 'Rebounds', assists: 'Assists', threes: 'Threes', goals: 'Goals', shots: 'Shots on goal', saves: 'Saves',
  pass_yds: 'Passing yards', rush_yds: 'Rushing yards', rec_yds: 'Receiving yards', touchdowns: 'Touchdowns', receptions: 'Catches', sacks: 'Sacks', interceptions: 'Interceptions',
};
const STAT_WORD: Record<LeaderStat, [string, string]> = {
  points: ['point', 'points'], rebounds: ['rebound', 'rebounds'], assists: ['assist', 'assists'], threes: ['three', 'threes'],
  goals: ['goal', 'goals'], shots: ['shot on goal', 'shots on goal'], saves: ['save', 'saves'],
  pass_yds: ['passing yard', 'passing yards'], rush_yds: ['rushing yard', 'rushing yards'], rec_yds: ['receiving yard', 'receiving yards'],
  touchdowns: ['touchdown', 'touchdowns'], receptions: ['catch', 'catches'], sacks: ['sack', 'sacks'], interceptions: ['interception', 'interceptions'],
};
export const playerHref = (league: LeaderLeague, id: string) => (league === 'nhl' || league === 'nfl' ? `/stats/${league}/players/${id}` : `/players/${id}`);
export const statWord = (stat: LeaderStat, n: number) => STAT_WORD[stat][n === 1 ? 0 : 1];

function addDays(day: string, n: number): string {
  const t = new Date(`${day}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
export const isLastNight = (night: string, today: string) => night === addDays(today, -1);

// "Wednesday, Dec 23" -- the night is a calendar date, so it is formatted at noon UTC,
// where no time zone can move it to another day.
export function nightDate(night: string, weekday: 'long' | 'short' = 'long'): string {
  const d = new Date(`${night}T12:00:00Z`);
  const wd = d.toLocaleDateString('en-US', { weekday, timeZone: 'UTC' });
  const md = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return `${wd}, ${md}`;
}

const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

// "Last night, Monday, Dec 28", "Today, Thursday, Dec 31", "Wednesday, Dec 23", or the NFL's
// "Week 16, Dec 24 to Dec 28". The date is always shown.
export function nightWords(l: LeagueLeaders, today: string): string {
  if (l.week) return `${l.week.label}, ${shortDay(l.week.from)}${l.week.to === l.week.from ? '' : ` to ${shortDay(l.week.to)}`}`;
  return l.night === today ? `Today, ${nightDate(l.night)}` : isLastNight(l.night, today) ? `Last night, ${nightDate(l.night)}` : nightDate(l.night);
}

// A sport showing an older night says why. null: nothing to say.
export function lastNightWords(l: LeagueLeaders): string | null {
  if (!l.lastNight) return null;
  const from = l.week ? `The last game was ${nightDate(l.night)}.` : `These are from ${nightDate(l.night)}.`;
  const name = l.league === 'cbb' ? 'college basketball' : LEAGUE_NAME[l.league];   // mid-sentence
  return l.lastNight === 'none' ? `No ${name} games last night. ${from}` : `Last night’s ${name} games aren’t in yet. ${from}`;
}

// "at Seton Hall" / "vs Marquette"; a neutral site is "vs".
export const opponentWords = (r: LeaderRow) => `${r.home === false ? 'at' : 'vs'} ${r.opponent.name}`;

// "NBA leaders for Sat, Dec 26 aren't ready: 4 of 8 games have player stats."
export const notReadyWords = (l: LeagueLeaders) =>
  `${LEAGUE_NAME[l.league]} leaders for ${l.week ? l.week.label : nightDate(l.night, 'short')} aren’t ready: `
  + `${l.coverage.gamesWithLines} of ${l.coverage.finals} game${l.coverage.finals === 1 ? '' : 's'} have player stats.`;

// The ties rule: a board of 8 rows or fewer is shown whole. Longer, the places above the
// last place are shown, then one line for everyone tied at it.
export const TIE_FOLD_AT = 8;
export function foldBoard(rows: LeaderRow[], tiedBeyond: number) {
  if (rows.length <= TIE_FOLD_AT) return { above: rows, tied: [] as LeaderRow[], tiedCount: 0 };
  const last = rows[rows.length - 1].rank;
  return { above: rows.filter((r) => r.rank < last), tied: rows.filter((r) => r.rank === last), tiedCount: rows.filter((r) => r.rank === last).length + tiedBeyond };
}
