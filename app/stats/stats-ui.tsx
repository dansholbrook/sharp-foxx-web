'use client';

// THE STATS SECTION'S SHARED PIECES (2026-12-30):
//   StatsTrail       "Stats › NBA › Spurs › Victor Wembanyama", on /stats pages and on the
//                    team and player pages while the section is on.
//   PlayerPicker / TeamPicker   a search box over the site search, for the compare pages.
//   NextGamePlay     a team's next game today or soon, with the Play buttons still open on it
//                    (GET /events/:id/play): Who Wins?, Bingo, Score Squares. Closed: not shown.
//   CompareTeamsLink / CompareWithLink   the Compare button, only while the section is on.
//   FollowPlayerButton  follow a player, signed in.
// Facts only: nothing here says who to pick.

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  etDateTime, EventListItem, EventPlay, followPlayer, getCompareTeams, getEventPlay, getPlayerFollow, getTeamEvents, siteSearch, SiteSearchPlayer, SiteSearchTeam, StatsHub,
  unfollowPlayer,
} from '../api';
import { bingoCardHref, playHref } from '../play/play-links';
import { useKeptShowing, useStatsHub } from './stats-data';

// THE SELECTED TAB IS ON SCREEN (375px walk, 2026-12-31). A sport's tab row scrolls sideways
// with no scrollbar, and at 375px only the first three tabs fit: open ?tab=players (or tap a tab
// near the end) and the highlighted tab sat off the right edge, so nothing said which section
// this was. Scrolls the row -- never the page -- until the selected tab is in view. Put the ref
// on the element with role="tablist"; `selected` is the selected tab's key.
// While a page shows a kept answer (stats-data.ts useKeptRead: this browser's last good one,
// drawn at once while the fresh one is read), says so and from when. Nothing otherwise.
export function KeptNote() {
  const k = useKeptShowing();
  if (!k) return null;
  const when = etDateTime(new Date(k.at).toISOString(), { zone: true });
  return (
    <p className="stats-dim stats-small" role="status">
      {k.failed ? `Could not refresh just now. These are the numbers from ${when}.` : `Showing the numbers from ${when}. Updating…`}
    </p>
  );
}

export function useSelectedTabInView<T extends HTMLElement>(selected: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const list = ref.current;
    const tab = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!list || !tab) return;
    const l = list.getBoundingClientRect(), t = tab.getBoundingClientRect();
    if (t.left < l.left || t.right > l.right) list.scrollLeft += t.left - l.left - (l.width - t.width) / 2;
  }, [selected]);
  return ref;
}

// ---- which Stats sport a team or a player belongs to ------------------------------------
export const SPORT_OF_PLAYER_LEAGUE: Record<string, string> = { nba: 'nba', cbb: 'mens-college-basketball' };
export function sportOfTeam(t: { sport: string; level: string; gender?: string | null; league?: string | null }): string | null {
  // The NFL's 32 (2026-12-30): pro men's football (the team page's read carries no league;
  // the 3 pro football rows with no gender are not NFL teams).
  if (t.sport === 'football') return t.level === 'pro' && t.gender === 'mens' && (!t.league || t.league.toLowerCase() === 'nfl') ? 'nfl' : null;
  // The NHL's 32 (2026-12-30): pro men's hockey, as isNhlTeam (nhl-team.tsx) reads it.
  if (t.sport === 'hockey') return t.level === 'pro' && t.gender === 'mens' && (!t.league || t.league.toLowerCase() === 'nhl') ? 'nhl' : null;
  if (t.sport !== 'basketball') return null;
  // Pro men's basketball is the NBA's 30 (the 3 pro rows with no gender are not).
  if (t.level === 'pro' && t.gender === 'mens' && (!t.league || t.league.toLowerCase() === 'nba')) return 'nba';
  if (t.level !== 'pro' && t.gender === 'mens') return 'mens-college-basketball';
  return null;
}
const labelOf = (hub: StatsHub | null | undefined, slug: string | null) =>
  (slug && hub?.sports.find((s) => s.slug === slug)?.shortLabel) || null;

