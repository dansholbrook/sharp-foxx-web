'use client';

import { MakePictureButton } from '../../s/share-studio-on';
// The team hub (/teams/[id]) — the fan surface that ties a team's games,
// coverage, photos, and roster together. Open to every authenticated role incl.
// viewers/fans (see roles.ts); reached by links (an athlete's affiliation line, a
// game scoreboard), never a nav item.
//
// Payloads are assembled frontend-side from existing reads: GET /teams/:id for
// identity, GET /athletes?teamId= for the roster, GET /events (filtered client-
// side on home/away team id) for games, and the published feed matched to those
// games for coverage. Photos merge getGamePhotos across the team's recent finals.
// Where a proper backend filter is missing (published content by teamId) it's
// noted as a future enrichment rather than a new endpoint.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../auth-context';
import { AccessDenied } from '../../nav';
import { canAccess } from '../../roles';
import { FollowButton } from '../../follow-button';
import { BackLink } from '../../back-link';
import { SocialLinksRow } from '../../social-links';
import { TeamSeason } from '../../team-season';
import { CompareWithLink, NextGamePlay, sportOfTeam, StatsTrailFor } from '../../stats/stats-ui';
import { StatsTeamSummaryCard, useStatsTeam } from '../../stats/team-summary';
import { NflTeamSection, useNflTeam } from '../../stats/nfl-team';
import { isNhlTeam, NhlTeamSection, useNhlTeam } from '../../stats/nhl-team';
import { StatsNewsList } from '../../stats/news-list';
import { teamTheme, themeVars } from '../../stats/stats-data';
import {
  getTeamSeason,
  TeamSeasonView,
  getTeam,
  getTeamRoster,
  getTeamEvents,
  getPublishedContent,
  getGamePhotos,
  isAwaitingFinal,
  isUpcomingEvent,
  etDateTime,
  TeamDetail,
  TeamRosterAthlete,
  EventListItem,
  FeedItem,
  GamePhoto,
  FollowMineEntry, startLabel, teamLabel } from '../../api';
import { fanError } from '../../fan-error';

// ---- formatting helpers (mirror the game / athlete-profile pages) ----
// Both render in ET. formatWhen carries the zone label because it's the tip-off
// on an upcoming game; formatDate doesn't, because a bare day has no clock to
// pin a zone to.
function formatDate(iso: string | null): string {
  if (!iso) return '';
  return etDateTime(iso, { dateStyle: 'medium' }) || iso;
}

function formatWhen(iso: string): string {
  return etDateTime(iso, { zone: true }) || iso;
}

function titleCase(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ') : s;
}

// Up to two initials from a composed "First Last" roster name.
// THE HEADING. A college team row is named for its legal institution plus the
// sport -- "University of California-Los Angeles Basketball (M)" -- which is right
// for a directory and wrong for a page title. With the school's short name held,
// the heading is what a fan calls the team: "UCLA Bruins" (or "UCLA" with no
// mascot). Men's/women's moves to the affiliation line's sport segment, so the
// two programmes stay told apart. No short name -> the stored name, as before.
function teamHeading(team: TeamDetail): string {
  const i = team.institution;
  if (!i?.shortName) return team.name;
  return i.mascot ? `${i.shortName} ${i.mascot}` : i.shortName;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
  return `${first}${last}`.toUpperCase() || '—';
}

// Same matchup key the game page uses to reconcile the eventId-less published
// feed against the events list: home | away | scheduledAt.
// !! BOTH SIDES OF THIS KEY MUST STAY RAW teams.name. !!
// It is the second raw-name JOIN on the platform, after /predictions/open-games,
// and it fails the same silent way: the published feed carries no eventId, so a
// matchup string is the only join available. Label the names for DISPLAY
// (teamLabel + homeInstitution) and compare on these -- clean one side and every
// article stops matching its game, with nothing to show but an empty rail.
// RESOLVER_TICKETS.md E8.
function eventKey(
  home: string | null,
  away: string | null,
  scheduledAt: string | null,
): string {
  return `${home ?? ''}|${away ?? ''}|${scheduledAt ?? ''}`;
}

// The shared pulsing LIVE badge (mirrors the game/feed surfaces).
function LiveBadge({ className }: { className?: string }) {
  return (
    <span className={`live-badge${className ? ` ${className}` : ''}`}>
      <span className="live-badge__dot" aria-hidden="true" />
      Live
    </span>
  );
}

