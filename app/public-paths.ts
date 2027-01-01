// ============================================================================
// THE PAGES A LOGGED-OUT VISITOR MAY BE ON (2026-12-15). One list, read by:
//   * auth-context.tsx -- the 401 handler tears a dead session down everywhere,
//     but only sends the visitor to /login from a page NOT on this list;
//   * site-header.tsx  -- which header a logged-out visitor gets;
//   * the browse pages -- which render for `token === null` instead of bouncing.
//
// EXACT SHAPES, NOT PREFIXES, for the reason site-header.tsx always gave: /apply is
// public and /applicants is a staff queue, and /games/[id] is public while a
// /games/[id]/anything added later must not be by accident.
//
// The BROWSE pages read the API's @Public() routes only (sharp-foxx-api
// test/public-routes.test.ts pins that list). Every guarded call on them is
// skipped when there is no token and the section it feeds is left out.
// ============================================================================

const BROWSE: RegExp[] = [
  /^\/$/,                // the public home (home/home-page.tsx)
  /^\/games$/,
  /^\/games\/[^/]+$/,
  /^\/teams\/[^/]+$/,
  /^\/schools\/[^/]+$/,
  /^\/rankings$/,
  /^\/terms$/,
  /^\/(help-build|work-with-us)$/, // the home page's two forms, 2027-01-01, behind NEW_HOME_ENABLED
  /^\/schools$/,         // Find your school (schools/page.tsx), 2027-01-01
  /^\/play$/,            // Play (play/play-page.tsx), open to visitors since 2026-12-27
  /^\/play\/game\/[^/]+$/, // one game explained (play/game/[slug]), 2026-12-30: where a closed tile goes
  /^\/shot(\/[^/]+)?$/,            // Call Your Shot (shot/page.tsx), its links and /shot/today, 2026-12-31, behind CALL_YOUR_SHOT_ENABLED
  /^\/p\/[^/]+$/,        // a private party's link (p/[code]), 2027-01-01, behind GAME_PARTIES_ENABLED: its name and game only
  /^\/survivor$/,        // weekly Survivor (survivor/page.tsx), 2026-12-31, behind SURVIVOR_WEEKLY_ENABLED
  /^\/bracket$/,         // the Playoff Bracket Challenge and Second Chance (bracket/page.tsx), 2027-01-01, behind NFL_BRACKET_ENABLED
  /^\/challenge(\/(standings|rules))?$/, // the Founding Fan Challenge (challenge/), 2027-01-01, behind FOUNDING_FAN_CHALLENGE_ENABLED. Not /challenge/admin
  /^\/leaders$/,         // Nightly Leaders (leaders/page.tsx), 2026-12-29
  /^\/search$/,          // the header search's full results (search/page.tsx), 2026-12-30
  /^\/stats(\/[^/]+)?$/, // the Stats section (stats/), 2026-12-30, behind STATS_HUB_ENABLED
  /^\/stats\/compare\/(players|teams)$/,
  /^\/stats\/nfl\/players\/[^/]+$/, // an NFL player (stats/[sport]/players/[id]), 2026-12-30, behind NFL_STATS_ENABLED
  /^\/stats\/nhl\/players\/[^/]+$/, // an NHL player, the same page, 2026-12-30, behind NHL_STATS_ENABLED; open to search engines
  /^\/s\/[^/]+$/,        // a Share Studio creation (s/[code]), 2026-12-30, behind SHARE_STUDIO_ENABLED
  /^\/share\/new$/,      // Share Studio's making page: a visitor sees what it is and Join free / Log in
  /^\/players\/[^/]+$/,  // a provider player's page, open since 2026-12-29, indexed since 2026-12-30
];

// Ways in, and the pages around them. Logged-out by nature.
const ENTRY: RegExp[] = [
  /^\/login$/,
  /^\/join$/,
  /^\/apply$/,
  /^\/g\/[^/]+$/,
];

export function isBrowsePage(pathname: string | null): boolean {
  return pathname !== null && BROWSE.some((r) => r.test(pathname));
}

export function isPublicPage(pathname: string | null): boolean {
  return pathname !== null && (isBrowsePage(pathname) || ENTRY.some((r) => r.test(pathname)));
}

// Pages on the new design (navy, Inter, Blaze): look.tsx wraps these in .sf-page, and
// the header and shared components take their colours from it. Everything not listed is
// still gold. Add a path here when its page moves over -- and look at the page.
// STAFF PAGES STAY OFF IT even when they sit under a fan address: /arena/call/desk, /compose
// and /grade are why the Arena's games are named one by one and not matched as a prefix.
const NEW_LOOK: RegExp[] = [
  /^\/$/,
  /^\/games$/,
  /^\/games\/[^/]+$/,
  // The ways in: login, sign-up, and the page a scanned QR sign opens.
  /^\/login$/,
  /^\/join$/,
  /^\/apply$/,
  /^\/g\/[^/]+$/,
  /^\/terms$/,
  /^\/(help-build|work-with-us|schools)$/,
  /^\/play(\/who-wins|\/squares(\/game\/[^/]+)?)?$/,
  /^\/play\/game\/[^/]+$/,
  /^\/feed$/,
  /^\/arena$/,
  /^\/shot(\/[^/]+)?$/,
  /^\/survivor$/,
  /^\/bracket$/,
  /^\/challenge(\/(standings|rules))?$/,
  /^\/p\/[^/]+$/,
  /^\/party(\/[^/]+(\/(tv|print))?)?$/,
  /^\/arena\/(oracle|trail|bingo|clash|call|scout)$/,
  /^\/arena\/scout\/[^/]+$/,
  /^\/arena\/square-bingo(\/[^/]+)?$/,
  /^\/contests$/,
  /^\/contests\/[^/]+$/,
  /^\/leaderboard$/,
  /^\/rankings$/,
  /^\/leaders$/,
  /^\/discover$/,
  /^\/profile$/,
  /^\/picks$/,
  /^\/search$/,
  /^\/stats(\/[^/]+)?$/,
  /^\/stats\/compare\/(players|teams)$/,
  /^\/stats\/nfl\/players\/[^/]+$/, // an NFL player (stats/[sport]/players/[id]), 2026-12-30, behind NFL_STATS_ENABLED
  /^\/stats\/nhl\/players\/[^/]+$/, // an NHL player, the same page, 2026-12-30, behind NHL_STATS_ENABLED; open to search engines
  /^\/s\/[^/]+$/,        // Share Studio: a creation's public page and the making page
  /^\/share\/new$/,
  /^\/(teams|schools|players|conferences|athletes|articles)\/[^/]+$/,
  /^\/account\/(notifications|password)$/,
];

export function isNewLookPath(pathname: string | null): boolean {
  return pathname !== null && NEW_LOOK.some((r) => r.test(pathname));
}