export interface Crumb { href?: string; label: string }
export function StatsTrail({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav className="stats-trail" aria-label="Stats trail">
      <ol>
        {crumbs.map((c, i) => (
          <li key={i}>
            {c.href && i < crumbs.length - 1 ? <Link href={c.href}>{c.label}</Link> : <span aria-current={i === crumbs.length - 1 ? 'page' : undefined}>{c.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

// The trail for a team or player page: drawn only while the section is on and the sport
// is one of its sports. Otherwise nothing, and the page is as it was.
export function StatsTrailFor({ sport, team, player }: { sport: string | null; team?: { id: string; name: string } | null; player?: string }) {
  const hub = useStatsHub();
  const label = labelOf(hub, sport);
  if (!hub || !sport || !label) return null;
  const crumbs: Crumb[] = [{ href: '/stats', label: 'Stats' }, { href: `/stats/${sport}`, label }];
  if (team) crumbs.push({ href: `/teams/${team.id}`, label: team.name });
  if (player) crumbs.push({ label: player });
  return <StatsTrail crumbs={crumbs} />;
}

// Shown only when both teams have Stats (a small-college game has none): it asks the
// compare read itself once, and draws nothing on a 404.
export function CompareTeamsLink({ a, b, className = 'stats-compare-btn' }: { a: string | null; b: string | null; className?: string }) {
  const hub = useStatsHub();
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let live = true;
    setOk(false);
    if (!hub || !a || !b || a === b) return;
    getCompareTeams(a, b).then(() => { if (live) setOk(true); }).catch(() => { /* no Stats for one of them: no button */ });
    return () => { live = false; };
  }, [hub, a, b]);
  if (!hub || !a || !b || !ok) return null;
  return <Link href={`/stats/compare/teams?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`} className={className}>Compare the teams</Link>;
}

// From a game (a Who Wins? pick carries the game, not its teams): the compare page reads the
// game's two teams itself (?event=).
export function CompareGameLink({ eventId, className = 'stats-compare-btn' }: { eventId: string; className?: string }) {
  const hub = useStatsHub();
  if (!hub) return null;
  return <Link href={`/stats/compare/teams?event=${encodeURIComponent(eventId)}`} className={className}>Compare the teams</Link>;
}

export function CompareWithLink({ kind, a, sport, className = 'stats-compare-btn' }: { kind: 'players' | 'teams'; a: string; sport?: 'nfl' | 'nhl'; className?: string }) {
  const hub = useStatsHub();
  if (!hub) return null;
  return <Link href={`/stats/compare/${kind}?${sport ? `sport=${sport}&` : ''}a=${encodeURIComponent(a)}`} className={className}>Compare with…</Link>;
}

// Follow a player (signed in, while the section is on). A player follow is the Stats
// section's own (API: POST /stats/follows/players/:id) and pays no points.
export function FollowPlayerButton({ token, playerId }: { token: string | null; playerId: string }) {
  const hub = useStatsHub();
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    if (!token || !hub) return;
    getPlayerFollow(token, playerId).then((r) => { if (live) setOn(r.following); }).catch(() => { if (live) setOn(null); });
    return () => { live = false; };
  }, [token, hub, playerId]);
  if (!hub || !token || on === null) return null;
  const flip = () => {
    setBusy(true);
    (on ? unfollowPlayer(token, playerId) : followPlayer(token, playerId))
      .then((r) => setOn(r.following)).catch(() => { /* unchanged */ }).finally(() => setBusy(false));
  };
  return <button type="button" className={`stats-follow${on ? ' stats-follow--on' : ''}`} aria-pressed={on} disabled={busy} onClick={flip}>{on ? 'Following' : 'Follow'}</button>;
}

// ---- pickers ------------------------------------------------------------------------------
function usePicker<T>(search: (q: string) => Promise<T[]>) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<T[]>([]);
  const [open, setOpen] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setHits([]); return; }
    const n = ++seq.current;
    const t = setTimeout(() => {
      search(term).then((r) => { if (n === seq.current) setHits(r); }).catch(() => { if (n === seq.current) setHits([]); });
    }, 200);
    return () => clearTimeout(t);
  }, [q, search]);
  return { q, setQ, hits, open, setOpen };
}

const searchPlayers = (q: string) => siteSearch(q, 8).then((r) => r.players.items);
const searchTeams = (q: string) => siteSearch(q, 8).then((r) => r.teams.filter((t) => sportOfTeam(t) !== null));