// ---- Next up / Live: a prominent card for the team's live game, else the next
// scheduled one. Renders nothing when the team has neither. ----
function NextUpCard({ event }: { event: EventListItem }) {
  const home = teamLabel(event.homeInstitution, event.homeTeam) || 'TBD';
  const away = teamLabel(event.awayInstitution, event.awayTeam) || 'TBD';
  const isLive = event.status === 'live';
  const hasScore = event.homeScore !== null && event.awayScore !== null;

  return (
    <Link
      href={`/games/${event.id}`}
      className={`team-nextup${isLive ? ' team-nextup--live' : ''}`}
    >
      <div className="team-nextup__head">
        {isLive ? <LiveBadge /> : <span className="game-kicker">{isAwaitingFinal(event) ? 'No final yet' : 'Next up'}</span>}
        <span className="team-nextup__sport">{event.gameLabel ? `${event.gameLabel.word} ` : ''}{titleCase(event.sport)}</span>
      </div>
      <div className="team-nextup__matchup">
        {home} <span className="team-nextup__vs">vs</span> {away}
      </div>
      <div className="team-nextup__meta">
        {isLive ? (
          <>
            {hasScore && (
              <span className="team-nextup__score">
                {event.homeScore} — {event.awayScore}
              </span>
            )}
            <span className="team-nextup__detail">Live now — watch →</span>
          </>
        ) : (
          <span className="team-nextup__detail">
            {startLabel(event.scheduledAt, event.startTimeTba, formatWhen)}
            {event.venue ? ` · ${event.venue}` : ''}
          </span>
        )}
      </div>
    </Link>
  );
}

// ---- Recent results: last ~6 finals as compact linked rows, Show-all expander. ----
const RESULTS_CAP = 6;

function RecentResults({ finals }: { finals: EventListItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? finals : finals.slice(0, RESULTS_CAP);

  return (
    <section className="card team-section">
      <span className="game-kicker">Results</span>
      <h2 className="team-section__title">Recent results</h2>
      <div className="team-results">
        {shown.map((g) => {
          const home = teamLabel(g.homeInstitution, g.homeTeam) || 'TBD';
          const away = teamLabel(g.awayInstitution, g.awayTeam) || 'TBD';
          const hasScore = g.homeScore !== null && g.awayScore !== null;
          return (
            <Link key={g.id} href={`/games/${g.id}`} className="team-result">
              <span className="team-result__matchup">
                {g.gameLabel ? `${g.gameLabel.word}: ` : ''}{home} <span className="team-result__vs">vs</span> {away}
              </span>
              <span className="team-result__meta">
                {hasScore && (
                  <span className="team-result__score">
                    {g.homeScore} – {g.awayScore}
                  </span>
                )}
                <span className="team-result__date">
                  {formatDate(g.scheduledAt)}
                </span>
              </span>
            </Link>
          );
        })}
      </div>
      {finals.length > RESULTS_CAP && (
        <button
          type="button"
          className="show-all"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? 'Show less' : `Show all (${finals.length})`}
        </button>
      )}
    </section>
  );
}

// ---- Roster grid: athlete cards (avatar/initials disc, name, #jersey · pos)
// linking to the public profile. ----
function RosterCard({ athlete }: { athlete: TeamRosterAthlete }) {
  const meta = [
    athlete.jerseyNumber ? `#${athlete.jerseyNumber}` : null,
    athlete.position,
    athlete.classYear,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Link href={`/athletes/${athlete.id}`} className="team-rostercard">
      <span className="team-rostercard__disc">
        {athlete.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={athlete.avatarUrl}
            alt={athlete.name}
            loading="lazy"
            className="team-rostercard__img"
          />
        ) : (
          <span className="team-rostercard__initials" aria-hidden="true">
            {initialsOf(athlete.name)}
          </span>
        )}
      </span>
      <span className="team-rostercard__name">{athlete.name}</span>
      {meta && <span className="team-rostercard__meta">{meta}</span>}
    </Link>
  );
}

// ---- Coverage: published articles tied to the team's games, capped + expander. ----
const COVERAGE_CAP = 6;

function Coverage({ articles }: { articles: FeedItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? articles : articles.slice(0, COVERAGE_CAP);

  return (
    <section className="card team-section">
      <span className="game-kicker">Coverage</span>
      <h2 className="team-section__title">In the news</h2>
      <div className="game-covlist">
        {shown.map((a) => (
          <Link key={a.id} href={`/articles/${a.id}`} className="game-covrow">
            <span className="game-covrow__title">{a.title}</span>
            <span className="game-covrow__date">{formatDate(a.publishedAt)}</span>
          </Link>
        ))}
      </div>
      {articles.length > COVERAGE_CAP && (
        <button
          type="button"
          className="show-all"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? 'Show less' : `Show all (${articles.length})`}
        </button>
      )}
    </section>
  );
}

// ---- Photo gallery: merged across the team's recent finals, no-library
// lightbox (reused from the game page). Hidden when empty. ----
function TeamPhotos({ photos }: { photos: GamePhoto[] }) {
  const [active, setActive] = useState<GamePhoto | null>(null);

  useEffect(() => {
    if (!active) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setActive(null);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  if (photos.length === 0) return null;

  return (
    <section className="card team-section">
      <span className="game-kicker">Gallery</span>
      <h2 className="team-section__title">Photos</h2>
      <div className="photos-grid photos-grid--gallery">
        {photos.map((photo) => (
          <button
            key={photo.id}
            type="button"
            className="photos-tile photos-tile--btn"
            onClick={() => setActive(photo)}
            aria-label="View photo"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo.publicUrl}
              alt="Team photo"
              loading="lazy"
              className="photos-tile__img"
            />
          </button>
        ))}
      </div>

      {active && (
        <div
          className="lightbox-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
          onClick={() => setActive(null)}
        >
          <button
            type="button"
            className="lightbox-close"
            aria-label="Close"
            onClick={() => setActive(null)}
          >
            ×
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={active.publicUrl}
            alt="Team photo"
            className="lightbox-img"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </section>
  );
}

// How many of the team's most-recent finals to pull photos from, and the total
// gallery cap — a modest garnish, not an exhaustive archive.
const PHOTO_SOURCE_GAMES = 4;
const PHOTO_TOTAL_CAP = 12;

export default function TeamPage() {
  const pathname = usePathname();
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { token, user } = useAuth();
  // PUBLIC (2026-12-15; public-paths.ts). A logged-out visitor gets the team, its
  // season and its games -- the API's public reads. The roster (/athletes), the
  // published feed (/content), photos (/media) and the follow count (/follows) are
  // guarded: skipped without a token, and their sections and stats left out.
  const allowed = !token || canAccess(user?.roles ?? [], pathname);

  const [team, setTeam] = useState<TeamDetail | null>(null);
  const [roster, setRoster] = useState<TeamRosterAthlete[]>([]);
  const [events, setEvents] = useState<EventListItem[]>([]);
  const [published, setPublished] = useState<FeedItem[]>([]);
  const [photos, setPhotos] = useState<GamePhoto[]>([]);
  // The season (team-season.tsx): record, stats, leaders, schedule. Its own read
  // so a failure costs these sections, not the page -- and SAYS so (seasonError)
  // rather than leaving the page looking like a team with no season.
  const [season, setSeason] = useState<TeamSeasonView | null>(null);
  // While Stats is on (2026-12-30): record, points, last 5 and top players lead the page, in the team's colors.
  const statsTeam = useStatsTeam(id);
  // An NFL team (2026-12-30): its own section from GET /stats/nfl/teams/:id, in its colours.
  const nflTeam = useNflTeam(id, !!team && sportOfTeam(team) === 'nfl');
  // An NHL team (2026-12-30): the same, from GET /stats/nhl/teams/:id.
  const nhlTeam = useNhlTeam(id, !!team && isNhlTeam(team));
  const statsTheme = statsTeam ? teamTheme(statsTeam.colors) : nflTeam ? teamTheme(nflTeam.team.colors) : nhlTeam ? teamTheme(nhlTeam.team.colors) : null;
  const [seasonError, setSeasonError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(
    async (t: string | null) => {
      setLoading(true);
      setError(null);
      setNotFound(false);
      try {
        // The team read is the page; the rest are garnish — a failed roster /
        // events / feed load degrades to empty rather than blanking the hub.
        setSeasonError(null);
        const [teamDetail, rosterList, allEvents, feed, seasonView] = await Promise.all([
          getTeam(t, id),
          t ? getTeamRoster(t, id).catch(() => [] as TeamRosterAthlete[]) : Promise.resolve([] as TeamRosterAthlete[]),
          getTeamEvents(t, id).catch(() => [] as EventListItem[]),
          t ? getPublishedContent(t).catch(() => [] as FeedItem[]) : Promise.resolve([] as FeedItem[]),
          getTeamSeason(t, id).catch((e: unknown) => {
            setSeasonError(e instanceof Error ? e.message : 'failed to load');
            return null;
          }),
        ]);
        setTeam(teamDetail);
        setSeason(seasonView);
        setRoster(rosterList);
        setEvents(allEvents);
        setPublished(feed);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to load team';
        if (msg.startsWith('404')) setNotFound(true);
        else setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [id],
  );

  useEffect(() => {
    if (allowed) load(token);
  }, [token, allowed, load]);

  // The team's games: GET /events?teamId= (getTeamEvents, 2026-12-30). The filter below is
  // kept as a guard; the server already returns only this team's games.
  const teamEvents = useMemo(
    () => events.filter((e) => e.homeTeamId === id || e.awayTeamId === id),
    [events, id],
  );

  // Finals, newest-first, for the results list + stat + photo sourcing.
  const finals = useMemo(
    () =>
      teamEvents
        .filter((e) => e.status === 'final')
        .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)),
    [teamEvents],
  );

  // Live game (if any) wins the Next-up slot; otherwise the soonest scheduled
  // game THAT HAS NOT KICKED OFF YET.
  //
  // WHY THE TIME BOUND MATTERS MORE HERE THAN ANYWHERE ELSE. This is a
  // SINGLE-SLOT surface, so a stale row does not merely sort high -- it wins.
  // A game's status does not advance on its own, so a covered game nobody filed
  // a result for stays 'scheduled' forever; sorted ascending it is the "soonest"
  // scheduled game this team has, so it took the [0] slot and rendered under a
  // "Next up" kicker while the team's real next game was nowhere on the page.
  //
  // The ASCENDING sort is still right -- soonest-first is what "next" means. It
  // was never the ordering that was wrong, only the absence of a floor under it.
  // A game past its start with no final gets its own card above this one, for a day
  // (awaitingFinal below), so it neither vanishes nor takes this slot. See THE RULE
  // in api.ts.
  const nextUp = useMemo(() => {
    const live = teamEvents.find((e) => e.status === 'live');
    if (live) return live;
    return (
      teamEvents
        .filter(isUpcomingEvent)
        .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0] ?? null
    );
  }, [teamEvents]);

  const awaitingFinal = useMemo(() => teamEvents.filter(isAwaitingFinal), [teamEvents]);

  // Coverage: published articles matched to the team's games via the matchup key
  // (the published feed carries no teamId/eventId). A future GET /content?teamId=
  // would make this exact rather than event-derived. Newest-first is preserved
  // from the feed order.
  const coverage = useMemo(() => {
    if (teamEvents.length === 0) return [] as FeedItem[];
    const keys = new Set(
      teamEvents.map((e) => eventKey(e.homeTeam, e.awayTeam, e.scheduledAt)),
    );
    return published.filter((a) =>
      keys.has(eventKey(a.homeTeam, a.awayTeam, a.eventScheduledAt)),
    );
  }, [teamEvents, published]);

  // Stable id list of the finals we pull photos from, so the photo effect only
  // re-runs when that set actually changes.
  const photoSourceIds = useMemo(
    () => finals.slice(0, PHOTO_SOURCE_GAMES).map((e) => e.id),
    [finals],
  );
  const photoSourceKey = photoSourceIds.join(',');

  // Merge photos across the team's recent finals, capped. Best-effort: a per-game
  // failure is swallowed so one bad game doesn't hide the whole gallery.
  useEffect(() => {
    if (!token || photoSourceIds.length === 0) {
      setPhotos([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const batches = await Promise.all(
        photoSourceIds.map((eventId) =>
          getGamePhotos(token, eventId).catch(() => [] as GamePhoto[]),
        ),
      );
      if (cancelled) return;
      setPhotos(batches.flat().slice(0, PHOTO_TOTAL_CAP));
    })();
    return () => {
      cancelled = true;
    };
    // photoSourceKey stands in for the id array's identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, photoSourceKey]);

  // "Sport · Level · Institution · Conference" for the hero affiliation line.
  // The institution and conference segments link into the school graph; the
  // rest stay plain text (same {label, href?} shape the athlete profile uses).
  const affiliation = useMemo(() => {
    if (!team) return [] as Array<{ label: string; href?: string }>;
    const parts: Array<{ label: string; href?: string }> = [];
    // "Men's basketball" / "Women's basketball" once the heading no longer
    // carries the (M)/(W) the stored name did.
    const sport = titleCase(team.sport);
    parts.push({
      label: team.gender === 'mens' ? `Men's ${sport.toLowerCase()}`
        : team.gender === 'womens' ? `Women's ${sport.toLowerCase()}` : sport,
    });
    if (team.level) parts.push({ label: titleCase(team.level.replace(/_/g, ' ')) });
    if (team.institution) {
      parts.push({
        label: team.institution.name,
        href: `/schools/${team.institution.id}`,
      });
    }
    // Null for pro teams and for imported teams whose row carried no conference.
    // /conferences/[id] needs a session: a logged-out visitor gets the name as
    // plain text (a segment with no href renders as a span, no hover), the same
    // as the school page's conference names.
    if (team.conference) {
      parts.push({
        label: `Conference: ${team.conference.name}`,
        href: token ? `/conferences/${team.conference.id}` : undefined,
      });
    }
    return parts;
  }, [team, token]);

  // A mine-shaped entry for the hero Follow button — identifies this team and
  // enriches the feed carousel when followed.
  const followEntry = useMemo<FollowMineEntry | null>(() => {
    if (!team) return null;
    return {
      targetType: 'team',
      followId: '',
      createdAt: '',
      teamId: id,
      name: team.name,
      sport: team.sport,
      institutionName: team.institution?.name ?? null,
    };
  }, [team, id]);

  if (!allowed) return <AccessDenied />;

  return (
    <main className="feed-home team-page">
      {/* Teams live on Discover, which needs a session; logged out, the section is Games. */}
      <BackLink fallbackHref={token ? '/discover?tab=teams' : '/games'} fallbackLabel={token ? 'teams' : 'games'} />
      {/* The Stats trail (2026-12-30), only while the Stats section is on. */}
      {team && <StatsTrailFor sport={sportOfTeam(team) ?? (nhlTeam ? 'nhl' : null)} team={{ id: team.id, name: teamHeading(team) }} />}

      {loading && <div className="card muted">Loading team…</div>}
      {error && <div className="error">{fanError(error)}</div>}

      {!loading && notFound && (
        <div className="results-empty">
          <p className="results-empty__title">Team not found</p>
          <p className="results-empty__hint">
            This team may have been removed. Head back to the{' '}
            <Link href={token ? '/' : '/games'}>{token ? 'homepage' : 'schedule'}</Link> to browse what&apos;s on.
          </p>
        </div>
      )}

      {!loading && !error && team && (
        <>
          {/* ---- HERO ---- */}
          {/* No team logos exist yet — a branded gradient banner stands in.
              Logo upload is a future enhancement (a media purpose + a column). */}
          <section className="team-hero">
            <div className={`team-banner team-banner--fallback${statsTheme?.own ? ' team-banner--team' : ''}`} style={statsTheme?.own ? themeVars(statsTheme) : undefined}>
              <span className="team-banner__monogram" aria-hidden="true">
                {initialsOf(teamHeading(team))}
              </span>
            </div>
            <div className="team-identity">
              <h1 className="team-name">{teamHeading(team)}</h1>
              {affiliation.length > 0 && (
                <p className="team-affil">
                  {affiliation.map((seg, i) =>
                    seg.href ? (
                      <Link
                        key={i}
                        href={seg.href}
                        className="team-affil__seg team-affil__seg--link"
                      >
                        {seg.label}
                      </Link>
                    ) : (
                      <span key={i} className="team-affil__seg">
                        {seg.label}
                      </span>
                    ),
                  )}
                </p>
              )}
              {/* Massey rates men's college basketball only. */}
              {team.sport === 'basketball' && team.level === 'college' && (team.gender ?? 'mens') === 'mens' && (
                <p className="team-affil">
                  <Link href="/rankings" className="team-affil__seg team-affil__seg--link">College basketball rankings →</Link>
                </p>
              )}
              {/* Social links — present platforms only; hidden when empty. */}
              <SocialLinksRow links={team.socialLinks} />
              {/* Following needs a session, and the count behind the button is a
                  guarded read: signed in only. */}
              {/* Follow and Compare side by side. */}
              <div className="team-actions">
                {token && followEntry && (
                  <FollowButton entry={followEntry} className="team-follow" />
                )}
                {sportOfTeam(team) && <CompareWithLink kind="teams" a={team.id} sport={sportOfTeam(team) === 'nfl' ? 'nfl' : sportOfTeam(team) === 'nhl' ? 'nhl' : undefined} />}
                {sportOfTeam(team) && <MakePictureButton query={{ kind: 'compare_teams', a: team.id }} label="Share" className="stats-linkbtn" />}
              </div>
            </div>
          </section>

          {/* ---- THE SEASON: record, stats, leaders, schedule (team-season.tsx).
              Where it is available it replaces the stat strip and the results
              list below, which counted from a paged schedule read and showed
              zeros for feed teams. ---- */}
          {seasonError && (
            <section className="card team-section">
              <p className="tseason__note">The season could not be loaded. Try again in a minute.</p>
            </section>
          )}
          {/* Advanced stats once: in the summary only when the season section below (its four
              factors) is not shown. */}
          {statsTeam && <StatsTeamSummaryCard data={statsTeam} showAdvanced={!season?.available} />}
          {nflTeam && <NflTeamSection v={nflTeam} />}
          {nhlTeam && <NhlTeamSection v={nhlTeam} />}
          <StatsNewsList team={id} id="team-news" title="News" limit={4} />
          {/* The Play buttons still open on this team's next game (2026-12-30). */}
          <NextGamePlay token={token} teamId={team.id} />
          <TeamSeason view={season} team={teamHeading(team)} recordShownAbove={!!statsTeam?.seasonRecord} />

          {/* ---- STAT STRIP ---- */}
          {/* With the Stats summary above, a tile that would say 0 is dropped, and the strip
              with it when all three would (2026-12-30). Without it, as before. */}
          {/* "Games covered" is gone (2026-12-30): a count of what we hold, not of the team's season. */}
          {!season?.available && token && (coverage.length > 0 || roster.length > 0) && (
          <section className="team-stats">
            {/* Articles and roster come from guarded reads a logged-out visitor
                never makes -- a 0 there would be a claim, not a count. */}
            {token && (
              <>
                {(!statsTeam || coverage.length > 0) && (
                <div className="team-stat">
                  <span className="team-stat__value">{coverage.length}</span>
                  <span className="team-stat__label">Articles</span>
                </div>
                )}
                {(!statsTeam || roster.length > 0) && (
                <div className="team-stat">
                  <span className="team-stat__value">{roster.length}</span>
                  <span className="team-stat__label">On roster</span>
                </div>
                )}
              </>
            )}
          </section>
          )}

          {/* ---- NEXT UP / LIVE, under any game still waiting on its final ---- */}
          {awaitingFinal.map((ev) => (
            <section key={ev.id} className="team-nextup-wrap">
              <NextUpCard event={ev} />
            </section>
          ))}
          {nextUp && (
            <section className="team-nextup-wrap">
              <NextUpCard event={nextUp} />
            </section>
          )}

          {/* ---- RECENT RESULTS ---- */}
          {finals.length > 0 && !season?.available && !nflTeam && !nhlTeam && <RecentResults finals={finals} />}

          {/* ---- ROSTER ---- */}
          {roster.length > 0 && (
            <section className="card team-section">
              <span className="game-kicker">Squad</span>
              <h2 className="team-section__title">Roster</h2>
              <div className="team-roster">
                {roster.map((a) => (
                  <RosterCard key={a.id} athlete={a} />
                ))}
              </div>
            </section>
          )}

          {/* ---- COVERAGE ---- */}
          {coverage.length > 0 && <Coverage articles={coverage} />}

          {/* ---- PHOTOS ---- */}
          <TeamPhotos photos={photos} />

          {/* Nothing to show beyond identity — a gentle empty state. */}
          {finals.length === 0 &&
            !season?.available &&
            !nextUp &&
            awaitingFinal.length === 0 &&
            roster.length === 0 &&
            coverage.length === 0 &&
            photos.length === 0 && (
              <div className="results-empty">
                <p className="results-empty__title">Nothing here yet</p>
                <p className="results-empty__hint">
                  Games, coverage, and roster for this team will appear here as
                  they&apos;re added.
                </p>
              </div>
            )}
        </>
      )}
    </main>
  );
}