export function PlayerPicker({ label, chosen, onPick }: { label: string; chosen: { id: string; name: string } | null; onPick: (p: SiteSearchPlayer) => void }) {
  const p = usePicker(searchPlayers);
  return (
    <div className="stats-picker">
      <label className="stats-picker__label">
        <span>{label}</span>
        <input
          className="stats-picker__input" type="search" autoComplete="off" placeholder={chosen ? chosen.name : 'Find a player'}
          value={p.q} onChange={(e) => { p.setQ(e.target.value); p.setOpen(true); }} onFocus={() => p.setOpen(true)}
        />
      </label>
      {p.open && p.hits.length > 0 && (
        <ul className="stats-picker__list" role="listbox">
          {p.hits.map((h) => (
            <li key={h.id}>
              <button type="button" role="option" aria-selected={false} onClick={() => { onPick(h); p.setQ(''); p.setOpen(false); }}>
                <strong>{h.name}</strong> <span>{[h.position, h.school ?? h.team?.name, h.leagueLabel].filter(Boolean).join(' · ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TeamPicker({ label, chosen, onPick }: { label: string; chosen: { id: string; name: string } | null; onPick: (t: SiteSearchTeam) => void }) {
  const p = usePicker(searchTeams);
  return (
    <div className="stats-picker">
      <label className="stats-picker__label">
        <span>{label}</span>
        <input
          className="stats-picker__input" type="search" autoComplete="off" placeholder={chosen ? chosen.name : 'Find a team'}
          value={p.q} onChange={(e) => { p.setQ(e.target.value); p.setOpen(true); }} onFocus={() => p.setOpen(true)}
        />
      </label>
      {p.open && p.hits.length > 0 && (
        <ul className="stats-picker__list" role="listbox">
          {p.hits.map((h) => (
            <li key={h.id}>
              <button type="button" role="option" aria-selected={false} onClick={() => { onPick(h); p.setQ(''); p.setOpen(false); }}>
                <strong>{h.school?.shortName ?? h.school?.name ?? h.name}</strong> <span>{h.level === 'pro' ? 'NBA' : "Men's college basketball"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---- the next game and its Play buttons ------------------------------------------------
const SOON_MS = 36 * 3_600_000;
export function nextGameOf(games: EventListItem[], now = Date.now()): EventListItem | null {
  return games
    .filter((g) => (g.status === 'scheduled' || g.status === 'live') && new Date(g.scheduledAt).getTime() < now + SOON_MS
      && new Date(g.scheduledAt).getTime() > now - 6 * 3_600_000)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0] ?? null;
}

export function NextGamePlay({ token, teamId }: { token: string | null; teamId: string | null }) {
  const hub = useStatsHub();
  const [game, setGame] = useState<EventListItem | null>(null);
  const [play, setPlay] = useState<EventPlay | null>(null);
  useEffect(() => {
    let live = true;
    setGame(null); setPlay(null);
    if (!teamId || !hub) return;
    getTeamEvents(token, teamId)
      .then((gs) => {
        const g = nextGameOf(gs);
        if (!live || !g) return;
        setGame(g);
        return getEventPlay(token, g.id).then((p) => { if (live) setPlay(p); });
      })
      .catch(() => { /* nothing offered: nothing guessed */ });
    return () => { live = false; };
  }, [token, teamId, hub]);
  if (!hub || !game || !play || play.started) return null;
  const signedIn = !!token;
  const buttons: { href: string; label: string }[] = [];
  if (play.whoWins) buttons.push({ href: playHref(`/games/${encodeURIComponent(game.id)}`, signedIn), label: 'Who Wins?' });
  if (play.bingo) buttons.push({ href: bingoCardHref(game.id, signedIn), label: 'Bingo card' });
  if (play.squares || play.squaresStart) buttons.push({ href: playHref(`/play/squares/game/${encodeURIComponent(game.id)}`, signedIn), label: 'Score Squares' });
  if (buttons.length === 0) return null;
  const when = game.startTimeTba
    ? etDateTime(game.scheduledAt, { weekday: 'short', month: 'short', day: 'numeric' })
    : etDateTime(game.scheduledAt, { weekday: 'short', hour: 'numeric', minute: '2-digit', zone: true });
  return (
    <section className="stats-next" aria-label="Play the next game">
      <p className="stats-next__game">
        <Link href={`/games/${game.id}`}>{game.awayTeam ?? 'TBD'} at {game.homeTeam ?? 'TBD'}</Link>
        <span className="stats-next__when"> · {when}</span>
      </p>
      <div className="stats-next__buttons">
        {buttons.map((b) => <Link key={b.label} href={b.href} className="stats-next__btn">{b.label}</Link>)}
      </div>
    </section>
  );
}
