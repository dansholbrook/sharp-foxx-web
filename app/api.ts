// Tiny typed client for the SharpFoxx API. No axios, no react-query -- just
// fetch. Base URL comes from NEXT_PUBLIC_API_BASE (see .env.local) and already
// includes the /api/v1 prefix.

const BASE = process.env.NEXT_PUBLIC_API_BASE ?? 'http://localhost:3000/api/v1';

// ---- Response shapes (mirrors reports.service.ts on the backend) ----

export interface LoginResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: string;
  user: { id: string; displayName: string; roles: string[] };
  // True when the account is on a temporary password and must set a real one
  // before proceeding. Absent on the legacy dev (userId) login path -- callers
  // treat absent as false.
  mustChangePassword?: boolean;
  // True when the account predates the 18+ gate and has never attested. UNLIKE
  // mustChangePassword this NEVER forces a redirect -- it is only a hint that
  // lets the gate prompt open before a doomed call rather than after its 403.
  // The 403 is the authority; absent reads as false (see age-gate.tsx).
  mustAttestAge?: boolean;
}

export interface CommissionsReport {
  perRep: Array<{
    repId: string;
    // Resolved via field_reps -> users on the backend; null if unlinked.
    displayName: string | null;
    total: string;
    bySource: Record<string, string>;
  }>;
  grandTotal: string;
}

export interface RevenueReport {
  byStream: {
    adOrders: string;
    nilContributions: string;
    subscriptionPayments: string;
    retailOrders: string;
  };
  total: string;
}

// Mirrors reports.service.ts `executive()`. Admin only. EVERY money field is a
// dollar string, including the ones sourced from the NIL *_cents integer columns
// -- the backend normalizes both conventions at its output boundary, so nothing
// here needs to know which table a number came from.
//
// Note on streams: nil_fees USED TO BE a stream here -- SharpFoxx's platform
// fee on NIL releases. It is gone: the fee was a deduction from the school's
// money on its way to the athlete rather than a margin, and is now hard zero.
// The remaining note is kept because the same distinction still matters for
// nilTotalReleased, which is gross NIL volume and not
// gross contributions (that money is the school's, not revenue). It is a
// different number from RevenueReport.byStream.nilContributions.
export interface ExecutiveReport {
  kpis: {
    // "Booked" == ad orders not in (draft, canceled) -- the same definition
    // RevenueReport uses, so the two reads reconcile to the penny.
    totalRevenue: string;
    revenueThisMonth: string;
    activeReps: number;
    // Distinct advertisers with >= 1 booked order (not the advertisers row count).
    activeAdvertisers: string | number;
    nilPoolTotalBalance: string;
    // Gross value released to athletes (fee + net), not our fee revenue.
    nilTotalReleased: string;
  };
  // Exactly 12 entries, oldest-first, zero-filled: a month with no revenue is a
  // present zero rather than a gap, so the bar chart can index it directly.
  revenueByMonth: Array<{ month: string; adRevenue: string }>;
  // A list, not an object, so new streams are additive.
  revenueByStream: Array<{ stream: string; total: string; thisMonth: string }>;
  // state is null for orders whose advertiser has no institution -> "Unassigned".
  revenueByState: Array<{ state: string | null; total: string; orderCount: number }>;
  // managerId/managerName are null for the "Unassigned" bucket (reps with no
  // manager). Rows link to /managers/:managerId, which admins can already open.
  revenueByManager: Array<{
    managerId: string | null;
    managerName: string | null;
    repCount: number;
    totalRevenue: string;
    totalCommissions: string;
  }>;
  // pendingObligations > balance is the low-balance early warning.
  nilHealth: Array<{
    institutionId: string;
    name: string;
    balance: string;
    totalContributed: string;
    totalReleased: string;
    pendingObligations: string;
  }>;
}

// Mirrors reports.service.ts `territory()`. Admin sees any territory; a
// regional_manager only their own (else 403). :managerId is the manager's own
// field_reps id -- the same id /managers/:id uses.
export interface TerritoryReport {
  managerId: string;
  kpis: {
    repCount: number;
    activeRepCount: number;
    totalRevenue: string;
    totalCommissions: string;
    gamesCovered: number;
    articlesPublished: number;
  };
  // Includes the manager's own rep row (player-coach), flagged via isManager, so
  // these totals match the Overview strip from ManagerSummary on the same page.
  // Sorted by revenue desc -- stalled reps collect at the bottom.
  perRep: Array<{
    repId: string;
    name: string | null;
    status: string;
    isManager: boolean;
    ordersCount: number;
    revenue: string;
    commissionsEarned: string;
    gamesCovered: number;
    articlesPublished: number;
    thirtyDayRevenue: string;
    // Most recent of: booked order created, game claimed, article authored.
    // null when the rep has done none of the three.
    lastActivityAt: string | null;
  }>;
  // Exactly 6 entries, oldest-first, zero-filled.
  revenueByMonth: Array<{ month: string; adRevenue: string }>;
}

// Mirrors the users table row returned by POST /users (users.service.ts).
export interface User {
  id: string;
  email: string;
  displayName: string;
  status: string;
  phone: string | null;
  createdAt: string;
  updatedAt: string;
}

// Mirrors a field_reps row (field-reps.service.ts). commissionRate is numeric
// in the DB, so it comes back as a string -- keep it a string here.
export interface FieldRep {
  id: string;
  userId: string;
  // From a leftJoin to users on the backend list(); null if the user is
  // unlinked (mirrors the ManagerRoster/CommissionsReport name fields).
  displayName: string | null;
  // Redacted alongside commissionRate -- see the note there.
  email?: string | null;
  kind: 'field_rep' | 'regional_manager';
  status: string;
  managerId: string | null;
  homeMarketId: string | null;
  cohortLabel: string | null;
  // ---- TERMS. OPTIONAL BECAUSE THE SERVER OMITS THEM, not because they are
  // sometimes unset. GET /field-reps redacts per caller: an admin gets these on
  // every row, a regional_manager only on their own roster, and on any other
  // row the KEYS ARE ABSENT from the payload entirely.
  //
  // `?` rather than `| null` is the whole point -- null would mean "this rep has
  // no rate", which is a different and false claim. Absent means "not yours to
  // see". Render the difference; do not collapse it with `?? 0`.
  commissionRate?: string;
  onboardedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// Mirrors reports.service.ts `managerReps()`. displayName/email come from a
// leftJoin so they can be null; totalCommissions is numeric money -> a string.
export interface ManagerRoster {
  managerId: string;
  reps: Array<{
    repId: string;
    displayName: string | null;
    email: string | null;
    totalCommissions: string;
    adOrdersCount: number;
  }>;
}

// Mirrors reports.service.ts `myEarnings()` -- the CALLER's own commission
// earnings, resolved from their field_reps row (reps AND managers have one). All
// money is numeric -> a string; rate is a 4dp decimal string (e.g. "0.1500").
// sourceType is the commission_source enum; status the commission_status enum
// (lifetime totals include 'reversed'). commissions come back newest-first
// (earnedAt desc) -- render in API order. paidAt is null until paid.
export interface MyEarningsReport {
  totals: { pending: string; approved: string; paid: string; lifetime: string };
  commissions: Array<{
    id: string;
    sourceType: 'ad_order' | 'nil_contribution' | 'subscription' | 'retail_order';
    baseAmount: string;
    rate: string;
    amount: string;
    status: 'pending' | 'approved' | 'paid' | 'reversed';
    earnedAt: string;
    paidAt: string | null;
  }>;
}

// Mirrors reports.service.ts `managerSummary()` -- a territory rollup keyed on
// the manager's OWN field_reps id (the roster route's :id). Admin sees any
// territory; a regional_manager only their own (else 403). Money is numeric -> a
// string; recentOrders is capped at 10, newest-first, and stays UNFILTERED so a
// 'canceled'/'draft' order can appear (unlike totalSales, which excludes them).
// businessName/repDisplayName come from left joins, so they can be null.
export interface ManagerSummary {
  repCount: number;
  totalSales: { count: number; amount: string };
  totalCommissions: { pending: string; approved: string; paid: string };
  recentOrders: Array<{
    id: string;
    amount: string;
    status: string;
    createdAt: string;
    businessName: string | null;
    repDisplayName: string | null;
  }>;
}

// Mirrors assignments.service.ts `listMine()` -- the caller's own assignments
// joined to their events. Teams come back as raw UUIDs (no name join) and are
// nullable; scheduledAt/assignedAt are ISO strings (timestamptz, mode 'string').
export interface MyAssignment {
  gameLabel?: GameLabel;
  id: string;
  status: 'assigned' | 'accepted' | 'submitted';
  source: 'assigned' | 'self_claimed';
  notes: string | null;
  assignedBy: string | null;
  assignedAt: string;
  event: {
    id: string;
    sport: string;
    venue: string | null;
    status: 'scheduled' | 'live' | 'final' | 'postponed' | 'canceled';
    scheduledAt: string;
    startTimeTba?: boolean | null;   // a date with no start time (startLabel)
    homeTeamId: string | null;
    awayTeamId: string | null;
    homeTeam: string | null;
    awayTeam: string | null;
    // The school behind each side. An assignment is always a COVERED game and
    // every institution-linked event is one, so this surface sees the stored
    // name's sport suffix by construction. Read through teamLabel.
    // RESOLVER_TICKETS.md E8.
    homeInstitution: string | null;
    awayInstitution: string | null;
  };
}

// Mirrors the bare event_assignments row returned by PATCH /assignments/:id
// (assignments.service.ts `update()`). Note there is NO event join here, unlike
// MyAssignment -- only merge the changed status/notes back into an existing row.
export interface AssignmentRow {
  id: string;
  eventId: string;
  repId: string;
  status: 'assigned' | 'accepted' | 'submitted';
  assignedBy: string | null;
  source: 'assigned' | 'self_claimed';
  notes: string | null;
  assignedAt: string;
}

// Request bodies for the two create calls (mirror the Zod schemas on the API).
export interface CreateUserInput {
  email: string;
  displayName: string;
}

export interface CreateFieldRepInput {
  userId: string;
  kind?: 'field_rep' | 'regional_manager';
  commissionRate?: number;
  cohortLabel?: string;
  managerId?: string;
  homeMarketId?: string;
}

// PATCH body for updating one's own assignment. The backend requires at least
// one field (updateAssignmentSchema.refine), so send only what changed.
export interface UpdateAssignmentInput {
  status?: MyAssignment['status'];
  notes?: string;
}

// The joined event listing returned by GET /events (events.service.ts `list`).
// Keeps every event column but adds homeTeam/awayTeam resolved via two aliased
// joins to `teams`, so those names are nullable (LEFT join / unset FK). sport
// and status are the backend enums; scheduledAt is a timestamptz ISO string.
// Ordered soonest-first by the backend for the Upcoming Games carousel.
// "Women's" or "Men's", and the day's other game (API src/modules/arena/game-pair.ts). Sent only on
// a game that needs the word; absent everywhere else and from an older API.
export interface OtherGame {
  eventId: string; word: "Women's" | "Men's"; scheduledAt: string; startTimeTba: boolean; status: string;
  homeScore: number | null; awayScore: number | null;
  cardsOpen: boolean;       // a new card can be had now
}
export interface GameLabel { word: "Women's" | "Men's"; other: OtherGame | null }

export interface EventListItem {
  gameLabel?: GameLabel;
  id: string;
  externalRef: string | null;
  // WHO produced this event, straight off the events.source column. NULL for a
  // rep-created COVERED game (the full watch experience -- correspondent,
  // stream, photos); a non-null tag ('espn' | 'ncaa' | 'manual') for an ingested
  // FEED game (external scores, contest material for picks only). THE RULE:
  // watch surfaces render source IS NULL, play surfaces render feed rows. Use
  // isCoveredEvent/isFeedEvent below rather than testing the string. May be
  // absent (undefined) on an older deployment whose list projection predates
  // this field -- treated as covered, the same null-safe stance videoUrl takes.
  source: string | null;
  // ONLY on a logged-out response, which withholds `source` (it names the
  // provider): 'covered' or 'feed', the same fact. Read through isFeedGame, never
  // directly -- a signed-in payload does not carry it.
  coverage?: 'covered' | 'feed';
  // ONLY on a logged-out response: true when the game has a pick question open
  // right now. A bare yes/no -- the question itself is a signed-in read. Drives the
  // gated "Join free to play" strip and teaser; absent on a signed-in payload.
  hasOpenPicks?: boolean;
  // ONLY on a logged-out response, and NOT DEPLOYED YET (home page spec,
  // 2026-12-27): whether the game offers a Square Bingo card right now -- the API's
  // cardWindow, 'open' before tip-off or 'halftime-open' -- and the card's league.
  // null when it offers none; absent on an older build.
  bingo?: { window: 'open' | 'halftime-open'; league: SquareBingoLeague } | null;
  // Only when the read asked for include=chips (2026-12-29): the game card's chips --
  // what this fan can play or has played on the game. See GameChips.
  chips?: GameChips | null;
  sport: 'basketball' | 'football' | 'baseball' | 'hockey' | 'soccer' | 'other';
  homeTeamId: string | null;
  awayTeamId: string | null;
  // THE STORED TEAM NAME, RAW: "Augusta University Baseball". Kept raw on the
  // wire on purpose -- see teamLabel below, and the note on OpenPickGame about
  // the one surface that matches on it.
  homeTeam: string | null;
  awayTeam: string | null;
  // The school behind the team. What a card should actually print. NULL
  // wherever the team has no institution, which is most of the schedule (80 of
  // the 91 teams events reference are pro rows with clean names) -- so this is
  // read through teamLabel, never directly.
  homeInstitution: string | null;
  awayInstitution: string | null;
  // 'mens' | 'womens' | 'coed' straight off teams.gender. ON THE WIRE AND
  // DELIBERATELY NOT RENDERED ANYWHERE -- see teamLabel for why, and why it
  // rides along anyway.
  homeGender: string | null;
  awayGender: string | null;
  // Brand colours, six hex digits with no leading '#', straight off teams.
  // THE WHOLE PALETTE PER SIDE, not a resolved pair: which colour a card uses
  // depends on the opponent (Baltimore's orange is right against Detroit's navy
  // and wrong against Cincinnati's red), so the choice is made at render time
  // by teamTreatment in app/card-treatment.ts. Do not paint with these
  // directly -- that is how you ship black-on-near-black or two identical
  // navies. NULL throughout is a supported state meaning "use the sport
  // gradient"; all 15 WNBA teams are NULL because the provider has no colour
  // fields for that league. May be absent (undefined) on an older deployment
  // whose projection predates these fields, which reads as no treatment.
  homePrimaryColor?: string | null;
  homeSecondaryColor?: string | null;
  homeTertiaryColor?: string | null;
  awayPrimaryColor?: string | null;
  awaySecondaryColor?: string | null;
  awayTertiaryColor?: string | null;
  // The team's mark, served from OUR storage (R2), already composed into a full
  // URL by the API. Never a provider URL -- see drizzle/team_logos.sql.
  //
  // NULL IS COMMON AND IS NOT AN ERROR: all 330 cwbb teams have no logo (the
  // provider returns TeamLogoUrl null on every cwbb row), plus any team whose
  // fetch was refused. The card renders its text matchup instead -- see
  // cardLockup in card-treatment.ts for the both-or-neither rule.
  homeLogoUrl?: string | null;
  awayLogoUrl?: string | null;
  marketId: string | null;
  venue: string | null;
  // drizzle/events_neutral_site_time_tba.sql. NULL = the provider did not say.
  //   neutralSite   neither team is at home: the page says "vs", never "at"
  //   startTimeTba  a date with no start time yet: show the date alone (startLabel)
  neutralSite?: boolean | null;
  startTimeTba?: boolean | null;
  status: 'scheduled' | 'live' | 'final' | 'postponed' | 'canceled';
  scheduledAt: string;
  homeScore: number | null;
  awayScore: number | null;
  // Recap/replay link set via PATCH /events/:id/result. Nullable (or absent if a
  // deployment's list select hasn't surfaced it yet) -- the fan-side watch UI is
  // gated on its truthiness, so it simply stays hidden until a URL is present.
  videoUrl: string | null;
  isLocalStream: boolean;
  createdAt: string;
  updatedAt: string;
}

// THE WATCH/PLAY SPLIT, in one place. An event is COVERED -- a SharpFoxx
// broadcast, with a correspondent, a stream, and photos -- exactly when its
// source is null (a rep-created game). Any non-null source ('espn' etc.) is a
// FEED game: ingested external scores that are contest material for picks, never
// a broadcast. Watch surfaces (the /games default, the feed's live/upcoming
// rows, the game page's video experience) render covered; play surfaces (the
// rail's pick bands, the lean feed game page) render feed. Undefined -- the
// field absent on an old payload -- counts as covered: the conservative default
// never hides a real SharpFoxx game behind a missing column.
export function isFeedEvent(source: string | null | undefined): boolean {
  return source != null;
}
export function isCoveredEvent(source: string | null | undefined): boolean {
  return source == null;
}
// The same rule for a whole event row, signed in or not. A logged-out payload has
// no `source` (absent reads as covered above, which would put every feed game in
// the covered layout) and carries `coverage` instead; prefer it when present.
export function isFeedGame(e: { source?: string | null; coverage?: 'covered' | 'feed' }): boolean {
  return e.coverage !== undefined ? e.coverage === 'feed' : isFeedEvent(e.source);
}

// ---------------------------------------------------------------------------
// UPCOMING MEANS THE FUTURE. One rule, one place, because it is the answer to a
// question someone will ask in three months.
//
// THE PROBLEM. A game's status does not advance on its own. A covered game that
// nobody ever filed a result for stays `scheduled` forever -- and every
// "upcoming" filter on this platform used to select on status alone, with no
// time bound. So a game from three weeks ago was still "scheduled", and because
// the backend orders scheduled rows ASCENDING by kickoff
// (events.service.ts, the list() orderBy), it was the SOONEST scheduled game in
// the set and sorted to the very TOP of a list of games that have not happened
// yet. On the team page it did worse than sort first: it WAS the "Next up" card.
//
// THE RULE, for fan-facing surfaces: upcoming = scheduled AND kickoff in the
// future. A past-kickoff scheduled game therefore appears in NEITHER the
// upcoming set nor the results set.
//
// THE DAY AFTER THE START IS ITS OWN STATE (2026-12-17): isAwaitingFinal, below. This
// note used to call the gap deliberate, and it hid real games in progress: a Sidearm
// game has no live status, so it stays 'scheduled' from tip-off until its result is
// entered. Feed, Games, the home page and the team page now list it for 24 hours,
// labelled "No final yet" -- true whether it is being played, finished or never played,
// which is why it does not say "Live" or "Started". After 24 hours the API stops
// listing it (its stranded.ts), and that part is housekeeping.
//
// WHERE THE RULE DOES *NOT* APPLY, and each exclusion is on purpose:
//   * MY GAMES (/my-games) keeps showing these, flagged. Its audience is the
//     correspondent who can actually file the result, so hiding it there would
//     make the problem invisible to the only person who can act on it. Same
//     reason its ASCENDING sort is right where it is wrong here: the most
//     overdue game floats to the top of the person who owes the work.
//   * The game page's "More games" rail is a MIXED rail that deliberately
//     includes finals. It never claims its contents have not happened, so the
//     rule would be answering a question it does not ask.
//   * /games is server-filtered and server-paged, so nothing is dropped in the
//     browser. It asks for scheduled,live and the API's own 24-hour rule does the rest.
//   * The staff pickers (assign-game-form, log-sale-form) still offer these. A
//     past-kickoff game is exactly the one you may need to assign someone to.
// ---------------------------------------------------------------------------

// The narrow shape the two predicates below need. Structural rather than
// EventListItem so the follows feed (FollowFeedEntry) and an assignment's nested
// event satisfy it without a cast -- all three carry these same two fields.
export interface EventTiming {
  status: 'scheduled' | 'live' | 'final' | 'postponed' | 'canceled';
  scheduledAt: string;
  startTimeTba?: boolean | null;   // a date with no start time (startLabel)
}

// Has this game's kickoff passed? THE ONE TIME COMPARISON on the client.
//
// Extracted rather than inlined at each site because two copies of a time
// comparison is how they drift -- one gets a tolerance window, one switches to
// >=, and two surfaces start disagreeing about whether the same game has
// started. An unparseable timestamp reads as NOT kicked off: the conservative
// direction, since it keeps a real game visible instead of silently hiding it.
export function hasKickedOff(scheduledAt: string): boolean {
  const kickoff = new Date(scheduledAt).getTime();
  return !Number.isNaN(kickoff) && kickoff < Date.now();
}

// The fan-facing upcoming test. POSITIVE on 'scheduled' rather than negative on
// final/live, which fixes a second bug the negative form carried: `status !==
// 'final' && status !== 'live'` also let POSTPONED and CANCELED games through,
// so "Upcoming Games" was advertising games that had been called off.
export function isUpcomingEvent(event: EventTiming): boolean {
  return event.status === 'scheduled' && !hasKickedOff(event.scheduledAt);
}

// Past its start, still 'scheduled', and within the API's 24 hours (STRANDED_AFTER_HOURS
// in its stranded.ts; keep the two equal). A time-TBA game has no start to be past.
const AWAITING_FINAL_MS = 24 * 3600_000;
export function isAwaitingFinal(event: EventTiming): boolean {
  return event.status === 'scheduled' && !event.startTimeTba && hasKickedOff(event.scheduledAt)
    && Date.now() - new Date(event.scheduledAt).getTime() < AWAITING_FINAL_MS;
}

// An event status as a human label. Every caller used to hand-capitalize the one
// status it cared about (`status === 'final' ? 'Final' : status`) and let the
// other four fall through raw, so a column could show a capitalized "Final"
// beside a lowercase "canceled". The shared .pill happens to uppercase its
// contents, which hid that in some places and not others -- so the fix is the
// STRING, here, once, rather than a CSS rule per surface.
export function eventStatusLabel(status: EventListItem['status']): string {
  switch (status) {
    case 'scheduled':
      return 'Scheduled';
    case 'live':
      return 'Live';
    case 'final':
      return 'Final';
    case 'postponed':
      return 'Postponed';
    case 'canceled':
      return 'Canceled';
    default:
      return status;
  }
}

// PATCH /events/:id/result body (mirrors updateResultSchema in events.service.ts).
// Every field is optional but the backend requires at least one (empty body ->
// 400); scores are non-negative ints and videoUrl must be an http(s) URL. Send
// only the fields the rep actually filled in.
export interface UpdateEventResultInput {
  homeScore?: number;
  awayScore?: number;
  videoUrl?: string;
  status?: EventListItem['status'];
  // Score by half (and overtime). Mirrors the API's reportResultSchema.
  periodScores?: Array<{ period: number; home: number; away: number }>;
}

// The bare events row returned by PATCH /events/:id/result (`.returning()`) --
// NOT the joined EventListItem, so it carries no homeTeam/awayTeam names. Only
// the result fields the UI reads back after a save are typed here.
export interface EventResult {
  id: string;
  status: EventListItem['status'];
  homeScore: number | null;
  awayScore: number | null;
  videoUrl: string | null;
}

// Mirrors a content_items row (content.service.ts / schema.ts). Returned by
// POST /content/generate, which AI-drafts a recap and stores it as a DRAFT
// attached to the event -- it never auto-publishes, so status comes back
// 'draft'. body is an HTML string (rendered at the display boundary).
export interface ContentItem {
  id: string;
  kind: 'blog' | 'podcast' | 'video' | 'athlete_profile';
  // The editorial flow adds 'submitted' between draft and published: an author
  // submits a draft for review; a manager publishes it or returns it to draft.
  status: 'draft' | 'submitted' | 'published' | 'archived';
  authorUserId: string | null;
  title: string;
  slug: string | null;
  body: string | null;
  mediaUrl: string | null;
  // Send-back feedback: a manager's optional note set when returning a submitted
  // item to draft, cleared on the next submit. Null on the happy path. Present on
  // the bare content_items row (GET /content/:id, submit/return/publish), but NOT
  // in the flattened list projection (getEventContent) -- see EventContentItem.
  reviewNote: string | null;
  institutionId: string | null;
  teamId: string | null;
  athleteId: string | null;
  eventId: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// The published-content read model returned by GET /content?status=published
// (content.service.ts). Unlike the bare ContentItem row this flattens joins for
// display: author is a display-name string (not a UUID) and the event fields
// come from a left join, so they're nullable. body is a non-null HTML string
// here since only published items with a body are listed.
export interface FeedItem {
  id: string;
  kind: ContentItem['kind'];
  title: string;
  body: string;
  slug: string | null;
  publishedAt: string;
  author: string;
  eventSport: string | null;
  eventScheduledAt: string | null;
  homeTeam: string | null;
  awayTeam: string | null;
}

// The joined listing row returned by GET /content (content.service.ts
// `listContent`), e.g. GET /content?eventId=<uuid>. NOT a bare content_items
// row: it flattens joins (author display name, event/team context) and drops
// the FK columns, so it is intentionally distinct from ContentItem. status can
// also be 'archived' here (the backend enum has it). Only the fields the editor
// needs (id/status/title/body/publishedAt) overlap with ContentItem, which is
// why the editable draft state below is typed as the union of the two.
export interface EventContentItem {
  id: string;
  kind: ContentItem['kind'];
  status: 'draft' | 'submitted' | 'published' | 'archived';
  title: string;
  slug: string | null;
  body: string | null;
  mediaUrl: string | null;
  publishedAt: string | null;
  createdAt: string;
  author: string | null;
  eventId: string | null;
  eventSport: string | null;
  eventScheduledAt: string | null;
  homeTeam: string | null;
  awayTeam: string | null;
  // NOT in the list projection (listContent omits it) -- optional so the editor
  // can read draft.reviewNote off either shape. Fetch the bare row via
  // getContentItem to actually populate it.
  reviewNote?: string | null;
}

// A row in the editorial review queue (content.service.ts `reviewQueue`),
// returned by GET /content/review-queue. Submitted items awaiting a decision,
// newest-created first. Like the reader feed it flattens joins (author display
// name, event/team context) so a card renders without follow-up lookups. status
// is always 'submitted' here; body is the HTML to preview, reviewNote is any
// prior send-back note (usually null on a fresh submission).
export interface ReviewQueueItem {
  id: string;
  kind: ContentItem['kind'];
  status: 'submitted';
  title: string;
  slug: string | null;
  body: string | null;
  mediaUrl: string | null;
  reviewNote: string | null;
  createdAt: string;
  author: string | null;
  eventId: string | null;
  eventSport: string | null;
  eventScheduledAt: string | null;
  homeTeam: string | null;
  awayTeam: string | null;
}

// POST /content/:id/return body (mirrors returnContentSchema). The note is the
// optional send-back feedback stored on review_note and shown to the author.
export interface ReturnContentInput {
  note?: string;
}

// Request body for POST /content/generate (mirrors generateArticleSchema). The
// AI rewrites sourceText (the rep's notes) into a recap for the given event.
export interface GenerateArticleInput {
  eventId: string;
  authorId: string;
  sourceText: string;
}

// PATCH body for editing a draft's title/body (mirrors updateContentSchema).
// The backend requires at least one field, so send only what changed.
export interface UpdateContentInput {
  title?: string;
  body?: string;
}

// The bare teams row returned by POST /teams (the inline "new team" creator in
// the Add Game form). level is the backend enum ('pro' | 'college' |
// 'high_school'); league is nullable (optional on create). Reading a list of
// teams goes through searchTeams -> TeamSearchResult, which is richer.
// The bare teams row POST /teams returns (`.returning()`, so it's the whole
// row). isActive and institutionId are read by the Add Game form: a team
// created under a school we don't cover yet comes back is_active FALSE, which
// is expected and has to be explained rather than treated as a failure.
export interface Team {
  id: string;
  name: string;
  sport: string;
  level: string;
  league: string | null;
  isActive: boolean;
  institutionId: string | null;
}

// POST /teams body (mirrors createTeamSchema). A duplicate name comes back
// 409 -> surfaced as "409 <message>" by the client. The clash is scoped to
// (institution, sport, name) -- two schools may each field a "Tigers", but one
// school may not field two.
//
// institutionId is what stops an inline-created team being orphaned from its
// school forever. Optional on the wire because a pro team genuinely has none;
// see add-game-form.tsx for why this form still insists on one in practice.
// An unknown id comes back 404.
export interface CreateTeamInput {
  name: string;
  sport: string;
  level: 'pro' | 'college' | 'high_school';
  league?: string;
  institutionId?: string;
}

// POST /events body (mirrors createEventSchema). scheduledAt is an ISO datetime
// string; team ids/venue/isLocalStream/status are all optional. Send only the
// fields the Add Game form actually filled in.
export interface CreateEventInput {
  sport: string;
  scheduledAt: string;
  startTimeTba?: boolean | null;   // a date with no start time (startLabel)
  venue?: string;
  homeTeamId?: string;
  awayTeamId?: string;
  isLocalStream?: boolean;
  status?: EventListItem['status'];
}

// The bare events row returned by POST /events (`.returning()`) -- NOT the
// joined EventListItem, so it carries no homeTeam/awayTeam names. Only the
// fields the Add Game flow reads back (id, to self-claim) are relied on.
export interface CreatedEvent {
  id: string;
  sport: EventListItem['sport'];
  scheduledAt: string;
  startTimeTba?: boolean | null;   // a date with no start time (startLabel)
  venue: string | null;
  homeTeamId: string | null;
  awayTeamId: string | null;
  status: EventListItem['status'];
  isLocalStream: boolean;
}

// POST /assignments body. A manager (regional_manager/admin) may pass repId to
// assign that rep to the game; omitting repId self-claims for the caller's own
// rep row (managers have rep rows, so an omitted repId is a manager self-claim).
// notes is optional. Returns the bare event_assignments row (no event join),
// same shape as PATCH.
export interface CreateAssignmentInput {
  eventId: string;
  repId?: string;
  notes?: string;
}

// An advertiser row as returned by GET /advertisers. marketId/managedByRep come
// from nullable columns (an advertiser need not be tied to a market or a
// managing rep), so keep them nullable. Only id/businessName are read by the UI
// (the businessName is joined client-side onto ad orders, which carry only the
// advertiserId).
export interface Advertiser {
  id: string;
  businessName: string;
  marketId: string | null;
  managedByRep: string | null;
}

// POST /advertisers body. marketId is optional; a duplicate businessName comes
// back 409 -> "409 <message>", shown inline by the Log a Sale form.
export interface CreateAdvertiserInput {
  businessName: string;
  marketId?: string;
}

// An ad_packages row as returned by GET /ad-packages (active only). price is
// numeric money -> a string; durationDays/impressions are ints. Selecting a
// package in the Log a Sale form pre-fills the (editable) order amount from price
// and, with a start date, computes endsOn from durationDays.
export interface AdPackage {
  id: string;
  name: string;
  price: string;
  durationDays: number;
  impressions: number;
  isActive: boolean;
}

// An ad_orders row as returned by GET /ad-orders/mine and GET /ad-orders?repId=,
// and by POST /ad-orders. amount is numeric money -> a string; startsOn/endsOn
// are nullable date strings. advertiserId is a bare UUID here (no name join), so
// the UI resolves the businessName from GET /advertisers and joins by id.
export interface AdOrder {
  id: string;
  advertiserId: string;
  packageId: string | null;
  amount: string;
  status: string;
  startsOn: string | null;
  endsOn: string | null;
  createdAt: string;
}

// POST /ad-orders body. The backend creates the order AND its commission
// atomically; a field_rep's sale is always credited to themselves (enforced
// server-side), so no repId is sent. Send status "active". amount is required and
// must be > 0; packageId/startsOn/endsOn are optional.
export interface CreateAdOrderInput {
  advertiserId: string;
  packageId?: string;
  amount: number;
  status: string;
  startsOn?: string;
  endsOn?: string;
}

// A game sponsorship as returned by GET /sponsorships?eventId= and POST
// /sponsorships. businessName/advertiserId are resolved server-side from the
// linked ad order's advertiser, so the "Presented by" strip needs no extra
// join. eventId + adOrderId are the two sides of the link. The eventId lookup
// returns this row or null (a game with no presenting sponsor).
export interface Sponsorship {
  id: string;
  eventId: string;
  adOrderId: string;
  advertiserId: string;
  businessName: string;
}

// POST /sponsorships body. Links an existing ad order to an event. A rep may
// only pass their own orders (enforced server-side); a game that already has a
// sponsor comes back 409 -> "409 This game already has a presenting sponsor".
export interface CreateSponsorshipInput {
  eventId: string;
  adOrderId: string;
}

// Flatten a Nest error body's `message` (string or string[]) to one line.
function messageFrom(body: unknown, fallback: string): string {
  const m = (body as { message?: unknown } | null)?.message;
  if (Array.isArray(m)) return m.join(', ');
  if (typeof m === 'string' && m) return m;
  return fallback;
}

// Pull a useful message out of a Nest error body ({ message, statusCode }).
async function toError(res: Response): Promise<Error> {
  let detail = res.statusText;
  try {
    detail = messageFrom(await res.json(), res.statusText);
  } catch {
    /* non-JSON body -- fall back to statusText */
  }
  return new Error(`${res.status} ${detail}`);
}

// ---- The 18+ eligibility gate ----
//
// Mirrors AGE_GATE_TERMS in sharp-foxx-api/src/common/age-gate.ts. The backend
// ships this object inside the 403 it refuses a gated call with, and again in
// the attest-age response, precisely so the sentence the fan affirms is never
// duplicated on this side. RENDER `text` FROM THE PAYLOAD, NEVER A LITERAL.
export interface AgeAttestationTerms {
  minAge: number;
  version: string;
  text: string;
}

// THE AGE-GATE ANSWER -- what app/age-gate-field.tsx reports and what every door
// (signup, attest-age, /join/start) sends. Mirrors ageGateAnswerSchema in
// sharp-foxx-api/src/common/age-gate.ts. One variant today; a date-of-birth
// variant would be added here and in that one component, if counsel says so.
export type AgeGateAnswer = { kind: 'checkbox'; checked: true; version: string };

// The one exception to "never a literal", and it is deliberately confined here.
//
// /join is PUBLIC and pre-auth, and both of the backend's copies of the sentence
// sit behind a Bearer token, so the signup checkbox has nothing to render until
// GET /auth/age-gate (asked for, not yet shipped) exists. This is the INITIAL
// VALUE only: getAgeGateTerms() overwrites it the moment the endpoint answers,
// so /join renders instantly today and self-corrects the day it lands.
//
// SOURCE OF TRUTH IS sharp-foxx-api/src/common/age-gate.ts. If AGE_GATE_TEXT or
// AGE_GATE_VERSION changes there, this must change in the same breath or the
// version key stored against a signup is a lie. Delete this constant outright
// once the endpoint is live -- it is scaffolding, not a contract.
export const AGE_GATE_FALLBACK_TERMS: AgeAttestationTerms = {
  minAge: 18,
  version: 'age-gate-v1',
  text: 'I am 18 years of age or older.',
};

// The refusal code on the gate's 403. We route on THIS, never on the message --
// a role failure and an un-attested fan are both 403s and must not be confused.
const AGE_GATE_ERROR_CODE = 'AGE_ATTESTATION_REQUIRED';

// Thrown by toAuthError when a gated endpoint refuses for want of an
// attestation, so all eight of them surface one `instanceof`-detectable type
// instead of a message string every caller would have to regex. Carries the
// server's wording so the prompt renders from it.
export class AgeAttestationRequiredError extends Error {
  attestation: AgeAttestationTerms;
  constructor(attestation: AgeAttestationTerms, message: string) {
    super(message);
    this.name = 'AgeAttestationRequiredError';
    this.attestation = attestation;
  }
}

// ---- The conflict-of-interest gate: covering a game bars playing it ----
//
// A correspondent assigned to an event cannot hold a position on it. The backend
// enforces this on all EIGHT write surfaces (403, code COVERING_THIS_GAME) and
// ADVISES on the reads that lead to them, so the refusal arrives before the tap
// rather than after it. This is the same two-layer shape the 18+ gate uses, with
// one difference that decides everything about how it renders:
//
//   AN ATTESTATION IS SOMETHING THE FAN CAN RESOLVE. THIS IS NOT. There is no
//   affirm-and-retry here and there must never be one -- the resolution is
//   "don't cover the game", which is their job, not a dialog. So this advisory
//   is never a modal and never a prompt: the card renders in place, greyed, with
//   the reason on it, and the fan moves on.
//
// TONE, AND IT IS LOAD-BEARING. This goes to someone being PAID to attend that
// game. The server's sentence reads as a fact about their assignment, not an
// accusation -- and the advisory is rendered in `.notice` (gold: nothing went
// wrong) rather than `.error` (red). The 403 backstop below is the one case that
// DOES take `.error`, because there something did fail: they were assigned to
// the game between the read and the tap, and the action they took did not land.
//
// THE MESSAGE IS SERVER-OWNED. Render `message` verbatim; never write a local
// sentence for this and never pattern-match on one. `reason` is what a surface
// branches on, so the copy can change without a deploy.
//
// BOTH OF THE BACKEND'S TWO SHAPES ARE LISTED, and the second one is not
// hypothetical: `covering_a_slate_game` is what every multi-game surface sends
// -- the contest detail read, the parlay board, and now the pick sheet, whose
// slates run to 50 games. This union said only 'covering_this_game' while the
// wire had been sending the other value for as long as those surfaces have
// existed. Nothing broke, because nothing branches on `reason` yet and the
// `message` that rides alongside it is already the slate wording. It was still
// a type describing a payload it had never seen.
//
// The distinction, when a surface does come to branch: "this game" is a
// single-event refusal, "a game on this slate" means the refusal is about one
// of many and the fan needs `eventIds` to know which.
export type EntryRefusalReason = 'covering_this_game' | 'covering_a_slate_game';

// A discriminated union on `allowed`, so `message` is UNREACHABLE on the normal
// case -- a surface physically cannot render an empty advisory box on a fan who
// is free to play. Every entry-surface read carries one.
export type EntryAdvisory =
  | { allowed: true }
  | {
      allowed: false;
      reason: EntryRefusalReason;
      message: string;
      // The events the refusal is about. Load-bearing ONLY on the parlay board,
      // where a slate references many games and the refusal is per-leg; every
      // other surface is single-event and reads the message alone.
      eventIds: string[];
    };

// The refusing branch, named so components can type a prop with it rather than
// re-deriving the Extract at every surface.
export type EntryRefusal = Extract<EntryAdvisory, { allowed: false }>;

// The narrowing helper, so no surface writes `entry.allowed === false` inline and
// none of them re-derive the union. Returns the refusing branch or null.
//
// ----------------------------------------------------------------------------
// THIS TOOK A `| undefined` AND RETURNED null FOR IT, AND THAT COST US A WEEK.
//
// `PickSheet.entry` and `SurvivorPicks.entry` were declared NON-OPTIONAL, the
// server never sent either one, and this helper read absent as "nothing to
// say". Two `<EntryAdvisoryNotice>` render sites sat dead on the contest pick
// sheet and the survivor board with no error, no warning and nothing on screen.
// A field that never arrives was indistinguishable from a caller who is free to
// play, and silence is the failure mode this gate keeps hitting.
//
// The old comment's forward-compat argument was real — an older API would crash
// a surface rather than merely under-advise — but it loses to the above, and it
// was solving the wrong problem anyway. THE HELPER WAS CONFLATING TWO DIFFERENT
// ABSENCES:
//
//   1. "The payload hasn't loaded yet."  Legitimate, transient, happens on
//      every mount. The squares board hits it on every single page view: it
//      computes the refusal above its `if (!grid) return null` guard (hooks
//      ordering), so `grid?.entry` is genuinely undefined for a beat.
//   2. "The payload loaded and the field wasn't in it."  A defect. Always.
//
// Both arrived here as `undefined` because callers flattened them with `?.`, so
// no check inside this function could ever have told them apart. That is why
// the parameter is now REQUIRED rather than merely warned about: case 1 belongs
// to the caller, which is the only place that knows whether its container has
// loaded (see squares-board.tsx, which now guards `grid` instead of `grid.entry`).
// What reaches this function is case 2 and only case 2 — so it can be loud.
//
// LOUD IN DEVELOPMENT, NOT IN PRODUCTION, and the asymmetry is the whole design:
//
//   * DEV THROWS. Every call site runs during render, so this hits the Next
//     error overlay the first time anyone opens the surface — which is both
//     unmissable and exactly when the fix is cheap. A console error would not
//     have been: it is ignorable, and being ignorable is how we got here.
//
//   * PRODUCTION DOES NOT THROW. There is no error.tsx anywhere in this app, so
//     a throw here takes the whole route down — for every fan, not just the
//     handful of correspondents the advisory is even about. A missing advisory
//     degrades one notice; the 403 backstop still refuses the tap, which is the
//     entire point of having two layers rather than trusting either alone.
//     Trading a silent minor degradation for a loud total outage is the wrong
//     direction, so prod logs once per surface and returns null.
//
// `surface` is REQUIRED for the prod half. Stacks are minified there, so an
// unlabelled console error names nothing and gets triaged as noise; with the
// label it names the endpoint to go look at.
// ----------------------------------------------------------------------------

// Deduped per surface: several of these boards poll (squares and the parlay
// board every 30s, the game predictions board every 5s while live), and an
// undeduped log would bury the first occurrence under hundreds of copies inside
// a minute.
const reportedMissingAdvisory = new Set<string>();

function missingAdvisory(surface: string, detail: string): null {
  const message =
    `Entry advisory missing or malformed on ${surface}: ${detail}. ` +
    'The server owns this field and every entry-surface read carries one — ' +
    'see src/common/covering.ts. The surface is rendering as if the caller may ' +
    'play; only the 403 backstop is left.';
  if (process.env.NODE_ENV !== 'production') throw new Error(message);
  if (!reportedMissingAdvisory.has(surface)) {
    reportedMissingAdvisory.add(surface);
    console.error(message);
  }
  return null;
}

export function entryRefusal(
  entry: EntryAdvisory,
  // Where to go look when this is wrong. Name the READ, not the component —
  // the fix is always on the server side of that endpoint.
  surface: string,
): EntryRefusal | null {
  // The cast is the point: the type says this cannot happen and the wire has
  // already disagreed twice. TypeScript cannot see a payload.
  if ((entry as EntryAdvisory | undefined) == null) {
    return missingAdvisory(surface, 'the field was absent from the payload');
  }
  if (typeof entry.allowed !== 'boolean') {
    return missingAdvisory(surface, 'the field carried no `allowed` boolean');
  }
  if (entry.allowed) return null;
  // A refusal whose message is empty renders an empty gold box, which is the
  // same silence in a different costume — catch it here rather than on screen.
  if (typeof entry.message !== 'string' || entry.message.trim() === '') {
    return missingAdvisory(surface, 'the refusal carried no message to render');
  }
  return entry;
}

// The refusal code on the conflict gate's 403. Routed on like the age gate's --
// a role failure, an un-attested fan and a covering correspondent are all 403s
// and must never be confused for one another.
const COVERING_ERROR_CODE = 'COVERING_THIS_GAME';

// Thrown by toAuthError when a write is refused because the caller covers the
// game. THE BACKSTOP, NOT THE MAIN PATH: the seven advisory reads mean a fan
// should almost never reach it. It exists for the race -- assigned between the
// read and the tap -- and so that no call site regex-matches a message to find
// out what happened. Carries the server's copy as the message.
export class CoveringThisGameError extends Error {
  eventIds: string[];
  constructor(message: string, eventIds: string[]) {
    super(message);
    this.name = 'CoveringThisGameError';
    this.eventIds = eventIds;
  }
}

// ---- Central 401 handling ----
//
// JWTs expire (1h). A token that's restored-but-expired, or simply invalidated
// mid-session, first shows up as a 401 on an authed call. Rather than have every
// caller re-check for that, the auth layer registers ONE handler here (see
// auth-context.tsx) that tears the session down (clear storage + state) and
// bounces to login. toAuthError() invokes it before surfacing the error, so the
// teardown happens in exactly one place.
type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler;
}

// Like toError, but for AUTHED calls: a 401 here means an expired/invalid token,
// so fire the central teardown first. Deliberately NOT used by the public calls
// (login/apply) or by changePassword -- there a 401 is a bad credential / wrong
// current password, not an expired session, and must not sign the user out.
//
// `sentToken` -- did THIS request carry a credential? A 401 on one that did means
// the session is dead, so it is torn down. A 401 on one that did NOT (a logged-out
// visitor on a public page whose call reached a guarded route) is no session to tear
// down and must never bounce the visitor anywhere: it surfaces as an ordinary error.
async function toAuthError(res: Response, sentToken = true): Promise<Error> {
  if (res.status === 401 && sentToken) onUnauthorized?.();
  // The 18+ gate is the ONE 403 that isn't a dead end -- it names a thing the
  // fan can resolve in place. Read the body here (once -- a Response body can
  // only be consumed one time, so this branch can't delegate to toError) and
  // hand back the typed error every gated call site routes on.
  if (res.status === 403) {
    const body = await res.json().catch(() => null);
    const detail = messageFrom(body, res.statusText);
    const code = (body as { code?: string } | null)?.code;
    if (code === AGE_GATE_ERROR_CODE) {
      const terms = (body as { attestation?: AgeAttestationTerms }).attestation;
      return new AgeAttestationRequiredError(terms ?? AGE_GATE_FALLBACK_TERMS, detail);
    }
    // The conflict gate. NOTE WHAT IS NOT PREFIXED: this one keeps the server's
    // sentence bare, with no "403 " in front of it, because every call site
    // renders err.message straight into its inline slot and a status code on a
    // sentence about someone's job assignment reads as a system fault. The type
    // carries the fact that it was a 403; the string doesn't have to.
    if (code === COVERING_ERROR_CODE) {
      const ids = (body as { eventIds?: unknown }).eventIds;
      return new CoveringThisGameError(
        detail,
        Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [],
      );
    }
    // Any other 403 keeps the exact "<status> <message>" string it had before.
    return new Error(`403 ${detail}`);
  }
  // attest-age's contract refusal (the wording changed under the fan) is a 400
  // with the same code and the current terms: the same typed error, so the prompt
  // re-renders the new words.
  if (res.status === 400 || res.status === 429) {
    const body = await res.json().catch(() => null);
    const code = (body as { code?: string } | null)?.code;
    const terms = (body as { attestation?: AgeAttestationTerms } | null)?.attestation;
    if (code === AGE_GATE_ERROR_CODE && terms) return new AgeAttestationRequiredError(terms, messageFrom(body, res.statusText));
    // The email-code refusals (POST /join/me/*): typed, with the server's sentence.
    if (code === 'CODE_INVALID') return new CodeInvalidError(body);
    if (code === 'CODE_RATE_LIMITED') return new CodeRateLimitedError(body);
    return new Error(`${res.status} ${messageFrom(body, res.statusText)}`);
  }
  return toError(res);
}

// The affirmation sentence for a page with no token to spend -- i.e. /join.
// PUBLIC, no Bearer header. Returns the same frozen constant the 403 carries.
//
// Best-effort by construction: the caller seeds its state with
// AGE_GATE_FALLBACK_TERMS and lets this overwrite it, so a 404 (the endpoint
// hasn't shipped) or a network failure leaves the signup checkbox readable
// rather than blank.
export async function getAgeGateTerms(): Promise<AgeAttestationTerms> {
  const res = await fetch(`${BASE}/auth/age-gate`);
  if (!res.ok) throw await toError(res);
  return res.json();
}

// POST /auth/attest-age -- the 18+ affirmation for an account that predates the
// gate. Returns the SAME envelope as login (token + user + both must-flags),
// plus the record and the terms, so the caller swaps the session with a plain
// setSession(res) and nothing else.
//
// IDEMPOTENT server-side, and the first attestation is the one kept, so a retry
// after a flaky response is safe. The new token carries att:true; the backend's
// AgeGateGuard also falls back to reading the record, so even a lost response
// leaves the fan playable on their OLD token -- the swap is an optimization,
// not a correctness requirement.
export interface AttestAgeResponse extends LoginResponse {
  attestedAt: string | null;
  attestation: AgeAttestationTerms;
}

export const attestAge = (token: string, ageGate: AgeGateAnswer) =>
  authPost<AttestAgeResponse>('/auth/attest-age', token, { ageGate });

// Real sign-in: email + password. The backend returns the usual token/user
// payload plus mustChangePassword (true when the account is still on a temp
// password). A bad credential comes back 401 -> "401 <message>", surfaced
// verbatim by the login form.
export async function login(
  email: string,
  password: string,
): Promise<LoginResponse> {
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw await toError(res);
  return res.json();
}

// Legacy dev sign-in: the same /auth/login endpoint still accepts a bare userId
// (a dev flag on the backend mints a token from it) for test users not yet
// migrated to a password. No mustChangePassword comes back on this path, so the
// caller treats it as false.
export async function devLogin(userId: string): Promise<LoginResponse> {
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  if (!res.ok) throw await toError(res);
  return res.json();
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

// Set a new password (Bearer auth). currentPassword is required whenever the
// account has any password set (including a temp). The backend enforces
// newPassword >= 10; a wrong current password comes back 401 and a weak/invalid
// new one 400 -- both surface as "<status> <message>". The success body isn't
// read (may be 200+json or 204), so this resolves to void.
export async function changePassword(
  token: string,
  input: ChangePasswordInput,
): Promise<void> {
  const res = await fetch(`${BASE}/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw await toError(res);
}

// ---- Public fan self-signup (the /join front door) ----

// POST /auth/signup body (mirrors signupSchema on the backend). password must be
// >= 8 chars and displayName 2..40; referralCode is the optional /join?ref=CODE
// attribution, best-effort server-side (a bad code never blocks the signup).
export interface SignupInput {
  email: string;
  password: string;
  displayName: string;
  referralCode?: string;
  // The first tracked code this browser used (track.ts).
  sourceCode?: string;
  // The member's invite link this browser opened (track.ts).
  inviteCode?: string;
  // The home page button that led here (home/new/links.ts). The API drops one it doesn't know.
  signupButton?: string;
  // The 18+ gate at the door: the AgeGateField's answer. REQUIRED -- the
  // backend refuses an absent or unchecked answer (fieldErrors.ageGate) and a
  // stale wording version (code AGE_ATTESTATION_REQUIRED, with the current terms).
  ageGate: AgeGateAnswer;
}

// The zod flatten() shape the signup route returns on a 400, same contract as
// ApplyValidationError -- signup() throws this so the /join form can render
// per-field messages against email/password/displayName inputs.
export class SignupValidationError extends Error {
  fieldErrors: Record<string, string[]>;
  formErrors: string[];
  constructor(fieldErrors: Record<string, string[]>, formErrors: string[]) {
    super(formErrors[0] ?? 'Please fix the highlighted fields.');
    this.name = 'SignupValidationError';
    this.fieldErrors = fieldErrors;
    this.formErrors = formErrors;
  }
}

// PUBLIC self-signup -- no token. Returns the SAME payload as login()
// (mustChangePassword is always false here), so the /join page auto-logs-in off
// the response with no second round-trip. A 400 (zod) throws
// SignupValidationError with per-field messages; a 409 (email already has an
// account) throws the shared "409 <message>" Error the form turns into a login
// nudge.
// SIGNUP_ENABLED off on the API (the default): POST /auth/signup answers 503
// SIGNUP_DISABLED. Its own type so the form says "closed", not "something broke".
export const SIGNUP_DISABLED_CODE = 'SIGNUP_DISABLED';
export class SignupClosedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SignupClosedError';
  }
}

// GET /auth/signup-status -- PUBLIC. Is sign-up open on this API? Callers treat a
// failure as CLOSED: offering a form that then refuses is worse than not offering it.
// invites: FOUNDING_FANS_ENABLED is on.
export async function getSignupStatus(): Promise<{ enabled: boolean; invites?: true }> {
  const res = await fetch(`${BASE}/auth/signup-status`);
  if (!res.ok) throw await toError(res);
  return res.json();
}

export async function signup(input: SignupInput): Promise<LoginResponse> {
  const res = await fetch(`${BASE}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (res.ok) return res.json();
  if (res.status === 503) {
    const body = await res.json().catch(() => null);
    if (body && body.code === SIGNUP_DISABLED_CODE) {
      throw new SignupClosedError(body.message ?? 'Sign-ups are closed right now.');
    }
    throw new Error(`503 ${messageFrom(body, res.statusText)}`);
  }
  if (res.status === 400) {
    const body = await res.json().catch(() => null);
    if (body && (body.fieldErrors || body.formErrors)) {
      throw new SignupValidationError(body.fieldErrors ?? {}, body.formErrors ?? []);
    }
    // The contract refused the answer (the wording changed under the fan): hand
    // back the CURRENT terms so the page re-renders them and asks again.
    if (body && body.code === AGE_GATE_ERROR_CODE && body.attestation) {
      throw new AgeAttestationRequiredError(body.attestation, body.message ?? 'Please confirm again.');
    }
  }
  throw await toError(res);
}

// THE READ TRANSPORT. `token` may be null ONLY for the reads the API serves to a
// logged-out caller (@Public() there; the functions typed `token: string | null`
// here). No token -> no Authorization header at all: "Bearer null" is a bad
// credential, which the API answers 401 even on a public route.
const authHeaders = (token: string | null): Record<string, string> =>
  token ? { Authorization: `Bearer ${token}` } : {};

async function authGet<T>(path: string, token: string | null): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { headers: authHeaders(token) });
  if (!res.ok) throw await toAuthError(res, token !== null);
  return res.json();
}

// Like authGet, but a 404 resolves to null instead of throwing. For reads where
// "no such record" is a real answer the UI renders as a STATE rather than an
// error -- see getFanPointsSummary, where a 404 means "this fan has never
// picked", which is a thing to say, not a failure to report. Every other status
// still throws, and 401 still fires the central teardown.
async function authGetOrNull<T>(path: string, token: string): Promise<T | null> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw await toAuthError(res);
  return res.json();
}

async function authPost<T>(path: string, token: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await toAuthError(res);
  return res.json();
}

async function authPatch<T>(path: string, token: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await toAuthError(res);
  return res.json();
}

async function authPut<T>(path: string, token: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await toAuthError(res);
  return res.json();
}

// DELETE returns 204 (no body), so there's nothing to parse -- resolve to void.
async function authDelete(path: string, token: string): Promise<void> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw await toAuthError(res);
}

// DELETE with NO body that parses a JSON response -- the parlay cancel endpoint
// (DELETE /contests/:id/tickets/:ticketId) names its target in the path and
// answers { refunded, balance }, which the board needs to move the ⚡ chip.
async function authDeleteJson<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw await toAuthError(res);
  return res.json();
}

// DELETE that CARRIES a JSON body AND parses a JSON response -- the squares
// release endpoint (DELETE /contests/:id/squares/claim) takes { row, col } and
// returns { released, balance }. authDelete above stays the bodyless 204 variant.
async function authDeleteBody<T>(path: string, token: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await toAuthError(res);
  return res.json();
}

export const getCommissions = (token: string) =>
  authGet<CommissionsReport>('/reports/commissions', token);

export const getRevenue = (token: string) =>
  authGet<RevenueReport>('/reports/revenue', token);

// The whole executive dashboard in one call. Admin only (403 otherwise).
export const getExecutiveReport = (token: string) =>
  authGet<ExecutiveReport>('/reports/executive', token);

// Territory performance (id is the manager's field_reps row id). Admin any; a
// regional_manager only their own (else 403).
export const getTerritoryReport = (token: string, id: string) =>
  authGet<TerritoryReport>(`/reports/territory/${id}`, token);

export const getFieldReps = (token: string) =>
  authGet<FieldRep[]>('/field-reps', token);

// ---- Referrals ----

// Mirrors field-reps.service.ts `getMyReferral()` -- the CALLER's own referral
// hub: their code (minted on first view), a shareable /join?ref= link, live
// counts, and the last 10 fans they've brought in. RM + field_rep only; a caller
// with no field_reps row comes back 403 -> "403 No field rep profile for this
// user", which the share card treats as "nothing to show" and hides itself.
export interface RepReferral {
  referralCode: string;
  shareUrl: string;
  // THE CALLER'S OWN commission rate, as a string (pg numeric). Present for
  // every caller this endpoint serves, because it resolves the rep row by the
  // caller's own user_id -- unlike FieldRep.commissionRate, which is OPTIONAL
  // because GET /field-reps redacts other people's terms.
  commissionRate: string;
  totalReferred: number;
  referredThisMonth: number;
  // joinedAt is users.referred_at (timestamptz ISO); newest-first, capped at 10.
  recentReferrals: Array<{ displayName: string; joinedAt: string }>;
}

export const getMyReferral = (token: string) =>
  authGet<RepReferral>('/field-reps/me/referral', token);

// Mirrors reports.service.ts `referralsExecutive()` -- the org-wide referral
// dashboard. Admin only (403 otherwise). Every count is a number (the backend
// Number()s the pg strings at its boundary). byRep is sorted last30 desc.
export interface ReferralsExecutiveReport {
  totals: { allTime: number; thisMonth: number; thisWeek: number };
  byRep: Array<{
    repId: string;
    name: string;
    kind: 'field_rep' | 'regional_manager';
    managerName: string | null;
    code: string;
    totalReferred: number;
    last30: number;
    last7: number;
  }>;
  byManager: Array<{
    managerId: string;
    name: string;
    ownReferrals: number;
    teamReferrals: number;
    combined: number;
  }>;
  // Exactly 30 entries, oldest-first, zero-filled: referred vs organic signups
  // per day, so the bar chart can index it directly (referred + organic = total).
  timeseries: Array<{
    date: string;
    total: number;
    referred: number;
    organic: number;
  }>;
}

export const getReferralsExecutive = (token: string) =>
  authGet<ReferralsExecutiveReport>('/reports/referrals', token);

// Mirrors reports.service.ts `referralsTerritory()` -- one manager's referral
// roster. Admin sees any territory; a regional_manager only their own (else
// 403). :managerId is the manager's own field_reps id (same id /managers/:id
// uses). perRep includes the manager's own row (isManager). The timeseries is
// referred-ONLY (organic signups aren't attributable to a manager). byManager is
// the single manager's own+team rollup, or null if the row didn't resolve.
export interface ReferralsTerritoryReport {
  managerId: string;
  managerName: string | null;
  totals: { allTime: number; thisMonth: number; thisWeek: number };
  byManager: {
    managerId: string;
    name: string;
    ownReferrals: number;
    teamReferrals: number;
    combined: number;
  } | null;
  perRep: Array<{
    repId: string;
    name: string;
    kind: 'field_rep' | 'regional_manager';
    status: string;
    isManager: boolean;
    code: string | null;
    totalReferred: number;
    last30: number;
    last7: number;
  }>;
  // Exactly 30 entries, oldest-first, zero-filled; referred-only.
  timeseries: Array<{ date: string; referred: number }>;
}

export const getReferralsTerritory = (token: string, managerId: string) =>
  authGet<ReferralsTerritoryReport>(
    `/reports/referrals/territory/${encodeURIComponent(managerId)}`,
    token,
  );

export const getManagerReps = (token: string, id: string) =>
  authGet<ManagerRoster>(`/reports/managers/${id}/reps`, token);

// The caller's own commission earnings (reps AND managers -- anyone with a
// field_reps row). A user with no rep profile comes back 403 -> "403 No field
// rep profile for this user"; the My Games section hides itself on that.
export const getMyEarnings = (token: string) =>
  authGet<MyEarningsReport>('/reports/my-earnings', token);

// A manager's territory rollup (id is the manager's field_reps row id -- the
// roster route's :id). Admin any; a regional_manager only their own (else 403).
export const getManagerSummary = (token: string, id: string) =>
  authGet<ManagerSummary>(`/reports/managers/${id}/summary`, token);

export const getMyAssignments = (token: string) =>
  authGet<MyAssignment[]>('/assignments/mine', token);

// Manager drill-down: one rep's assignments (repId is a field_reps id), the same
// event-joined shape as /assignments/mine. Admin may query any rep; a
// regional_manager only reps on their own roster -- a rep off their roster comes
// back 403 -> "403 <message>". Like /mine, the event carries NO scores/video;
// look those up BY ID (getEventsByIds) and join by event id, as My Games does.
export const getRepAssignments = (token: string, repId: string) =>
  authGet<MyAssignment[]>(`/assignments?repId=${encodeURIComponent(repId)}`, token);

// Content authored by one user. NOTE authorId is a USER id (content_items
// .author_user_id), NOT a field_reps id -- the roster's repId won't match here.
// Staff callers (admin/manager/rep) get every status incl. drafts; returns the
// joined listing shape (EventContentItem), newest-created first.
export const getContentByAuthor = (token: string, authorId: string) =>
  authGet<EventContentItem[]>(`/content?authorId=${encodeURIComponent(authorId)}`, token);

// The public feed: published content only, newest-first (ordering is enforced by
// the backend). Read-only, so no author gating -- any authenticated user can read.
export const getPublishedContent = (token: string) =>
  authGet<FeedItem[]>('/content?status=published', token);

// Events for the browsable feed, e.g. GET /events?status=scheduled (Upcoming
// Games). Any authenticated user can list.
//
// GET /events returns { items, total } like the other paged reads; this wrapper
// unwraps to the bare array its callers have always taken, which is why adding
// paging to the endpoint didn't touch the feed, search, My Games, or the pickers.
// It deliberately sends NO limit -- the backend then returns every matching row,
// which those callers need (My Games joins /assignments/mine against the full
// set by event id; a page-capped list would silently lose games). A browse
// ---------------------------------------------------------------------------
// ONE GAME, IN FULL. GET /events/:id returns the whole row -- every column the
// list shape omits, including `periodScores`.
//
// THE GAME PAGE USED TO PULL THE ENTIRE LIST AND FILTER, on a comment reading
// "No guaranteed GET /events/:id". The route has existed the whole time
// (events.controller.ts), ungated, returning a bare select(). That comment cost
// 486 rows per page load and kept the period-by-period table off the screen,
// because the list projection has never carried it.
// ---------------------------------------------------------------------------
export interface PeriodScore {
  // 1-indexed, and it is the PERIOD LABEL rather than an array position:
  // baseball's ninth inning is period 9 whether or not the eighth is present.
  period: number;
  home: number;
  away: number;
}

// The full row. Extends the list shape rather than restating it, so a field
// added to one cannot silently diverge from the other.
//
// ---------------------------------------------------------------------------
// `extends` DESCRIBES WHAT WE WANT, NOT WHAT THE ENDPOINT SENT, AND THAT HID A
// BUG FOR THE WHOLE LIFE OF THIS PAGE. (2026-08-16)
//
// GET /events/:id was `select().from(events)` -- the raw row, with the two team
// FKs and no join. This interface inherited `homeTeam: string | null` from
// EventListItem anyway, because that is what extends MEANS: a promise about the
// shape, checked against nothing. So `event.homeTeam` typechecked, arrived
// undefined at runtime, and `event.homeTeam ?? 'TBD'` -- a fallback written for
// a covered game entered without teams -- rendered on EVERY game. The
// scoreboard read "TBD vs TBD" and no test, type or lint could see it, because
// each half was locally correct.
//
// Fixed at the source: findOne() now carries the same two aliased joins list()
// does, so the inheritance is true rather than aspirational. See the header on
// EventsService.findOne.
//
// THE GENERAL SHAPE OF IT, worth keeping in mind before the next `extends`:
// inheriting a field from a shape produced by a DIFFERENT endpoint asserts that
// the other endpoint's projection applies here, and nothing enforces that. It
// stays hidden until somebody opens the page.
// ---------------------------------------------------------------------------
export interface EventDetail extends EventListItem {
  // NULL ON EVERY COVERED GAME, and that is a fact about where the data comes
  // from rather than a gap to fill in: period scores are written only by the
  // ESPN resolver, so the games we cover ourselves have none (0 of 24 finals,
  // measured 2026-08-15). The UI says so rather than rendering an empty table.
  periodScores: PeriodScore[] | null;
  totalLine: string | null;
  spreadLine: string | null;
  // The STORED line, written by fetch-lines (refreshed ~every 12h). The game page
  // shows it only when line movement has no qualified point -- see game-line.tsx.
  spreadFavoriteTeamId: string | null;
  spreadSource: string | null;
  spreadUpdatedAt: string | null;
  lineSource: string | null;
  lineUpdatedAt: string | null;
  // When the resolver last FETCHED this game's score, changed or not. ESPN
  // publishes no per-game timestamp, so this is the honest "as of": the score is
  // at least this fresh. NULL = never fetched (covered games; not yet reached).
  scoreCheckedAt: string | null;
  marketId: string | null;
}

export const getEvent = (token: string | null, id: string) =>
  authGet<EventDetail>(`/events/${encodeURIComponent(id)}`, token);

// The same event, plus the CALLER's confirm-your-email state for it. For the Square
// Bingo card page, which polls the event anyway: the reminder rides that poll rather
// than adding a second request per fan. verification is null when the API's join
// flow is off.
export type EventWithVerification = EventDetail & { verification: MyVerification | null };
export const getEventWithVerification = (token: string, id: string) =>
  authGet<EventWithVerification>(`/events/${encodeURIComponent(id)}?include=verification`, token);

// Each side's record and next fixture, DERIVED on the server from finished and
// scheduled events. Garnish: its own call so it can fail without taking the
// game page with it.
export interface SeasonRecord {
  league: string;
  season: number;
  wins: number;
  losses: number;
  ties: number | null;
  overtimeLosses: number | null;
  display: string;
  source: 'standings' | 'team-season-stats';
  fetchedAt: string;
}

export interface TeamContext {
  // Counted from OUR finals; deliberately NOT rendered (see context() on the API).
  record: { won: number; lost: number };
  // The provider's season record -- the one the page renders. NULL with a reason.
  seasonRecord: SeasonRecord | null;
  seasonRecordNote: string | null;
  next: {
    id: string;
    scheduledAt: string;
    homeTeam: string | null;
    awayTeam: string | null;
    // Same pair as the list shape, so the fixture line under a scoreboard reads
    // the same way the scoreboard does. No gender here: nothing renders it.
    homeInstitution: string | null;
    awayInstitution: string | null;
    neutralSite?: boolean | null;
    startTimeTba?: boolean | null;
  } | null;
}

export interface EventContext {
  // NULL when that side has no team FK -- a covered game entered without teams.
  home: TeamContext | null;
  away: TeamContext | null;
}

// ============================================================================
// STAT LINES — the correspondent's box score.
//
// !! THIS IS THE FIRST CODE PATH TO CALL POST /events/:id/stat-lines AGAINST
// LIVE DATA. !! The endpoint shipped, the scorer was proven against fixtures,
// and no screen has ever called it. The 24 stat lines on cloud were written by
// scripts/seed-scout-demo.ts with a raw INSERT that bypassed the service
// entirely, so the sport-family validator and the roster-minting path have run
// exactly once each, inside one proof script. Expect the first real filing to be
// the first time that code meets a human.
//
// WHAT THE SERVER DERIVES, so this client never asks for it: the stat FAMILY
// (from the event's sport), the SEASON label (from the event's kickoff — it is
// on the box-score payload precisely so no second copy of the Aug–Dec/Jan–Jul
// rule lives here), and which two teams are legal benches.
// ============================================================================

// A player already on this team's roster for this season — the picker's rows.
export interface RosterPlayer {
  id: string;
  jerseyNumber: string | null;
  displayName: string | null;
  position: string | null;
  classYear: string | null;
  // NULL is the normal state and means "nobody has confirmed which athlete this
  // is yet" — never render it as an error.
  athleteId: string | null;
}

export const getRoster = (token: string, teamId: string, season: string) =>
  authGet<RosterPlayer[]>(
    `/roster-players?teamId=${encodeURIComponent(teamId)}&season=${encodeURIComponent(season)}`,
    token,
  );

export interface BoxScoreLine {
  id: string;
  teamId: string;
  statKind: string;
  stats: Record<string, number>;
  didNotPlay: boolean;
  // Non-null once a consumer has settled off this line. A locked line cannot be
  // corrected in place — the server says so with a sentence naming the regrade.
  lockedAt: string | null;
  rosterPlayerId: string;
  jerseyNumber: string | null;
  displayName: string | null;
  position: string | null;
  athleteId: string | null;
}

export interface BoxScore {
  eventId: string;
  sport: string;
  status: string;
  // Derived server-side from the event's kickoff. Feed it straight back to
  // getRoster; do not compute it here.
  season: string;
  // The sport family id ('football' | 'basketball' | …), or null when the sport
  // has no family defined. Null means this game cannot take stat lines at all.
  statKind: string | null;
  headlineStat: string | null;
  // FILED IS NOT PLAYED. false means nobody has filed yet — it does not mean the
  // game had no players.
  filed: boolean;
  home: { teamId: string | null; lines: BoxScoreLine[] };
  away: { teamId: string | null; lines: BoxScoreLine[] };
}

// GET /events/:id/stat-lines -- the FILED lines. Until 2026-12-15 this called
// /events/:id/box-score, a path two API controllers declared; the provider box
// score won and this page received the wrong shape. The API moved this read.
export const getBoxScore = (token: string, eventId: string) =>
  authGet<BoxScore>(`/events/${encodeURIComponent(eventId)}/stat-lines`, token);

// One line. `player` identifies the subject: an existing rosterPlayerId, or at
// least one of jerseyNumber / name for someone the roster has never seen (the
// server mints the roster row). `teamId` must be one of THIS event's two.
export interface StatLineInput {
  player: {
    rosterPlayerId?: string;
    jerseyNumber?: string;
    name?: string;
    position?: string;
    classYear?: string;
  };
  teamId: string;
  // Family-shaped, and EVERY FIELD IS OPTIONAL — a correspondent files what they
  // saw, not a full box score. Omit the key rather than sending 0: a 0 asserts
  // "he took the shot and missed", an absent key asserts nothing.
  stats?: Record<string, number>;
  didNotPlay?: boolean;
}

// Returns the box-score shape plus `filed` as a COUNT of lines written by this
// call (not the boolean of the same name on BoxScore — the read means "has
// anyone filed", the write means "how many did I just file"). Verified against
// the running service rather than assumed.
export interface FileStatLinesResult {
  eventId: string;
  statKind: string | null;
  season: string;
  filed: number;
  lines: BoxScoreLine[];
}

export const fileStatLines = (token: string, eventId: string, lines: StatLineInput[]) =>
  authPost<FileStatLinesResult>(
    `/events/${encodeURIComponent(eventId)}/stat-lines`,
    token,
    { lines },
  );

export const getEventContext = (token: string | null, id: string) =>
  authGet<EventContext>(`/events/${encodeURIComponent(id)}/context`, token);

// ============================================================================
// GET /events/:id/line-movement -- how the market moved, as facts.
//
// Probabilities are DE-VIGGED medians across independent books, by the same
// method the Oracle's confidence uses (`method` names it). homeSpread is the
// PROVIDER's signed form: negative = the HOME team gives points. `open` is the
// market at the first instant 3+ independent operators were posted -- NOT the
// earliest row -- and is null when a game never got there. `series` holds ONLY
// instants with 3+ operators and a probability (open = first, current = last);
// thinner instants are not market numbers and are omitted. `asOf` is when the
// history was last captured: `current` is the market as of then, not "now".
// ============================================================================
export interface MovementPoint {
  at: string;
  homeWinProb: number | null;
  awayWinProb: number | null;
  homeSpread: number | null;
  total: number | null;
  homeMoneyline: number | null;
  awayMoneyline: number | null;
  bookCount: number;
}

export interface LineMovement {
  eventId: string;
  method: string;
  asOf: string | null;
  movementFloor: number;
  openMinOperators: number;
  series: MovementPoint[];
  open: MovementPoint | null;
  current: MovementPoint | null;
  delta: { homeWinProb: number; homeSpread: number | null; total: number | null } | null;
  moved: boolean;                       // any of movedBy
  movedBy: { delta: boolean; excursion: boolean; total: boolean };
  totalFloor: number;                   // share of the opening total
  totalMove: { at: string; points: number; share: number } | null;
  excursion: { at: string; homeWinProbDelta: number; homeSpread: number | null; total: number | null } | null;
  range: {
    homeSpread: { min: number; max: number } | null;
    total: { min: number; max: number } | null;
    homeWinProb: { min: number; max: number };
  } | null;
  historyRows: number;                  // pregame rows held; 0 = render nothing
  maxBookCount: number;
  largestMove: { from: string; to: string; homeWinProbDelta: number; shareOfTotal: number } | null;
  note: string | null;
}

// ============================================================================
// GET /events/:id/matchup -- the pre-game inputs, as facts. Each section is
// independent and carries a note when it cannot answer. See matchup.tsx.
// ============================================================================
export interface TeamVsClose {
  league: string;
  season: number;
  window: { start: string; end: string | null };
  gamesPlayed: number | null;
  finalsHeld: number;
  withSpread: number;
  withTotal: number;
  straightUpInSpreadGames: { wins: number; losses: number; ties: number };
  vsSpread: { covered: number; notCovered: number; pushes: number };
  vsTotal: { over: number; under: number; pushes: number };
  recordsFetchedAt: string;
  note: string | null;
}

export interface InjuredPlayer {
  name: string;
  position: string | null;
  status: string;
  bodyPart: string | null;
  since: string | null;
  practice: string | null;
}

// 'ok' with an empty list is REAL ("no injuries reported"); 'no-feed' is not a
// clean bill of health and must never read like one.
export type TeamInjuries =
  | { status: 'ok'; players: InjuredPlayer[]; fetchedAt: string }
  | { status: 'no-feed'; note: string }
  | { status: 'unavailable'; note: string };

export interface StatLine { key: string; label: string; value: number | null; display: string }
export type TeamStats =
  | { status: 'ok'; league: string; season: number; games: number; stats: StatLine[]; fetchedAt: string }
  | { status: 'unavailable'; note: string };

export interface TeamGame {
  eventId: string;
  date: string;
  isHome: boolean;
  opponentTeamId: string;
  opponent: string;
  teamScore: number;
  opponentScore: number;
  result: 'W' | 'L' | 'T';
  closeSpread: number | null;
  closeTotal: number | null;
  vsSpread: 'covered' | 'not covered' | 'push' | null;
  vsTotal: 'over' | 'under' | 'push' | null;
  neutralSite?: boolean | null;   // neutral site: "vs X (neutral site)", never "at"/"vs" alone
}
export interface TeamForm { games: TeamGame[]; finalsHeld: number; gamesPlayed: number | null }

export interface Matchup {
  eventId: string;
  vsClose: { home: TeamVsClose | null; away: TeamVsClose | null; homeNote: string | null; awayNote: string | null };
  injuries: { home: TeamInjuries; away: TeamInjuries };
  teamStats: { home: TeamStats; away: TeamStats };
  form: { home: TeamForm | null; away: TeamForm | null; homeNote: string | null; awayNote: string | null };
  // This season's OTHER meetings (never this game), newest first, from THIS
  // game's home side. asOf: when our finals were read.
  headToHead: {
    meetings: TeamGame[];
    asOf: string;
    coverage: {
      home: { finalsHeld: number; gamesPlayed: number | null } | null;
      away: { finalsHeld: number; gamesPlayed: number | null } | null;
    };
  };
}

export const getEventMatchup = (token: string, id: string) =>
  authGet<Matchup>(`/events/${encodeURIComponent(id)}/matchup`, token);

// ---- BOX SCORE (GET /events/:id/box-score) -- mirrors the API's
// BoxScoreReadService. Basketball family only; { boxScore: null } when there is
// none (refused by the writer's checks, not fetched yet, or a sport not stored).
// TOTALS ARE THE TEAM ROW, never a sum of players: team rebounds belong to no
// player. A did-not-play player has stats null (not zeros); a side with
// playersPublished false has teamTotals and players [] -- the flag is on the
// wire so the page never infers it from an empty array. coverage: 'full' both
// sides published, 'partial' one, 'team-totals-only' neither. Sides come away
// first. No starter flag in cbb: players arrive ordered by minutes, did-not-play last.
export interface ProviderBoxStats {
  minutes: number | null; points: number;
  seconds: number | null;   // nba: the remainder after whole minutes
  fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number;
  orb: number; drb: number; reb: number; ast: number; stl: number; blk: number; tov: number; pf: number;
}
// playerId is provider_players.id: the player page's key (/players/:id). NOT an athlete id.
export interface ProviderBoxPlayer { playerId: string; name: string; position: string | null; played: boolean; started: boolean | null; stats: ProviderBoxStats | null }
export interface ProviderBoxSide {
  teamId: string;
  teamName: string;
  isHome: boolean;
  playersPublished: boolean;
  // false: the team row is the score and nothing else (some non-D1 opponents).
  // Show no totals -- a row with no shots is not a team that took no shots.
  totalsPublished: boolean;
  minutesDelta: number | null;
  // false: this side's player minutes do not add up, so the API sends them null.
  // minutesSum 0 means the provider published none. null when players are unpublished.
  minutesReconciled: boolean | null;
  minutesSum: number | null;
  minutesExpected: number | null;
  // The team row. No possessions: the API computes those (Oliver), never the
  // provider's figure beside ours.
  teamTotals: ProviderBoxStats;
  players: ProviderBoxPlayer[];
}
export type ProviderBoxCoverage = 'full' | 'partial' | 'team-totals-only';
export interface ProviderBoxScore {
  source: string; provider: string; league: string; fetchedAt: string; providerUpdatedAt: string | null; revision: number;
  coverage: ProviderBoxCoverage;
  // How this league shows minutes: 'whole' (college) or 'clock', MM:SS (NBA). From the API, never decided here.
  minutesDisplay: 'whole' | 'clock';
  sides: [ProviderBoxSide, ProviderBoxSide];   // away first
}
export const getEventBoxScore = (token: string | null, id: string) =>
  authGet<{ boxScore: ProviderBoxScore | null }>(`/events/${encodeURIComponent(id)}/box-score`, token);

// ---- PLAYER PAGE (GET /players/:id) -- mirrors the API's PlayersService. A PROVIDER
// player (provider_players.id), never an athlete: athletes are the consent and NIL
// entity, and a provider player agreed to nothing. Every figure is the API's stats
// library over stored lines; the page formats, it does not compute.
//   * games: every line the player has, newest first. A game where the player's side
//     had no published player lines has NO row -- it is absent, and season.coverage
//     counts it. A did-not-play row has line null.
//   * minutesWithheld: the side's player minutes do not add up (sideMinutesSum of
//     sideMinutesExpected); minutes arrive null and the row says so.
//   * countsAsGame false: did not play, or a stat-less row on an unreconciled side --
//     not a game played (the team-season rule).
//   * season: regular season + postseason of one season label; per-game over
//     season.games; minute-based figures over advanced.minutesGames.
export interface PlayerGameRow {
  eventId: string; date: string; scheduledAt: string;
  season: string; seasonType: string | null; inSeasonLine: boolean;
  teamId: string; teamName: string;
  site: 'home' | 'away' | 'neutral';
  opponentTeamId: string | null; opponent: string;
  teamScore: number | null; opponentScore: number | null; result: 'W' | 'L' | null;
  played: boolean; started: boolean | null; position: string | null;
  countsAsGame: boolean;
  minutesWithheld: boolean; sideMinutesSum: number | null; sideMinutesExpected: number | null;
  line: ProviderBoxStats | null;
  doubleDouble: boolean | null;
}
export interface PlayerSeason {
  season: string;
  seasonTypes: string[];
  games: number;
  perGame: { points: number | null; rebounds: number | null; assists: number | null };
  totals: { points: number; reb: number; ast: number; stl: number; blk: number; tov: number; pf: number };
  shooting: Record<'fg' | 'threes' | 'ft', { made: number; attempted: number; pct: number | null }>;
  advanced: {
    trueShootingPct: number | null; effectiveFgPct: number | null; doubleDoubles: number;
    minutesGames: number; minutesWithheldGames: number; minutesPerGame: number | null;
    perRate: { basisMinutes: number; points: number | null; rebounds: number | null; assists: number | null };
    usagePct: number | null; usageGames: number;
  };
  coverage: {
    team: { id: string; name: string } | null;
    teamFinals: number;
    gamesForTeam: number;
    missing: { sideUnpublished: number; refused: number; notFetched: number; notOnBoxScore: number; didNotPlay: number; statLessRow: number };
    otherTeams: { teamId: string; name: string; games: number }[];
  };
  excludedFromSeason: { preseason: number; noSeasonType: number; otherSeasons: number };
}
export interface PlayerView {
  player: { id: string; name: string; position: string | null; league: string; provider: string };
  team: { id: string; name: string } | null;
  minutesDisplay: 'whole' | 'clock';
  season: PlayerSeason | null;
  seasonNote: string | null;
  // Last 5 against the season (2026-12-30): the newest games in the season line that count
  // as games played. games says how many (fewer than 5 early on). Absent on an older API.
  recent?: PlayerRecent | null;
  seasonPerGameExtra?: { steals: number | null; blocks: number | null; turnovers: number | null } | null;
  games: PlayerGameRow[];
}
export interface ShootingSplit { made: number; attempted: number; pct: number | null }
export interface PlayerRecent {
  games: number; wanted: number; from: string; to: string;
  perGame: { points: number | null; rebounds: number | null; assists: number | null; steals: number | null; blocks: number | null; turnovers: number | null };
  shooting: { fg: ShootingSplit; threes: ShootingSplit; ft: ShootingSplit };
  minutesPerGame: number | null;
  minutesGames: number;
}
// Public since 2026-12-29 (GET /players/:id is @Public() there): a logged-out visitor
// reads it with no token.
export const getPlayer = (token: string | null, id: string) =>
  authGet<PlayerView>(`/players/${encodeURIComponent(id)}`, token);

// ---- NIGHTLY LEADERS (GET /leaders/nightly, @Public()) -- mirrors the API's
// LeadersService.read (src/modules/leaders/leaders.service.ts). enabled false (the switch
// is off) or no leagues: the link, the page and the home section are all hidden.
export type LeaderLeague = 'cbb' | 'nba' | 'nhl' | 'nfl';
export type LeaderStat = 'points' | 'rebounds' | 'assists' | 'threes' | 'goals' | 'shots' | 'saves'
  | 'pass_yds' | 'rush_yds' | 'rec_yds' | 'touchdowns' | 'receptions' | 'sacks' | 'interceptions';
export interface LeaderRow {
  rank: number;
  value: number;
  minutes: number | null;
  player: { id: string; name: string };
  team: { id: string; name: string };
  opponent: { id: string; name: string; playersPublished: boolean };
  home: boolean | null;          // null = neutral site
  eventId: string | null;        // null: an NHL or NFL game with no page here
}
export interface LeaderBoard { rows: LeaderRow[]; tiedBeyond: number }
export interface LeagueLeaders {
  league: LeaderLeague;
  night: string;                 // the ET date of tip-off, YYYY-MM-DD; the NFL: its week's last game day so far
  included: boolean;             // false: fewer than 90% of the night's games have player stats
  coverage: { finals: number; gamesWithLines: number };
  publishedAt: string | null;
  updatedAt: string | null;      // set: the boards changed after they were first shown
  boards: Partial<Record<LeaderStat, LeaderBoard>> | null;
  week: { label: string; from: string; to: string } | null;   // the NFL's "Week 16" and its first and last game days so far
  soFar: boolean;                // games of this night or week are still to come: coverage counts all of them
  lastPlayedAt: string;          // leagues come in this order, latest first
  lastNight: 'none' | 'pending' | null;   // it had no games last night / it did and they aren't in yet
}
export interface NightlyLeaders { enabled: boolean; today: string; leagues: LeagueLeaders[] }
export const getNightlyLeaders = (params: { league?: LeaderLeague; date?: string } = {}) => {
  const q = new URLSearchParams({ all: '1' });   // the NHL and NFL too
  if (params.league) q.set('league', params.league);
  if (params.date) q.set('date', params.date);
  return authGet<NightlyLeaders>(`/leaders/nightly?${q.toString()}`, null);
};

// ---- THE HEADER SEARCH (GET /search, 2026-12-30) -- mirrors the API's SearchService.
// Schools, teams with games, players (only while Nightly Leaders' switch is on: then
// players.enabled is true) and games: the next ones, then the latest finals. Open to
// logged-out visitors. Fewer than 2 letters: tooShort, nothing else.
export type GameLeague = 'all' | 'mcbb' | 'wcbb' | 'nba' | 'wnba' | 'nfl' | 'nhl' | 'mlb';
export const GAME_LEAGUES: { value: GameLeague; label: string }[] = [
  { value: 'all', label: 'All leagues' },
  { value: 'mcbb', label: "Men's college basketball" },
  { value: 'wcbb', label: "Women's college basketball" },
  { value: 'nba', label: 'NBA' },
  { value: 'wnba', label: 'WNBA' },
  { value: 'nfl', label: 'NFL' },
  { value: 'nhl', label: 'NHL' },
  { value: 'mlb', label: 'MLB' },
];
export interface SiteSearchSchool { id: string; name: string; shortName: string | null; city: string | null; state: string | null; tier: string }
export interface SiteSearchTeam {
  id: string; name: string; sport: string; gender: string | null; league: string | null; level: string;
  school: { id: string; name: string; shortName: string | null } | null;
}
export interface SiteSearchPlayer {
  id: string; name: string; position: string | null; league: string; leagueLabel: string;
  team: { id: string; name: string } | null; school: string | null;
}
export interface SiteSearchGame {
  id: string; scheduledAt: string; startTimeTba: boolean; status: string; sport: string | null;
  home: { id: string | null; name: string }; away: { id: string | null; name: string };
  homeScore: number | null; awayScore: number | null;
}
export interface SiteSearchResult {
  q: string; tooShort: boolean;
  schools: SiteSearchSchool[]; teams: SiteSearchTeam[];
  players: { enabled: boolean; items: SiteSearchPlayer[] };
  games: SiteSearchGame[];
}
export const siteSearch = (q: string, limit = 5) => {
  const qs = new URLSearchParams({ q, limit: String(limit) });
  return authGet<SiteSearchResult>(`/search?${qs.toString()}`, null);
};

// ---- TEAM SEASON (GET /teams/:id/season) -- mirrors the API's TeamSeasonService.
// College basketball only; { available: false, why } for anything else. Every
// figure travels with what it is computed from (coverage); the stats are the
// API's stats library over TEAM rows -- nothing is computed on the page.
export interface SeasonWL { wins: number; losses: number }
export interface SeasonFourFactors {
  effectiveFgPct: number | null; turnoverPct: number | null; offensiveReboundPct: number | null; freeThrowRate: number | null;
}
export interface TeamSeasonStats {
  games: number; smallSample: boolean;
  possessions: number; possessionsPerGame: number | null; pace: number | null; paceBasisMinutes: number;
  offensiveRating: number | null; defensiveRating: number | null; netRating: number | null;
  offense: SeasonFourFactors; defense: SeasonFourFactors;
  threePointRate: number | null; trueShootingPct: number | null;
  pointsPerGame: number | null; opponentPointsPerGame: number | null;
  fieldGoalPct: number | null; threePointPct: number | null; freeThrowPct: number | null;
}
export interface TeamScheduleGame {
  eventId: string; date: string; scheduledAt: string; startTimeTba: boolean; status: string;
  site: 'home' | 'away' | 'neutral';
  opponentTeamId: string | null; opponent: string;
  teamScore: number | null; opponentScore: number | null; result: 'W' | 'L' | null;
  boxScore: 'stored' | 'refused' | 'not fetched' | 'team totals not published' | 'opponent totals not published' | null;
}
// playerId is provider_players.id: the player page's key (/players/:id), not an athlete id.
export interface TeamLeader { playerId: string; name: string; games: number; value: number; detail: string }
export interface TeamLeaderBoard {
  key: 'points' | 'rebounds' | 'assists' | 'steals' | 'blocks' | 'trueShooting';
  label: string; unit: 'per game' | '%'; minimum: string; leaders: TeamLeader[];
}
export type TeamSeasonView =
  | { available: false; why: string }
  | {
    available: true;
    league: string; season: number | null;
    window: { start: string; end: string | null } | null; windowNote: string | null;
    coverage: {
      gamesPlayed: number | null; providerRecord: string | null; recordNote: string | null; recordsFetchedAt: string | null;
      finalsHeld: number; statsGames: number;
      excluded: { refused: number; notFetched: number; opponentTotalsMissing: number; ownTotalsMissing: number };
    };
    record: {
      overall: SeasonWL; home: SeasonWL; away: SeasonWL; neutral: SeasonWL;
      lastN: SeasonWL & { games: number };
      streak: { kind: 'W' | 'L'; length: number } | null;
    };
    schedule: TeamScheduleGame[];
    stats: TeamSeasonStats | null;
    // Leaders rest on the finals with THIS team's player lines published, which
    // can be fewer than the record (no players published for many small-school
    // visitors). leadersMissing itemises seasonGames - leadersFromGames.
    leadersFromGames: number;
    seasonGames: number;
    leadersMissing: { playersNotPublished: number; refused: number; notFetched: number };
    leaders: TeamLeaderBoard[];
    // Every player with a counted game (2026-12-30), most points per game first. Over the
    // same games as the leaders, no minimum: games says what each line is over.
    averages?: TeamPlayerAverage[];
  };
export interface TeamPlayerAverage {
  playerId: string; name: string; games: number;
  perGame: { points: number; rebounds: number; assists: number; steals: number; blocks: number; turnovers: number };
  shooting: { fg: ShootingSplit; threes: ShootingSplit; ft: ShootingSplit };
}
export const getTeamSeason = (token: string | null, id: string) =>
  authGet<TeamSeasonView>(`/teams/${encodeURIComponent(id)}/season`, token);

// ---- MASSEY RANKINGS (GET /rankings/massey/cb) -- mirrors the API's RankingsService.
// Massey's men's college basketball ratings, ONE generation per response: the
// latest fetch for `season`, or with season omitted the latest fetch of the
// latest season stored (the response's `season` says which). EVERY rated team,
// linked or not: name, conference, division and state are Massey's on every
// row; our team appears only under `team`, and only `resolved` has an id to
// link to.
//   * power.rank / offense.rank / defense.rank: Massey's GLOBAL ranks, out of
//     generation.fileRowCount -- every team in Massey's file, two-year and
//     Canadian schools included -- as given.
//   * power.associationRank: computed by the API over every rated team in the
//     row's association in this generation; filters and paging never renumber it.
//   * generation.teamCount: rows stored (four-year); fileRowCount: rows in the file.
//   * associations: every association in the generation with its team count,
//     ignoring filters, largest first.
//   * record.raw '-' = no games yet: wins, losses and pct are null and the
//     ratings rest on Massey's preseason estimate, not results.
//   * ratings and pct are numeric STRINGS ("8.020") -- no math on them here.
//   * attribution is required by Massey's permission to display: render it visibly.
export type MasseyTeamLink =
  | { status: 'resolved'; id: string; conference: { id: string; name: string } | null }
  | { status: 'not_linked' }
  | { status: 'no_team' }
  | { status: 'ambiguous' };
export interface MasseyRanking {
  providerId: string;
  name: string;
  shortName: string;
  association: string;
  division: string | null;
  conference: string | null;
  state: string | null;
  team: MasseyTeamLink;
  record: { raw: string; wins: number | null; losses: number | null };
  pct: string | null;
  power: { rating: string; rank: number; associationRank: number; associationSize: number };
  offense: { rating: string; rank: number };
  defense: { rating: string; rank: number };
}
export interface MasseyRankingsView {
  source: 'massey';
  sport: 'cb' | 'cbw';
  womens?: true;            // the women's ratings can be asked for too
  season: number;
  attribution: { text: string; url: string };
  generation: { fetchedAt: string; teamCount: number; fileRowCount: number };
  associations: Array<{ name: string; teamCount: number }>;
  filters: { association: string | null; conference: string | null };
  total: number;
  limit: number;
  offset: number;
  rankings: MasseyRanking[];
}
export const getMasseyRankings = (
  token: string | null,
  params: { season?: number; association?: string; conference?: string; limit?: number; offset?: number; womens?: boolean } = {},
) => {
  const qs = new URLSearchParams();
  if (params.season !== undefined) qs.set('season', String(params.season));
  if (params.association) qs.set('association', params.association);
  if (params.conference) qs.set('conference', params.conference);
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset !== undefined) qs.set('offset', String(params.offset));
  const q = qs.toString();
  return authGet<MasseyRankingsView>(`/rankings/massey/${params.womens ? 'cbw' : 'cb'}${q ? `?${q}` : ''}`, token);
};

// ---- The weekly Massey import, admin only (/ratings-review, the header count). ----
// Mirrors sharp-foxx-api src/modules/rankings/massey/massey-import.service.ts.
export interface MasseyReviewItem {
  id: string;
  league: 'cb' | 'cbw';
  season: number;
  providerId: string;
  kind: 'new' | 'held' | 'changed' | 'gone';
  school: string;
  detail: string;
  firstSeenAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
}
export type MasseyImportOutcome = 'imported' | 'unchanged' | 'fetch_failed' | 'refused' | 'error';
export interface MasseyImportStatus {
  // problems + items nobody has reviewed: the number on the badge.
  attention: number;
  problems: string[];
  items: MasseyReviewItem[];
  lastRun: {
    finishedAt: string;
    trigger: string;
    outcome: MasseyImportOutcome;
    detail: string;
    fileLastModified: string | null;
  } | null;
  lastGoodRunAt: string | null;
  lastImportAt: string | null;
}
// Fired on window by /ratings-review so the header re-reads its count.
export const MASSEY_REVIEW_CHANGED = 'massey-review-changed';
export const getMasseyImportStatus = (token: string) =>
  authGet<MasseyImportStatus>('/rankings/massey/import-status', token);
export const reviewMasseyItems = (token: string, ids: string[], reviewed: boolean) =>
  authPost<{ updated: number }>('/rankings/massey/review', token, { ids, reviewed });
// A failed import is a normal response whose outcome says so.
export const runMasseyImport = (token: string) =>
  authPost<{ outcome: MasseyImportOutcome; detail: string }>('/rankings/massey/import', token, {});

// ---- The hourly Sidearm settle job, admin only (/results-review, the Console count). ----
// Mirrors sharp-foxx-api src/modules/sports-data/sidearm/sidearm-settle.service.ts.
export interface SettleSource {
  site: string;
  url: string;
  finalHome: number;
  finalAway: number;
  periods: Array<{ period: number; home: number; away: number }>;
}
export interface SettleItem {
  id: string;
  // awaiting_result: one school only; its box score is stored and patchBody is the result to enter.
  // refused: a check failed. cannot_settle: a school that cannot be settled here (one row per school).
  kind: 'awaiting_result' | 'refused' | 'cannot_settle';
  title: string;
  reason: string;
  eventId: string | null;
  eventIds: string[];
  gameWord?: string;        // "Women's" or "Men's"
  scheduledAt: string | null;
  patchBody: { status: 'final'; homeScore: number; awayScore: number; periodScores: Array<{ period: number; home: number; away: number }> } | null;
  sources: SettleSource[];
  boxStored: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
}
export type SettleRunOutcome = 'ok' | 'error' | 'skipped';
export interface SettleStatus {
  enabled: boolean;
  // problems + items nobody has reviewed: the number on the badge.
  attention: number;
  problems: string[];
  items: SettleItem[];
  lastRun: {
    startedAt: string;
    finishedAt: string;
    trigger: 'schedule' | 'admin';
    outcome: SettleRunOutcome;
    detail: string;
    due: number;
    written: number;
    awaiting: number;
    pending: number;
    refusedNew: number;
    refusedStanding: number;
    cannotSettle: number;
    requests: number;
    requestFailures: number;
  } | null;
  lastOkRunAt: string | null;
}
// Fired on window by /results-review so the header re-reads its count.
export const SETTLE_REVIEW_CHANGED = 'settle-review-changed';
export const getSettleStatus = (token: string) =>
  authGet<SettleStatus>('/sports-data/sidearm-settle/status', token);
export const reviewSettleItems = (token: string, ids: string[], reviewed: boolean) =>
  authPost<{ updated: number }>('/sports-data/sidearm-settle/review', token, { ids, reviewed });
// "Enter this result": the API enters the result IT stored for this row, as the signed-in admin,
// and answers 409 if the game already has a final or is no longer waiting. Nothing is sent but
// the row's id.
export const enterSettleResult = (token: string, itemId: string) =>
  authPost<{ eventId: string; homeScore: number; awayScore: number }>(
    `/sports-data/sidearm-settle/items/${encodeURIComponent(itemId)}/enter`, token, {});
// A failed or skipped run is a normal response whose outcome says so.
export const runSettleNow = (token: string) =>
  authPost<{ outcome: SettleRunOutcome; detail: string }>('/sports-data/sidearm-settle/run', token, {});

// ---- The daily Sidearm schedule ingest, admin only (/results-review, the Console count). ----
// Mirrors sharp-foxx-api src/modules/sports-data/sidearm/sidearm-ingest.service.ts. Its rows are
// on the same review list as the settle job's: "Mark reviewed" is reviewSettleItems.
export type MissingEventReason =
  | 'unmapped-opponent' | 'ambiguous-opponent' | 'opponent-conflict' | 'no-time-zone' | 'unparseable-row'
  | 'played-not-in-database';
export interface MissingEventItem {
  id: string;
  title: string;
  reason: string;
  site: string;                 // the schedule page's own site
  sidearmGameId: string;
  gameDate: string;             // YYYY-MM-DD, as printed
  opponentPrinted: string;
  opponentHost: string | null;  // the website the row links to; null for none, or a link to the page itself
  upcoming: boolean;
  evidence: {
    reason: MissingEventReason;
    school: string;
    side: 'home' | 'away' | 'neutral';
    pageUrl: string;
    link: string | null;
    logoAlt: string | null;
    historySlug: string | null;
    hostKnown: boolean;
    candidates: Array<{ teamId: string; institution: string; state: string | null }>;
    suggestions: string[];      // printed for a person; never applied
  };
  // Worked out at read time: a website or alias added since the last run shows here at once.
  mappedTo: { institutionId: string; institution: string; by: 'sidearm-ref' | 'opponent-site' | 'alias' } | null;
  firstSeenAt: string;
  lastSeenAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
}
export type IngestRunOutcome = 'ok' | 'error' | 'skipped';
export interface IngestStatus {
  enabled: boolean;
  // problems + unreviewed groups (one per website, one per row with no website).
  attention: number;
  problems: string[];
  items: MissingEventItem[];
  schools: Array<{ site: string; label: string }>;
  sites: Array<{ host: string; institutionId: string; institution: string; createdAt: string }>;
  aliases: Array<{ site: string; printed: string; institutionId: string; institution: string; createdAt: string }>;
  lastRun: {
    startedAt: string;
    finishedAt: string;
    trigger: 'schedule' | 'admin';
    outcome: IngestRunOutcome;
    detail: string;
    schools: number;
    schoolFailures: number;
    created: number;
    updated: number;
    unchanged: number;
    listed: number;
    requests: number;
    requestFailures: number;
  } | null;
  lastOkRunAt: string | null;
}
export interface IngestSchoolOption {
  id: string; name: string; shortName: string | null; city: string | null; state: string | null; tier: string;
}
export const getIngestStatus = (token: string) =>
  authGet<IngestStatus>('/sports-data/sidearm-ingest/status', token);
// A failed or skipped run is a normal response whose outcome says so.
export const runIngestNow = (token: string) =>
  authPost<{ outcome: IngestRunOutcome; detail: string }>('/sports-data/sidearm-ingest/run', token, {});
export const searchIngestSchools = (token: string, q: string) =>
  authGet<IngestSchoolOption[]>(`/sports-data/sidearm-ingest/schools?q=${encodeURIComponent(q)}`, token);
// "This site belongs to…": one row fixes every game against that school, from the next run.
// 409 if the website is already tied (remove that first), 400 if the school has no team here.
export const addOpponentSite = (token: string, host: string, institutionId: string) =>
  authPost<{ host: string; institution: string }>('/sports-data/sidearm-ingest/sites', token, { host, institutionId });
export const removeOpponentSite = (token: string, host: string) =>
  authDeleteJson<{ removed: number }>(`/sports-data/sidearm-ingest/sites/${encodeURIComponent(host)}`, token);
// "Add this spelling": for a row with no usable link, on that page only.
export const addOpponentAlias = (token: string, site: string, printed: string, institutionId: string) =>
  authPost<{ site: string; printed: string; institution: string }>('/sports-data/sidearm-ingest/aliases', token, { site, printed, institutionId });
export const removeOpponentAlias = (token: string, site: string, printed: string) =>
  authPost<{ removed: number }>('/sports-data/sidearm-ingest/aliases/remove', token, { site, printed });

export const getEventLineMovement = (token: string, id: string) =>
  authGet<LineMovement>(`/events/${encodeURIComponent(id)}/line-movement`, token);


// surface that wants a page and a count uses getGames() below.
export const getEvents = async (
  token: string | null,
  status?: string,
): Promise<EventListItem[]> => {
  const page = await authGet<Page<EventListItem>>(
    `/events${status ? `?status=${encodeURIComponent(status)}` : ''}`,
    token,
  );
  return page.items;
};

// ============================================================================
// LOOK UP EVENTS BY ID -- the LOOKUP half of GET /events, never a browse.
//
// getEvents() above is a BROWSE: the server hides demo fixtures from it
// (events.is_demo). A page that already knows which games it needs -- a
// survivor contest's rounds, a rep's assignments -- must not search a browse
// result for them, or a demo contest renders every game as "unavailable" with no
// error anywhere. GET /events?ids= returns exactly the ids asked for, demo or
// not, the same rule as GET /events/:id.
//
// Chunked at 100 ids per request (the server caps at 200): 100 uuids keeps the
// URL near 3.7 KB, well under the request-line limits proxies enforce.
// ============================================================================
const EVENT_IDS_PER_REQUEST = 100;

// ONE TEAM'S GAMES (2026-12-30): GET /events?teamId= -- either side, live first, then the
// next games soonest, then finals newest. The team page used to read one unfiltered page
// (getEvents above) and filter it here, which missed most of a team's games.
export const getTeamEvents = async (token: string | null, teamId: string): Promise<EventListItem[]> => {
  const page = await authGet<Page<EventListItem>>(`/events?teamId=${encodeURIComponent(teamId)}&limit=100`, token);
  return page.items;
};

export const getEventsByIds = async (
  token: string,
  ids: string[],
): Promise<EventListItem[]> => {
  const unique = [...new Set(ids.filter(Boolean))];
  const out: EventListItem[] = [];
  for (let i = 0; i < unique.length; i += EVENT_IDS_PER_REQUEST) {
    const chunk = unique.slice(i, i + EVENT_IDS_PER_REQUEST);
    const page = await authGet<Page<EventListItem>>(
      `/events?ids=${chunk.map(encodeURIComponent).join(',')}`,
      token,
    );
    out.push(...page.items);
  }
  return out;
};

// GET /events filters, as /games drives them. status is comma-separable
// ('scheduled,live' for Upcoming, 'final' for Results); state matches the HOME
// team's institution; dateFrom/dateTo are ISO and compare against scheduledAt;
// teamId matches either side of the matchup. Backend order is live first, then
// scheduled soonest-first, then finals most-recent-first.
export interface GameFilters {
  status?: string;
  sport?: string;
  state?: string;
  dateFrom?: string;
  dateTo?: string;
  teamId?: string;
  // Drops scheduled games whose kickoff has already passed -- a covered game
  // nobody ever filed a result for stays 'scheduled' forever, and since the
  // backend sorts scheduled ASC the stalest one sorts FIRST. It constrains the
  // scheduled bucket ONLY, so live games (whose kickoff is in the past by
  // definition) still pin at the top. That scoping is why dateFrom can't do this
  // job: dateFrom applies to the whole query and would delete the Live row.
  // Omitted by default -- the server's default is off too.
  upcomingOnly?: boolean;
  // Narrows to SharpFoxx broadcasts ('covered') or ingested scores ('feed').
  // Omitted, or 'all', means no narrowing -- which is the server's default too.
  // This is the ONLY correct way to scope a list by coverage: the client can't
  // do it over a server-paged response, because the rows it would drop already
  // consumed slots in the page (same trap as upcomingOnly above).
  coverage?: 'covered' | 'feed' | 'all';
  // Only games that offer a Square Bingo card right now (pre-tip or halftime),
  // soonest first. NOT DEPLOYED YET (home page spec, 2026-12-27): an older build
  // strips it and answers with every game, which is why the caller must check
  // applied.bingo before trusting the list.
  bingo?: 'open';
  // The home team's league (2026-12-30). Omitted or 'all': every league.
  league?: GameLeague;
  // School search and one school's games (2026-12-29).
  q?: string;
  institutionId?: string;
  // Adds each game's chips for the caller (GameChips), in the same read.
  include?: 'chips';
  limit?: number;
  offset?: number;
}

// THE GAME CARD'S CHIPS (2026-12-29) -- GET /events?include=chips, GET /events/mine and
// GET /events/:id/summary (sharp-foxx-api game-chips.service.ts). Per game and per fan:
//   play    can be played now      in      in, not settled ("Card in", "Picked Keiser")
//   won     settled, points won    lost    settled, nothing won
//   closed  offered, not entered, no longer open
// null: the game never offered it and the fan holds nothing (no chip). Only the
// caller's own plays; signed out, only what can be played.
export type ChipState = 'play' | 'in' | 'won' | 'lost' | 'closed';
export interface GameChips {
  eventId: string;
  // points: all the card paid; fourCorners: the part Four Corners at halftime paid (API 2026-12-29).
  // halftime: the open card is a second-half card (API 2026-12-30); without it a 'play' card
  // is a pre-game one, which closes at the start time (play/cards-open.ts).
  bingo: { state: ChipState; points: number; fourCorners?: number; halftime?: boolean } | null;
  whoWins: { state: ChipState; pick: string | null; points: number } | null;
  squares: { state: ChipState; count: number; points: number; contestId: string | null } | null;
  pointsWon: number;
  played: boolean;
}
export type CardGame = EventListItem & { chips?: GameChips | null };

// MY GAMES -- every game the fan is in, grouped; `suggested` (up to three) only when
// they are in none.
export interface MyGames { live: CardGame[]; upcoming: CardGame[]; finished: CardGame[]; suggested: CardGame[];
  // The shots they called, newest first (API 2026-12-31). Absent while Call Your Shot is off.
  shots?: MyShot[] }
export const getMyGames = (token: string) => authGet<MyGames>('/events/mine', token);

// HOW YOU DID -- the fan's result on one game and what to play next.
export interface GameSummary {
  game: CardGame;
  played: boolean;
  pointsWon: number;
  nextUp: CardGame | null;
  nextReason: 'team' | 'today' | null;
  nextTeam: string | null;
}
export const getGameSummary = (token: string, eventId: string) =>
  authGet<GameSummary>(`/events/${encodeURIComponent(eventId)}/summary`, token);

// GET /events envelope as /games reads it. `applied` echoes the skew-sensitive
// filters the server actually understood, and is OPTIONAL FOR A REASON: an API
// build older than upcomingOnly strips the unknown query key silently and
// answers 200 with the WIDER list, so a caller that just trusts the request was
// honored renders stale games as upcoming with nothing saying otherwise. The
// key is absent exactly when the server didn't understand the parameter, which
// is the only way the client can tell the two apart. Check it (see /games) --
// unchecked, the marker buys nothing. coverage echoes the same way, and echoes
// 'all' when nothing was narrowed.
//
// Compare the VALUE to what you asked for (applied?.coverage === 'covered'),
// never `'coverage' in applied`: an undefined field doesn't survive
// JSON.stringify, so an old build's response and a new build's are byte-
// identical under a presence test and the skew sails through undetected.
export interface GamesPage extends Page<EventListItem> {
  applied?: { upcomingOnly?: boolean; coverage?: 'covered' | 'feed' | 'all'; bingo?: 'open';
    // Other sports with cards switched on (API 2026-12-31); absent when there are none.
    bingoLeagues?: string[] };
}

// The paged schedule read behind /games -- same endpoint as getEvents, kept
// separate because this one wants the { items, total } envelope for "X of Y".
export const getGames = (token: string | null, params: GameFilters = {}) => {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.sport) qs.set('sport', params.sport);
  if (params.state) qs.set('state', params.state);
  if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
  if (params.dateTo) qs.set('dateTo', params.dateTo);
  if (params.teamId) qs.set('teamId', params.teamId);
  // Sent only when true. The backend parses this as an explicit 'true'/'false'
  // enum, so an always-sent 'false' would be read correctly -- but omitting it
  // keeps the query string identical to today's for every caller that doesn't
  // want the filter, which is what makes this additive.
  if (params.upcomingOnly) qs.set('upcomingOnly', 'true');
  // Same reasoning: 'all' is the server default, so sending it would only add
  // noise to a query string that means the same thing without it.
  if (params.coverage && params.coverage !== 'all') qs.set('coverage', params.coverage);
  if (params.bingo) qs.set('bingo', params.bingo);
  if (params.league && params.league !== 'all') qs.set('league', params.league);
  if (params.q && params.q.trim()) qs.set('q', params.q.trim());
  if (params.institutionId) qs.set('institutionId', params.institutionId);
  if (params.include) qs.set('include', params.include);
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset) qs.set('offset', String(params.offset));
  const s = qs.toString();
  return authGet<GamesPage>(`/events${s ? `?${s}` : ''}`, token);
};

// Any content already attached to a game. With no status filter (the default) a
// staff caller gets every status, so a rep can find/edit an existing draft on
// load (not just right after generating). Pass status: 'published' for the
// fan-facing game page -- that read is open to any authenticated role. Returns
// the joined listing shape, newest-created first.
export const getEventContent = (
  token: string,
  eventId: string,
  status?: 'draft' | 'published' | 'archived',
) =>
  authGet<EventContentItem[]>(
    `/content?eventId=${eventId}${status ? `&status=${status}` : ''}`,
    token,
  );

export const updateAssignment = (
  token: string,
  id: string,
  input: UpdateAssignmentInput,
) => authPatch<AssignmentRow>(`/assignments/${id}`, token, input);

// Report a game result. The assigned rep (or an admin) may call it; a non-owning
// rep gets 403 and an empty/invalid body gets 400 -- both surface as
// "<status> <message>". Returns the updated event row.
export const updateEventResult = (
  token: string,
  id: string,
  input: UpdateEventResultInput,
) => authPatch<EventResult>(`/events/${id}/result`, token, input);

export const createUser = (token: string, input: CreateUserInput) =>
  authPost<User>('/users', token, input);

export const createFieldRep = (token: string, input: CreateFieldRepInput) =>
  authPost<FieldRep>('/field-reps', token, input);

// AI-drafts a game recap from a rep's notes. Slow (a few seconds -- it's an AI
// call) and can fail with 502/503/504 on AI issues or 404 for a bad event/author
// id; the client surfaces those as "<status> <message>".
export const generateArticle = (token: string, input: GenerateArticleInput) =>
  authPost<ContentItem>('/content/generate', token, input);

// Edit a draft's title/body. Ownership (author-or-manager) is enforced on the
// backend; a bad id or foreign draft surfaces as "<status> <message>".
export const updateContent = (
  token: string,
  id: string,
  input: UpdateContentInput,
) => authPatch<ContentItem>(`/content/${id}`, token, input);

// The full bare content_items row by id (staff see any status). Unlike the
// flattened list projection this carries reviewNote, so the workspace fetches it
// to show a send-back "Editor's note" on a returned draft. A non-existent id is
// a 404 -> "404 <message>".
export const getContentItem = (token: string, id: string) =>
  authGet<ContentItem>(`/content/${id}`, token);

// The author submits their OWN draft for editorial review (draft -> submitted).
// A non-author gets 403 and a non-draft 409 -- both "<status> <message>".
// Clears any stale reviewNote from a previous send-back.
export const submitContent = (token: string, id: string) =>
  authPost<ContentItem>(`/content/${id}/submit`, token, {});

// Publishing is now staff-only (author-or-manager): a field_rep gets 403 with a
// message pointing at submit. Takes no body; returns the updated row.
export const publishContent = (token: string, id: string) =>
  authPost<ContentItem>(`/content/${id}/publish`, token, {});

// Unpublishing is staff-only too (roster-scoped for managers); returns the
// updated row now back in draft.
export const unpublishContent = (token: string, id: string) =>
  authPost<ContentItem>(`/content/${id}/unpublish`, token, {});

// Staff editorial review queue: submitted items awaiting a decision, newest
// first. Admin sees all; a regional_manager only submissions by roster reps. A
// caller without a manager profile (and not admin) gets 403.
export const getReviewQueue = (token: string) =>
  authGet<ReviewQueueItem[]>('/content/review-queue', token);

// A manager/admin returns a submitted item to its author as a draft, with an
// optional feedback note. Roster-scoped; a non-submitted item is a 409.
export const returnContent = (token: string, id: string, input: ReturnContentInput) =>
  authPost<ContentItem>(`/content/${id}/return`, token, input);

// GET /teams/:id -- a single team for the team hub page (/teams/[id]). Open to
// every authenticated role incl. viewer. institution resolves via a null-safe
// join server-side (pro teams have none). A bad id is a 404 -> "404 Team not
// found". Distinct from the lean Team picker row: it adds the institution.
// Social profile links, keyed by platform, value is the normalized public URL.
// Only present platforms appear (server drops empty keys). Shared by the athlete
// profile identity and the team hub; the edit form uses the same keys. Order here
// mirrors the backend (common/social-links.ts) and the icon row.
export const SOCIAL_PLATFORMS = [
  'instagram', 'tiktok', 'x', 'facebook', 'youtube', 'linkedin',
] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];
export type SocialLinks = Partial<Record<SocialPlatform, string>>;

export interface TeamDetail {
  id: string;
  name: string;
  sport: string;
  level: string;
  gender?: string | null;            // 'mens' | 'womens' | 'coed'; NULL for most pro rows
  socialLinks: SocialLinks;
  // shortName/mascot: the heading reads "UCLA Bruins" when both are held
  // (drizzle/institutions_short_name.sql); `name` is the legal name.
  institution: { id: string; name: string; shortName?: string | null; mascot?: string | null } | null;
  // Null for pro teams (no institution) and for imported college teams whose
  // EADA row carried no conference. The conference hangs off the TEAM, not the
  // school: a school sits in different conferences per sport.
  conference: { id: string; name: string } | null;
}

export const getTeam = (token: string | null, id: string) =>
  authGet<TeamDetail>(`/teams/${encodeURIComponent(id)}`, token);

// ---------------------------------------------------------------------------
// The team directory (GET /teams) — the Add Game type-ahead and /discover
// ---------------------------------------------------------------------------

// A directory row. Richer than the lean Team row: it carries isActive and the
// joined school so results can be disambiguated ("Tigers" — Clemson University
// (SC)). institution is null for pro teams; conference is null for pro teams
// and for the ~5.5k imported teams whose conference the import never resolved.
// gender is 'mens' | 'womens' | 'coed', null on hand-made rows; division is the
// per-team 'Division I' etc.
//
// institution.isActive is the SCHOOL's coverage, not the team's — the two are
// independent (a covered school fields sports we don't cover). Activating a team
// does drag its school active with it; /discover's admin mode reads this to show
// that.
export interface TeamSearchResult {
  id: string;
  name: string;
  sport: string;
  gender: string | null;
  division: string | null;
  level: string;
  league: string | null;
  isActive: boolean;
  institution: {
    id: string;
    name: string;
    stateCode: string | null;
    tier: InstitutionTier | null;
    isActive: boolean;
  } | null;
  conference: { id: string; name: string } | null;
}

// The bare teams row returned by PATCH /teams/:id (`.returning()`). Only what
// the admin surface reads back is typed here.
export interface UpdatedTeam {
  id: string;
  name: string;
  isActive: boolean;
  socialLinks: SocialLinks | null;
}

// Admin-only team edit. isActive is the activation switch; socialLinks merges
// ('' removes a platform). Sending isActive: true ALSO activates the team's
// school server-side — a covered team implies a covered school — so a caller
// showing school coverage should reflect that without needing a flag back.
export const updateTeam = (
  token: string,
  id: string,
  input: { isActive?: boolean; socialLinks?: SocialLinks },
) => authPatch<UpdatedTeam>(`/teams/${encodeURIComponent(id)}`, token, input);

// GET /teams filters. activeOnly defaults TRUE on the backend and every caller
// keeps it explicit: the college import left ~25.8k teams inactive, so the
// picker pins it true while /discover pins it false. A search under 2 chars is
// ignored server-side, so callers should avoid firing until 2. state/tier
// filter through the school join; conferenceId sits on the team itself.
export interface TeamSearchParams {
  search?: string;
  sport?: string;
  gender?: string;
  conferenceId?: string;
  state?: string;
  tier?: InstitutionTier;
  activeOnly?: boolean;
  limit?: number;
  offset?: number;
}

// Paged directory reads return the filtered `total` alongside the page, so a
// browse UI can render "Showing 25 of 3,412" without a second count call.
export interface Page<T> {
  items: T[];
  total: number;
}

export const searchTeams = (token: string, params: TeamSearchParams) => {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.sport) qs.set('sport', params.sport);
  if (params.gender) qs.set('gender', params.gender);
  if (params.conferenceId) qs.set('conferenceId', params.conferenceId);
  if (params.state) qs.set('state', params.state);
  if (params.tier) qs.set('tier', params.tier);
  if (params.activeOnly !== undefined) qs.set('activeOnly', String(params.activeOnly));
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset) qs.set('offset', String(params.offset));
  return authGet<Page<TeamSearchResult>>(`/teams?${qs.toString()}`, token);
};

// ---------------------------------------------------------------------------
// The school / conference graph (/schools/[id], /conferences/[id])
// ---------------------------------------------------------------------------

// institution_tier, straight off the backend enum. 'unclassified' is what the
// college import assigns an NCAA school with a missing/odd division.
export type InstitutionTier =
  | 'ncaa_d1' | 'ncaa_d2' | 'ncaa_d3' | 'naia' | 'juco' | 'high_school'
  | 'unclassified';

// A directory row from GET /institutions. Ordered active-first then name: the
// handful of schools we actually cover float above the ~2k imported ones.
export interface InstitutionSummary {
  id: string;
  name: string;
  city: string | null;
  stateCode: string | null;
  tier: InstitutionTier;
  isActive: boolean;
  teamCount: number;
}

// One team on a school page. conference is null when the imported row carried
// none; division is the per-team 'Division I' etc. (the school's tier is the
// summary of those). gender is 'mens' | 'womens' | 'coed', null on hand-made rows.
export interface InstitutionTeam {
  id: string;
  name: string;
  sport: string;
  gender: string | null;
  division: string | null;
  isActive: boolean;
  conference: { id: string; name: string } | null;
}

// GET /institutions/:id -- identity + every team, ordered sport then gender.
// isActive is false for every imported school: the row exists so the graph
// resolves, but we don't cover it yet. mascot is null until an AD backfills it.
export interface InstitutionDetail {
  id: string;
  name: string;
  city: string | null;
  stateCode: string | null;
  website: string | null;
  mascot: string | null;
  tier: InstitutionTier;
  isActive: boolean;
  teams: InstitutionTeam[];
}

export const getInstitution = (token: string | null, id: string) =>
  authGet<InstitutionDetail>(`/institutions/${encodeURIComponent(id)}`, token);

// The bare institutions row returned by PATCH /institutions/:id (`.returning()`).
// Only the fields the admin surface reads back are typed here.
export interface UpdatedInstitution {
  id: string;
  name: string;
  city: string | null;
  stateCode: string | null;
  tier: InstitutionTier;
  mascot: string | null;
  website: string | null;
  isActive: boolean;
}

// Admin-only school edit. isActive is the activation switch — flipping it true
// is what puts the school into the covered map (the Add Game picker, "Covered
// only"). mascot/website are the backfill that rides along with activation: the
// EADA import carries neither. Send '' for either to clear it back to null; omit
// a field to leave it untouched. An empty body is a 400.
//
// Activation does not cascade in either direction: it never touches the school's
// teams (activate those one at a time), and deactivating only hides the school
// from activeOnly reads — in-flight games and assignments are untouched.
export const updateInstitution = (
  token: string,
  id: string,
  input: { isActive?: boolean; mascot?: string; website?: string },
) => authPatch<UpdatedInstitution>(
  `/institutions/${encodeURIComponent(id)}`,
  token,
  input,
);

// School directory. A search under 2 chars is ignored server-side; limit is
// capped at 100 (default 25) and offset pages through the rest. Returns
// { items, total } — total counts the whole filtered set, not the page.
// activeOnly defaults FALSE here (the opposite of GET /teams): nearly every
// imported school is inactive, so a school browse must show them by default.
export const getInstitutions = (
  token: string,
  params: {
    search?: string;
    state?: string;
    tier?: InstitutionTier;
    activeOnly?: boolean;
    limit?: number;
    offset?: number;
  } = {},
) => {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.state) qs.set('state', params.state);
  if (params.tier) qs.set('tier', params.tier);
  if (params.activeOnly !== undefined) qs.set('activeOnly', String(params.activeOnly));
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset) qs.set('offset', String(params.offset));
  const q = qs.toString();
  return authGet<Page<InstitutionSummary>>(`/institutions${q ? `?${q}` : ''}`, token);
};

// A directory row from GET /conferences. tier is nullable and is in practice
// NULL for all 146 imported conferences -- the import hangs the conference off
// the team and never sets a conference tier. Callers must hide the badge when
// it's absent rather than render an empty pill.
export interface ConferenceSummary {
  id: string;
  name: string;
  tier: InstitutionTier | null;
  memberCount: number;
}

// A member row on a conference page: a TEAM, joined to its school. institution
// is null only if a team somehow carries a conference but no school (a data bug
// -- the join is null-safe so one bad row can't blank the page).
export interface ConferenceMember {
  teamId: string;
  teamName: string;
  sport: string;
  gender: string | null;
  division: string | null;
  isActive: boolean;
  institution: { id: string; name: string; stateCode: string | null } | null;
}

// GET /conferences/:id -- identity + members, ordered institution name then sport.
export interface ConferenceDetail {
  id: string;
  name: string;
  tier: InstitutionTier | null;
  members: ConferenceMember[];
}

export const getConference = (token: string, id: string) =>
  authGet<ConferenceDetail>(`/conferences/${encodeURIComponent(id)}`, token);

export const getConferences = (
  token: string,
  params: { search?: string; limit?: number } = {},
) => {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  const q = qs.toString();
  return authGet<ConferenceSummary[]>(`/conferences${q ? `?${q}` : ''}`, token);
};

// A roster row as returned by GET /athletes?teamId= (athletes.service.ts
// listByTeam). name is composed server-side (first + last); position/classYear/
// jerseyNumber/avatarUrl are all nullable (unset columns / no avatar). Ordered
// by last then first name. Open to every authenticated role incl. viewer.
export interface TeamRosterAthlete {
  id: string;
  name: string;
  position: string | null;
  classYear: string | null;
  jerseyNumber: string | null;
  avatarUrl: string | null;
}

// The team's roster, for the team hub's roster grid. Each card links to the
// athlete's public profile (/athletes/[id]).
export const getTeamRoster = (token: string, teamId: string) =>
  authGet<TeamRosterAthlete[]>(
    `/athletes?teamId=${encodeURIComponent(teamId)}`,
    token,
  );

// Create a team (admin/manager/field_rep). A duplicate name within the sport
// returns 409 -> "409 <message>", shown inline by the Add Game form.
export const createTeam = (token: string, input: CreateTeamInput) =>
  authPost<Team>('/teams', token, input);

// Create a game. Same roles as team create; returns the bare event row.
export const createEvent = (token: string, input: CreateEventInput) =>
  authPost<CreatedEvent>('/events', token, input);

// Create an assignment: a manager assigns a rep (input.repId) or self-claims a
// game (repId omitted). A self-claim lands in the caller's own My Games; a
// duplicate assignment comes back 409 -> "409 <message>", shown inline.
export const createAssignment = (token: string, input: CreateAssignmentInput) =>
  authPost<AssignmentRow>('/assignments', token, input);

// ---------------------------------------------------------------------------
// COVERAGE — covered games nobody is on yet. Feeds the band on /field-reps.
//
// COVERAGE, NOT REGION, AND THE NAME IS THE DECISION. A manager owns the REPS
// WHO REPORT TO THEM (field_reps.manager_id), not a territory: a geographic
// region could span three managers with no single owner, and the data to draw
// one does not exist. Measured 2026-08-15 — rep_territories 0 rows,
// events.market_id 0 of 486, teams.market_id 0 of 26,011,
// institutions.market_id 0 of 2,013, field_reps.home_market_id 0 of 15.
//
// FOUR MODULES HAVE NOW REACHED THAT CONCLUSION INDEPENDENTLY: the assignment
// claim fence ("MARKET SCOPING IS UNIMPLEMENTABLE"), scout-cards ("territory
// gating is not implementable at all today"), the Call auto-draft recon, and
// this. It is written here so the fifth reader finds a decision rather than
// rediscovering it — if this field were called `region`, they would go looking
// for territory data that has never existed.
// ---------------------------------------------------------------------------
export interface CoverageGame {
  id: string;
  sport: string;
  venue: string | null;
  scheduledAt: string;
  startTimeTba?: boolean | null;   // a date with no start time (startLabel)
  homeTeam: string | null;
  awayTeam: string | null;
}

export interface CoverageList {
  // 'platform' — every unstaffed covered game, not just the caller's. Echoed by
  // the server so this client cannot label them as the manager's own; nothing
  // relates a game to a manager. See AssignmentsService.listUnstaffedCoverage.
  scope: 'platform';
  items: CoverageGame[];
}

export const getCoverageGames = (token: string) =>
  authGet<CoverageList>('/assignments/coverage', token);

// Advertisers to populate the Log a Sale dropdown (and to resolve businessName
// for ad-order listings, which carry only advertiserId).
export const getAdvertisers = (token: string) =>
  authGet<Advertiser[]>('/advertisers', token);

// Create an advertiser (name-only from the inline creator). A duplicate
// businessName returns 409 -> "409 <message>", shown inline.
export const createAdvertiser = (token: string, input: CreateAdvertiserInput) =>
  authPost<Advertiser>('/advertisers', token, input);

// Active ad packages to populate the (optional) package dropdown; selecting one
// pre-fills the order amount from its price.
export const getAdPackages = (token: string) =>
  authGet<AdPackage[]>('/ad-packages', token);

// The caller's own ad orders (a rep's logged sales), for the My Sales section.
export const getMyAdOrders = (token: string) =>
  authGet<AdOrder[]>('/ad-orders/mine', token);

// Manager/admin drill-down: one rep's ad orders (repId is a field_reps id). A
// manager is limited to their roster -- a rep off it comes back 403 ->
// "403 <message>"; the drill-down handles that without blanking the page.
export const getRepAdOrders = (token: string, repId: string) =>
  authGet<AdOrder[]>(`/ad-orders?repId=${encodeURIComponent(repId)}`, token);

// Log a sale: creates the ad order and its commission atomically. A field_rep's
// sale is always credited to themselves (backend-enforced). Send status "active".
export const createAdOrder = (token: string, input: CreateAdOrderInput) =>
  authPost<AdOrder>('/ad-orders', token, input);

// The presenting sponsor for a game (or null when none). Open to every role
// incl. viewer, so the fan-facing game page can render the "Presented by" strip.
export const getEventSponsorship = (token: string, eventId: string) =>
  authGet<Sponsorship | null>(
    `/sponsorships?eventId=${encodeURIComponent(eventId)}`,
    token,
  );

// Link an ad order to a game as its presenting sponsor. A rep may only use their
// own orders (enforced server-side); a game that already has a sponsor comes
// back 409 -> "409 This game already has a presenting sponsor", shown inline.
export const createSponsorship = (
  token: string,
  input: CreateSponsorshipInput,
) => authPost<Sponsorship>('/sponsorships', token, input);

// Remove a sponsorship. Permissions are enforced server-side (the rep who
// attached it, or staff); a foreign one surfaces as "<status> <message>".
export const deleteSponsorship = (token: string, id: string) =>
  authDelete(`/sponsorships/${id}`, token);

// ---- Live events: the courtside play-by-play stream on a game ----

// The live_event type enum on the backend. Each carries a small typed payload
// (see LiveEvent.payload) validated server-side. score_update ALSO syncs the
// events row scoreboard, so a fan poll sees the new score without a separate
// result save.
export type LiveEventType =
  | 'score_update'
  | 'period'
  | 'big_play'
  | 'timeout'
  | 'sponsor_spot'
  | 'status_note';

// A live_events row as returned by POST/GET /events/:id/live-events. payload is
// a per-type bag (the backend validates the shape for each type): score_update
// { homeScore, awayScore }, period { label }, big_play { text }, sponsor_spot
// { sponsorshipId }, timeout/status_note free-form. Typed loosely as optional
// fields so read sites can pull what a given type carries without a cast.
// createdAt is a timestamptz string WITH offset -- echo it back verbatim as the
// ?after= cursor (don't reformat it).
export interface LiveEvent {
  id: string;
  eventId: string;
  type: LiveEventType;
  payload: {
    homeScore?: number;
    awayScore?: number;
    label?: string;
    text?: string;
    sponsorshipId?: string;
    [key: string]: unknown;
  };
  createdAt: string;
}

// POST /events/:id/live-events body. payload rules per type are enforced on the
// backend; a bad shape comes back 400 -> "400 <message>". timeout/status_note
// take an optional free payload, so payload is optional here.
export interface CreateLiveEventInput {
  type: LiveEventType;
  payload?: Record<string, unknown>;
}

// The game's play-by-play, ascending, <=200 rows, open to all roles. Poll by
// passing the LAST seen event's createdAt as `after` (verbatim -- it includes
// the timezone offset); with no cursor this returns the full history so the fan
// feed can seed itself before it starts polling.
export const getLiveEvents = (token: string, eventId: string, after?: string) =>
  authGet<LiveEvent[]>(
    `/events/${eventId}/live-events${
      after ? `?after=${encodeURIComponent(after)}` : ''
    }`,
    token,
  );

// Emit one live event (admin or the assigned rep/manager). Returns the created
// row -- the console reconciles its optimistic score from the echoed payload.
export const createLiveEvent = (
  token: string,
  eventId: string,
  input: CreateLiveEventInput,
) => authPost<LiveEvent>(`/events/${eventId}/live-events`, token, input);

// Retract a live event (the emitter or an admin). 204, no body. NOTE the fan
// cursor poller can't see a deletion, so a retracted event lingers on already-
// loaded fan pages until reload -- an accepted v1 limitation.
export const deleteLiveEvent = (
  token: string,
  eventId: string,
  liveEventId: string,
) => authDelete(`/events/${eventId}/live-events/${liveEventId}`, token);

// ---- Applications: the public recruiting intake + the staff review queue ----

// The rep_status enum on the backend (field_reps.status). 'onboarding' gates a
// newly-approved rep behind training; 'active' unlocks their games portal.
export type RepStatus =
  | 'applicant'
  | 'onboarding'
  | 'active'
  | 'paused'
  | 'offboarded';

// A full applications row as returned by GET /applications (staff only). track
// maps 1:1 onto field_reps.kind and a role code. reviewedBy/reviewedAt/
// createdUserId are null until a staffer approves/rejects; createdUserId is the
// new sign-in id, present only after approval. Mirrors applications.service.ts.
export interface Application {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  city: string;
  state: string;
  track: 'field_rep' | 'regional_manager';
  hasSmartphone: boolean;
  pitch: string;
  resumeUrl: string | null;
  status: 'submitted' | 'approved' | 'rejected';
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdUserId: string | null;
  createdAt: string;
}

// POST /applications body (mirrors createApplicationSchema). The only
// unauthenticated write in the app. pitch must be >= 30 chars; resumeUrl, when
// present, must be an http(s) URL. phone/resumeUrl are optional.
export interface ApplyInput {
  fullName: string;
  email: string;
  phone?: string;
  city: string;
  state: string;
  track: 'field_rep' | 'regional_manager';
  hasSmartphone: boolean;
  pitch: string;
  resumeUrl?: string;
}

// POST /applications/:id/approve body (mirrors approveApplicationSchema).
// managerId (a regional_manager rep row) hangs the new rep under that manager;
// omit it and the approving manager auto-becomes the rep's manager.
export interface ApproveApplicationInput {
  managerId?: string;
  commissionRate?: number;
}

// The zod flatten() shape the API returns on a 400 from the create route
// (BadRequestException(error.flatten())). createApplication throws this so the
// apply form can render fieldErrors inline against each input.
export class ApplyValidationError extends Error {
  fieldErrors: Record<string, string[]>;
  formErrors: string[];
  constructor(fieldErrors: Record<string, string[]>, formErrors: string[]) {
    super(formErrors[0] ?? 'Please fix the highlighted fields.');
    this.name = 'ApplyValidationError';
    this.fieldErrors = fieldErrors;
    this.formErrors = formErrors;
  }
}

// PUBLIC create -- no token. A 400 (zod) throws ApplyValidationError with the
// per-field messages; a 409 (duplicate application OR an email that already has
// an account) throws the shared "409 <message>" Error the form turns into a
// "Sign in" nudge. Returns only { id, status } on success.
export async function createApplication(
  input: ApplyInput,
): Promise<{ id: string; status: string }> {
  const res = await fetch(`${BASE}/applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (res.ok) return res.json();
  if (res.status === 400) {
    const body = await res.json().catch(() => null);
    if (body && (body.fieldErrors || body.formErrors)) {
      throw new ApplyValidationError(body.fieldErrors ?? {}, body.formErrors ?? []);
    }
  }
  throw await toError(res);
}

// Staff review queue: full rows, newest first. Defaults to status=submitted on
// the backend when no filter is given (admin, regional_manager).
export const getApplications = (token: string, status?: Application['status']) =>
  authGet<Application[]>(
    `/applications${status ? `?status=${status}` : ''}`,
    token,
  );

// Approve -> stands up the account (user + rep + role) and returns the updated
// application plus { userId, tempPassword } -- the sign-in credentials staff
// hand off to the applicant. tempPassword is shown once (never returned again).
export const approveApplication = (
  token: string,
  id: string,
  input: ApproveApplicationInput,
) =>
  authPost<Application & { userId: string; tempPassword: string }>(
    `/applications/${id}/approve`,
    token,
    input,
  );

// Reject -> stamps status + reviewer. No body; returns the updated application.
export const rejectApplication = (token: string, id: string) =>
  authPost<Application>(`/applications/${id}/reject`, token, {});

// Update a field_rep's status (admin, regional_manager). Used by the roster's
// "Activate" action to move an onboarding rep to 'active' (which also stamps
// onboardedAt server-side). Returns the updated field_reps row.
export const updateFieldRepStatus = (
  token: string,
  id: string,
  status: RepStatus,
) => authPatch<FieldRep>(`/field-reps/${id}/status`, token, { status });

// ---- LTI: one-time launch into the Academy (Moodle) ----

// GET /lti/launch/ticket (Bearer; caller needs a rep profile or admin) returns
// an absolute, one-time launch URL (60s expiry). Opening it in a browser tab
// runs the full LTI redirect chain and lands the user signed in inside Moodle.
export interface LtiLaunchTicket {
  url: string;
}

// Mint a launch ticket for the signed-in rep. A caller with no rep profile
// comes back 403 -> "403 <message>"; callers fall back to the plain Moodle URL.
export const getLtiLaunchTicket = (token: string) =>
  authGet<LtiLaunchTicket>('/lti/launch/ticket', token);

// ---- Game photos: correspondent upload + fan gallery (S3-style presigned PUT) ----

// A confirmed game photo as returned by GET /media?purpose=game_photo. publicUrl
// is the CDN/bucket URL used directly as the <img> src; uploaderUserId is a bare
// user id, matched against the signed-in user to decide who may delete a tile.
export interface GamePhoto {
  id: string;
  publicUrl: string;
  createdAt: string;
  uploaderUserId: string;
}

// POST /media/presign response. uploadUrl is a short-lived (10-min) presigned PUT
// bound to the exact contentType sent below; publicUrl is where the confirmed
// image will live; mediaId is the row to confirm/delete.
export interface PresignResponse {
  uploadUrl: string;
  publicUrl: string;
  mediaId: string;
}

// Ask the API for a presigned upload slot for a game photo. purpose is fixed to
// "game_photo"; the backend enforces jpeg/png/webp, <=10MB, and that the caller
// is assigned to the event (else 403/400 -> "<status> <message>").
export const presignGamePhoto = (
  token: string,
  input: { fileName: string; contentType: string; sizeBytes: number; eventId: string },
) =>
  authPost<PresignResponse>('/media/presign', token, {
    purpose: 'game_photo',
    ...input,
  });

// Raw PUT of the file bytes to the presigned uploadUrl. This does NOT go through
// the API base and carries NO Authorization header -- the URL itself is the
// credential. The Content-Type MUST match the one sent to presign or the signed
// URL rejects it. A non-2xx (expired/mismatched) surfaces as "<status> upload".
export async function uploadToPresignedUrl(
  uploadUrl: string,
  file: Blob,
  contentType: string,
): Promise<void> {
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: file,
  });
  if (!res.ok) throw new Error(`${res.status} upload failed`);
}

// Confirm an uploaded photo (POST /media/:id/confirm) so it becomes visible in
// GET /media. The success body isn't relied on (may be 200+json or 204), so this
// resolves to void -- callers already hold publicUrl/mediaId from presign.
export async function confirmMedia(token: string, mediaId: string): Promise<void> {
  const res = await fetch(`${BASE}/media/${mediaId}/confirm`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({}),
  });
  if (!res.ok) throw await toAuthError(res);
}

// Confirmed photos for a game, viewer-allowed (any authenticated role). Used by
// the fan gallery and the workspace grid.
export const getGamePhotos = (token: string, eventId: string) =>
  authGet<GamePhoto[]>(
    `/media?eventId=${encodeURIComponent(eventId)}&purpose=game_photo`,
    token,
  );

// Delete a photo (uploader or admin, enforced server-side). 204, no body.
export const deleteMedia = (token: string, mediaId: string) =>
  authDelete(`/media/${mediaId}`, token);

// ---- NIL Phase 1: athlete deliverables + wallet, staff review queue + pools ----

// The money math stamped on a deliverable when it's approved: the gross (the
// deliverable's value), the platform fee taken from the school's pool, and the
// net credited to the athlete. All *_Cents are integer cents (divide by 100 at
// the render boundary); releasedAt is a timestamptz ISO string.
export interface NilRelease {
  grossCents: number;
  feeCents: number;
  netCents: number;
  releasedAt: string;
}

// A deliverable as returned by GET /nil/my-deliverables (the athlete's own).
// status walks assigned -> submitted -> approved. proofMediaId/proofPublicUrl are
// the confirmed proof upload attached at submit (null on an unstarted assigned
// card); reviewNote carries a staffer's send-back note on a returned (assigned)
// card. release is non-null only once approved.
export interface NilDeliverable {
  id: string;
  title: string;
  description: string | null;
  valueCents: number;
  status: 'assigned' | 'submitted' | 'approved';
  proofNote: string | null;
  reviewNote: string | null;
  submittedAt: string | null;
  createdAt: string;
  proofMediaId: string | null;
  proofPublicUrl: string | null;
  release: NilRelease | null;
  // Whether an approved/submitted deliverable is surfaced on the athlete's public
  // profile reel. Toggled at submit (showOnProfile on submit) or later via
  // setDeliverablePublicity. Only 'approved' + true items actually appear on the
  // profile, but the flag rides on every deliverable so the UI can reflect it.
  showOnProfile: boolean;
}

// One row in the athlete's wallet release history. Carries the same money math
// as a deliverable's release, plus the deliverable's title/id for the list (both
// optional -- the wallet is rendered defensively against the backend shape).
export interface NilWalletRelease extends NilRelease {
  id?: string;
  deliverableId?: string;
  title?: string | null;
}

// GET /nil/my-wallet (athlete). ledgerOnly is true in Phase 1 -- payouts are
// tracked here, not processed -- and the wallet caption is honest about that.
// totalNetCents is the sum of every release's net.
export interface NilWallet {
  totalNetCents: number;
  ledgerOnly: boolean;
  releases: NilWalletRelease[];
}

// A row in the staff NIL review queue (GET /nil/review-queue), one per submitted
// deliverable awaiting a decision. Carries the athlete's name, the value, and the
// proof (public URL + note) so a card renders without a follow-up lookup.
// institutionId, when present, is used to look up the pool's platform fee rate
// for the approve preview.
export interface NilReviewItem {
  id: string;
  title: string;
  description: string | null;
  // The submitting athlete: id (for a profile link) + first/last name, as the
  // review-queue query returns them (athletes is inner-joined, so athleteId is
  // always present; the names are non-null columns). Compose the display name at
  // the render boundary.
  athleteId: string;
  athleteFirstName: string | null;
  athleteLastName: string | null;
  valueCents: number;
  proofPublicUrl: string | null;
  proofNote: string | null;
  submittedAt: string | null;
  institutionId?: string | null;
}

// POST /nil/deliverables/:id/approve response: the updated deliverable plus the
// release math just stamped. A pool without enough balance comes back 409
// "Insufficient pool funds" -> surfaced as "409 <message>".
export interface NilApproveResponse {
  deliverable: NilDeliverable;
  release: NilRelease;
}

// GET /nil/pools/:institutionId (staff + that school's athletes). platformFeeRate
// is a fraction (0.15 = 15%); balanceCents is the pool's remaining balance. A
// school with no pool yet comes back with id null (zero-state). contributions/
// releases aren't rendered here (only the fee rate feeds the approve preview), so
// they're typed loosely.
export interface NilPool {
  id: string | null;
  balanceCents: number;
  platformFeeRate: number;
  contributions: Array<Record<string, unknown>>;
  releases: Array<Record<string, unknown>>;
}

// The athlete's own deliverables, any status, for the My NIL assignments board.
export const getMyDeliverables = (token: string) =>
  authGet<NilDeliverable[]>('/nil/my-deliverables', token);

// Submit a deliverable for review (assigned -> submitted). proofMediaId must be a
// CONFIRMED media_uploads row (purpose 'nil_proof'); a non-owner gets 403 and a
// non-assigned/unconfirmed proof a 409/400 -- all "<status> <message>". Returns
// the updated deliverable.
export const submitDeliverable = (
  token: string,
  id: string,
  input: { proofMediaId: string; proofNote?: string; showOnProfile?: boolean },
) => authPost<NilDeliverable>(`/nil/deliverables/${id}/submit`, token, input);

// Toggle whether a submitted/approved deliverable shows on the athlete's public
// profile reel (athlete owner only). Optimistic on the client; returns the
// updated deliverable. A non-owner gets 403 -> "403 <message>".
export const setDeliverablePublicity = (
  token: string,
  id: string,
  showOnProfile: boolean,
) =>
  authPatch<NilDeliverable>(`/nil/deliverables/${id}/publicity`, token, {
    showOnProfile,
  });

// The athlete's wallet: total net earned + the release ledger.
export const getMyWallet = (token: string) =>
  authGet<NilWallet>('/nil/my-wallet', token);

// Staff NIL review queue: submitted deliverables awaiting a decision (admin,
// regional_manager). A caller without that gate gets 403.
export const getNilReviewQueue = (token: string) =>
  authGet<NilReviewItem[]>('/nil/review-queue', token);

// Approve a submitted deliverable -> releases the funds and returns the deliverable
// + release math. 409 "Insufficient pool funds" when the pool can't cover it.
export const approveDeliverable = (token: string, id: string) =>
  authPost<NilApproveResponse>(`/nil/deliverables/${id}/approve`, token, {});

// Return a submitted deliverable to the athlete (submitted -> assigned) with an
// optional feedback note shown as an "editor's note" style callout on their card.
export const returnDeliverable = (
  token: string,
  id: string,
  input: { note?: string },
) => authPost<NilDeliverable>(`/nil/deliverables/${id}/return`, token, input);

// A school's NIL pool (staff + that school's athletes). Used by the review queue
// to read platformFeeRate for the approve preview.
export const getNilPool = (token: string, institutionId: string) =>
  authGet<NilPool>(`/nil/pools/${institutionId}`, token);

// Presign an upload slot for an NIL proof (image, video/mp4, or pdf, <=50MB --
// backend-enforced). Same presign -> PUT -> confirm chain as game photos, just a
// different purpose; reuse uploadToPresignedUrl(WithProgress) + confirmMedia.
export const presignNilProof = (
  token: string,
  input: { fileName: string; contentType: string; sizeBytes: number },
) =>
  authPost<PresignResponse>('/media/presign', token, {
    purpose: 'nil_proof',
    ...input,
  });

// Same raw presigned PUT as uploadToPresignedUrl, but over XMLHttpRequest so the
// caller can render a real upload progress bar (fetch can't report upload
// progress). onProgress is called with an integer 0-100. No Authorization header
// -- the URL is the credential -- and the Content-Type MUST match presign.
export function uploadToPresignedUrlWithProgress(
  uploadUrl: string,
  file: Blob,
  contentType: string,
  onProgress?: (pct: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`${xhr.status} upload failed`));
    };
    xhr.onerror = () => reject(new Error('upload failed'));
    xhr.send(file);
  });
}

// ---- Athlete public profile: the social-style profile aggregate + owner edits ----

// GET /athletes/:id/profile (any authenticated role incl. viewer). A read-only
// aggregate assembled server-side from a few focused queries. EVERY URL field is
// null-safe (leftJoins), and NOTHING private leaks here -- no user_id, email, or
// money (the reel is the opted-in public subset only). Mirrors
// athletes.service.ts getProfile(). team/institution are null when unset.
export interface AthleteProfile {
  identity: {
    id: string;
    firstName: string;
    lastName: string;
    bio: string | null;
    jerseyNumber: string | null;
    position: string | null;
    classYear: string | null;
    avatarUrl: string | null;
    coverUrl: string | null;
    // Normalized social profile URLs, present platforms only (see SocialLinks).
    socialLinks: SocialLinks;
    team: { id: string; name: string; sport: string } | null;
    institution: { id: string; name: string } | null;
  };
  stats: {
    deliverablesCompleted: number;
    articlesCount: number;
    teamGamesCount: number;
  };
  // The public content reel: approved deliverables the athlete opted to show.
  // proofContentType (e.g. 'image/jpeg', 'video/mp4', 'application/pdf') tells
  // the UI how to render the proof; proofPublicUrl is the media. NO money here.
  reel: Array<{
    id: string;
    title: string;
    releasedAt: string | null;
    proofPublicUrl: string | null;
    proofContentType: string | null;
  }>;
  // Published articles tagged to this athlete, for linking to /articles/[id].
  articles: Array<{ id: string; title: string; publishedAt: string | null }>;
  // The team's last 5 final games, both side names + scores, for /games/[id].
  recentGames: Array<{
    id: string;
    homeTeamName: string | null;
    awayTeamName: string | null;
    homeScore: number | null;
    awayScore: number | null;
    scheduledAt: string;
    startTimeTba?: boolean | null;   // a date with no start time (startLabel)
  }>;
}

// The public profile aggregate for one athlete. Open to every authenticated role
// (viewers/fans included). A bad id is a 404 -> "404 Athlete not found".
export const getAthleteProfile = (token: string, id: string) =>
  authGet<AthleteProfile>(`/athletes/${id}/profile`, token);

// GET /athletes/me (athlete-only) -> the caller's OWN athlete id. The one read
// that maps the signed-in user to their athlete row, so an athlete can link to
// and detect their own public profile (the profile read omits user_id by
// design). A caller with no athlete row (e.g. a bare admin) gets 404; callers
// treat that as "not an athlete" and simply hide the self-profile affordances.
export const getMyAthleteId = (token: string) =>
  authGet<{ athleteId: string }>('/athletes/me', token);

// PATCH /athletes/:id body (mirrors updateAthleteSchema). The athlete owner or an
// admin may send any subset; the backend requires at least one field. bio caps at
// 1000 chars ('' is a legit clear); jerseyNumber at 4; the media ids must be
// CONFIRMED uploads owned by the caller with purpose athlete_avatar/athlete_cover.
export interface UpdateAthleteInput {
  bio?: string;
  jerseyNumber?: string;
  avatarMediaId?: string;
  coverMediaId?: string;
  // Partial map of platform -> handle-or-URL. '' deletes a link; absent keys are
  // left untouched (backend merges). Values are validated/normalized server-side;
  // a bad value comes back 400 with per-field messages under fieldErrors.socialLinks.
  socialLinks?: SocialLinks;
}

// The zod flatten() body the athlete PATCH returns on a 400 (same shape as
// ApplyValidationError). socialLinks sub-errors collapse to fieldErrors.socialLinks
// as an array of messages, each prefixed with its platform label ("Instagram ...")
// so the edit form can map them back to the right input.
export class AthleteUpdateValidationError extends Error {
  fieldErrors: Record<string, string[]>;
  formErrors: string[];
  constructor(fieldErrors: Record<string, string[]>, formErrors: string[]) {
    super(formErrors[0] ?? 'Please fix the highlighted fields.');
    this.name = 'AthleteUpdateValidationError';
    this.fieldErrors = fieldErrors;
    this.formErrors = formErrors;
  }
}

// The bare athletes row returned by PATCH /athletes/:id (`.returning()`). Only
// the fields the edit surface reads back after a save are typed here; a foreign
// profile or bad media id surfaces as "<status> <message>".
export interface UpdatedAthlete {
  id: string;
  bio: string | null;
  jerseyNumber: string | null;
  avatarMediaId: string | null;
  coverMediaId: string | null;
  // The merged social map after the PATCH (normalized URLs, present keys only).
  socialLinks: SocialLinks;
}

// Edit one's own athlete profile (owner-or-admin, enforced server-side). Send
// only changed fields; an empty body is a 400. A zod 400 (e.g. a bad social link)
// throws AthleteUpdateValidationError with per-field messages so the edit form can
// render them inline; any other failure surfaces as the shared "<status> <message>".
export async function updateAthlete(
  token: string,
  id: string,
  input: UpdateAthleteInput,
): Promise<UpdatedAthlete> {
  const res = await fetch(`${BASE}/athletes/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  if (res.ok) return res.json();
  if (res.status === 400) {
    const body = await res.json().catch(() => null);
    if (body && (body.fieldErrors || body.formErrors)) {
      throw new AthleteUpdateValidationError(body.fieldErrors ?? {}, body.formErrors ?? []);
    }
  }
  throw await toAuthError(res);
}

// Presign an upload slot for a profile avatar (image, <=5MB) or cover (image,
// <=10MB) -- backend-enforced, athlete-only. Same presign -> PUT -> confirm chain
// as game photos / NIL proofs; reuse uploadToPresignedUrlWithProgress +
// confirmMedia, then PATCH the athlete with the returned mediaId.
export const presignAthleteImage = (
  token: string,
  purpose: 'athlete_avatar' | 'athlete_cover',
  input: { fileName: string; contentType: string; sizeBytes: number },
) => authPost<PresignResponse>('/media/presign', token, { purpose, ...input });

// ---- Follows: follow athletes/teams/correspondents; personalized feed + suggestions ----

// The three things a user can follow. correspondent is followable via the API but
// has no dedicated page in this app yet, so no hero Follow button hosts it here.
export type FollowTargetType = 'athlete' | 'team' | 'correspondent';

// GET /follows/mine — the caller's follows, enriched and discriminated on
// targetType. Every entry carries followId + createdAt; the per-type fields
// identify the target and label it in the UI. URL fields are null-safe.
export type FollowMineEntry =
  | {
      targetType: 'athlete';
      followId: string;
      createdAt: string;
      athleteId: string;
      name: string;
      avatarUrl: string | null;
      teamName: string | null;
    }
  | {
      targetType: 'team';
      followId: string;
      createdAt: string;
      teamId: string;
      name: string;
      sport: string;
      institutionName: string | null;
    }
  | {
      targetType: 'correspondent';
      followId: string;
      createdAt: string;
      repId: string;
      displayName: string;
    };

// GET /follows/suggestions — the same shape as /mine plus a human-readable reason
// ("On a team you follow", etc.). Assignable to FollowMineEntry, so the shared
// FollowButton / carousel helpers accept a suggestion directly.
export type FollowSuggestion = FollowMineEntry & { reason: string };

// GET /follows/feed — the personalized content stream, discriminated on kind,
// newest-first and capped at 50. source is the follow that surfaced the entry
// (e.g. { type: 'team', name: 'Lincoln Lions' }) for the "via …" tag.
export type FollowFeedEntry =
  | {
      kind: 'game';
      id: string;
      matchup: string;
      homeTeamId: string | null;
      awayTeamId: string | null;
      homeScore: number | null;
      awayScore: number | null;
      status: 'scheduled' | 'live' | 'final' | 'postponed' | 'canceled';
      scheduledAt: string;
      startTimeTba?: boolean | null;   // a date with no start time (startLabel)
      source: { type: FollowTargetType; name: string };
    }
  | {
      kind: 'article';
      id: string;
      title: string;
      publishedAt: string | null;
      eventId: string | null;
      source: { type: FollowTargetType; name: string };
    };

// The POST/DELETE body — the target to (un)follow.
export interface FollowTargetInput {
  targetType: FollowTargetType;
  targetId: string;
}

// The stable target id out of a discriminated mine/suggestion entry (the id the
// follow rows on, per type). Used to key the carousel and build follow bodies.
export function followTargetId(
  entry: FollowMineEntry | FollowSuggestion,
): string {
  switch (entry.targetType) {
    case 'athlete':
      return entry.athleteId;
    case 'team':
      return entry.teamId;
    case 'correspondent':
      return entry.repId;
  }
}

// The display label out of a discriminated mine/suggestion entry.
export function followTargetName(
  entry: FollowMineEntry | FollowSuggestion,
): string {
  return entry.targetType === 'correspondent' ? entry.displayName : entry.name;
}

// The caller's follows, enriched. Fetch ONCE per session and share (see
// follows-context.tsx) — never per Follow button.
export const getMyFollows = (token: string) =>
  authGet<FollowMineEntry[]>('/follows/mine', token);

// The personalized content stream from everything the caller follows.
export const getFollowFeed = (token: string) =>
  authGet<FollowFeedEntry[]>('/follows/feed', token);

// Who to follow next — /mine-shaped entries each with a reason string.
export const getFollowSuggestions = (token: string) =>
  authGet<FollowSuggestion[]>('/follows/suggestions', token);

// The follower count for one target, for the "N followers" line beside a button.
export const getFollowCount = (
  token: string,
  targetType: FollowTargetType,
  targetId: string,
) =>
  authGet<{ count: number }>(
    `/follows/count?targetType=${targetType}&targetId=${encodeURIComponent(
      targetId,
    )}`,
    token,
  );

// POST /follows — idempotent 200 (re-following is a no-op), so the body isn't
// read. Following yourself comes back 409 -> "409 <message>"; the optimistic
// toggle reverts on that.
export async function followTarget(
  token: string,
  input: FollowTargetInput,
): Promise<void> {
  const res = await fetch(`${BASE}/follows`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw await toAuthError(res);
}

// DELETE /follows — 204, no body back. Unlike the other DELETEs this one carries
// a JSON body (the target), so it can't use the shared bodyless authDelete.
export async function unfollowTarget(
  token: string,
  input: FollowTargetInput,
): Promise<void> {
  const res = await fetch(`${BASE}/follows`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw await toAuthError(res);
}

// ============================================================================
// Prediction engine — POINTS ONLY. NO CASH. NO WAGERING.
//
// Mirrors predictions.service.ts. `fan_points` is a closed-loop score with no
// monetary value: never bought, never redeemed, never cashed out. The UI
// language follows the backend's — "points", "picks", "stake". Never "bet",
// "wager", or "odds".
//
// The client NEVER sends a stake or a payout; it sends a key. All points math is
// server-side and atomic.
// ============================================================================

export type PredictionKind = 'winner' | 'yes_no' | 'over_under';
export type PredictionStatus = 'open' | 'locked' | 'resolved' | 'voided';

// 'game' = hung off an event we cover, opened courtside by a rep. 'national' = a
// house question about the wider sport ("Who wins the NBA Finals?"), tied to no
// game and opened by admin/RM only.
export type PredictionScope = 'game' | 'national';

// A pick's outcome is DERIVED on the backend from its parent's status and its
// payout (outcomeOf) — it is not a stored column. 'refunded' is a voided
// question (payout stays null); 'lost' is a resolved one that paid 0.
export type PickOutcome = 'pending' | 'won' | 'lost' | 'refunded';

// An option as the fan-facing board returns it: the stored {key,label} plus the
// crowd's distribution. `share` is a 0–1 fraction (4dp), already divided by
// totalPicks server-side — 0 when nobody has picked yet.
export interface PredictionOption {
  key: string;
  label: string;
  count: number;
  share: number;
}

// Everything a board row carries REGARDLESS of scope — the exact shape of the
// backend's `withPickData()`, which is scope-blind on purpose so a question
// reads identically on the per-game board and the National Board. The two
// concrete boards below each add only the fields their own read layers on top.
//
// This is what the shared PickCard renders (see predictions.tsx): a card that
// took the game board's `Prediction` couldn't show a national question, whose
// row has no eventId at all.
export interface PredictionBase {
  id: string;
  question: string;
  kind: PredictionKind;
  // `numeric` at rest, so a STRING over the wire (over_under only, else null).
  // Display-only here — never do math on it, same rule as money.
  line: string | null;
  stake: number;
  status: PredictionStatus;
  opensAt: string;
  locksAt: string | null;
  resolvedAt: string | null;
  options: PredictionOption[];
  totalPicks: number;
  // Only ever set once resolved; null on open/locked/voided.
  winningKey: string | null;
  myPick: {
    pickKey: string;
    stake: number;
    // null until the question settles (and stays null on a void — that's what
    // separates 'refunded' from 'lost').
    payout: number | null;
    outcome: PickOutcome;
  } | null;
}

// GET /events/:id/predictions — one game's board, newest question first.
// eventId and entry are the two fields this board adds.
export interface Prediction extends PredictionBase {
  eventId: string;
  // The conflict-of-interest advisory — see EntryAdvisory.
  //
  // PER ROW, NOT PER RESPONSE, and that is the server's deliberate choice
  // (PredictionsService.listForEvent): this read is an ARRAY, every question on
  // it belongs to the same game, so one verdict is computed and stamped onto
  // all of them. Read it off any row; they cannot disagree.
  //
  // Which is also why wrapping this read in an envelope to carry a shared
  // `entry` would be a mistake rather than a tidy-up. The field riding on the
  // ROW is what lets usePickBoard keep `fetchRows: () => Promise<T[]>` — the
  // hook is shared with the National Board, and an envelope here would force
  // that board to wrap too or fork the hook.
  //
  // Game scope only. NationalPrediction has no `entry` and must not grow one:
  // a national question is tied to no event, so there is nothing to have a role
  // in and the gate cannot apply.
  entry: EntryAdvisory;
}

// GET /predictions/national — the fan-facing National Board. Open+locked first,
// then recently resolved, capped at 20. Every authenticated role reads it.
//
// Note the absences: NO eventId (a national question is tied to no game) and no
// 'voided' row will ever appear — the backend excludes voided from this read on
// purpose (a question staff PULLED isn't advertised to fans who never picked
// it). Fans who did pick it still see it on /predictions/my-picks as 'refunded'.
export interface NationalPrediction extends PredictionBase {
  // Echoed by the backend so a feed can mix these with game questions and tell
  // them apart without inferring it from a missing eventId.
  scope: 'national';
  // What the question is ABOUT ("NBA Finals 2026"). Required by the create DTO
  // on national scope, but the column is nullable (game rows carry null), so the
  // wire type is honest about it and the UI renders defensively.
  context: string | null;
  // The promise-to-fans settle date. A DATE ('2026-07-15'), not a datetime —
  // it's a commitment fans read, not an instant anything fires on. Optional at
  // create, so null here means "no date promised".
  resolvesBy: string | null;
  // The real staff member who opened it, by display name — not a house brand.
  openedByName: string | null;
}

// GET /predictions/open-games — the feed's "Make your picks" carousel: games
// with at least one question a fan can pick RIGHT NOW. Live games first, then
// soonest to start; capped at 12.
//
// Team names are NULLABLE (the backend left-joins them, so a game whose team row
// went missing still reaches the carousel) and there are deliberately no team
// IDs on this read — anything matching these against follows must do it by name.
export interface OpenPickGame {
  eventId: string;
  // RAW, AND THE SORT IN OpenGamesBand READS THESE AND NOTHING ELSE. With no
  // team ids on this route, matching a game against a fan's follows is a string
  // comparison against the raw name /follows/mine returns. Render from the
  // Institution fields below; compare on these. See teamLabel.
  homeTeamName: string | null;
  awayTeamName: string | null;
  // The school behind the team, when the team is one. NULL for the pro rows
  // that make up most of the schedule -- teamLabel falls back to the raw name.
  homeInstitutionName: string | null;
  awayInstitutionName: string | null;
  startTimeTba?: boolean | null;   // a date with no start time: startLabel shows the date alone
  // Only ever a game that hasn't finished — there's nothing to pick on a game
  // that's over, so the backend filters to these two.
  status: 'scheduled' | 'live';
  scheduledAt: string;
  openCount: number;
  // The cheapest way onto this game's board — what a fan needs to play.
  minStake: number;
}

// GET /predictions/for-events?eventIds=a,b,c — THE BATCH BOARD READ. The
// pickable state of many games in one request, for a surface already holding a
// page of events. Open and locked questions only; resolved/voided are history and
// this read drops them.
//
// WHY THIS EXISTS RATHER THAN A FAN-OUT: a schedule page renders 20 game rows,
// and 20 `getEventPredictions` calls per page (plus 20 more per "Show more") is
// the shape this endpoint was added to avoid. Ask once, group by eventId.
//
// TWO DIFFERENCES FROM `Prediction` (the per-game board), both deliberate on the
// server side:
//
//   • `covering` IS A BARE BOOLEAN, NOT AN `entry` ADVISORY, and this is the one
//     thing to get right when rendering it. coveringVerdict() given more than one
//     event id calls the set a slate and returns the SLATE sentence ("it would
//     change how the whole slate scores"), which is true of a pick sheet and
//     false of a schedule — nothing scores across these rows. So the server sends
//     the flag and no message, exactly as /predictions/open-games does.
//
//     RENDER IT BY GREYING THE ROW'S CONTROL, AND WRITE NO SENTENCE FOR IT. The
//     words belong to the board each row links to, whose `entry` IS single-event
//     and whose message is therefore true. Never pattern-match a local string
//     here — see the covering doctrine above `entryRefusal`. If a per-row
//     sentence is ever wanted, that is a backend change, not a local literal.
//
//   • No `entry` field at all, for the same reason. Do not pass one of these rows
//     to `entryRefusal()`; it would report a missing advisory on a read that
//     deliberately carries none.
export interface EventQuestion extends PredictionBase {
  eventId: string;
  covering: boolean;
}

// The batch read. Capped at 50 ids SERVER-SIDE, and it is a 400 rather than a
// truncation — so a caller holding more than 50 events must page rather than
// discover that the tail silently came back empty.
export const getQuestionsForEvents = (token: string, eventIds: string[]) => {
  // No request at all for an empty list: the endpoint 400s on it (an empty
  // `IN ()` is a SQL error, not an empty answer), and "nothing asked for" is
  // already the right answer to give a caller with no rows on screen.
  if (eventIds.length === 0) return Promise.resolve<EventQuestion[]>([]);
  const qs = new URLSearchParams({ eventIds: eventIds.join(',') });
  return authGet<EventQuestion[]>(`/predictions/for-events?${qs.toString()}`, token);
};

// POST /predictions body. Labels are MOSTLY server-owned: the backend takes team
// names from the event for a game `winner`, and writes "Over <line>"/"Under
// <line>"/"Yes"/"No" itself. Sending keys only keeps the server authoritative.
//
// The ONE exception is a national `winner` — there's no event to take names
// from, so the caller must supply a label per option or the board renders raw
// keys ("okc") at fans. That's the only multi-way question v1 has: 2-6 options,
// caller-keyed. Every other (scope, kind) pair keeps the closed key set.
//
// The scope split, enforced by the backend's refinement and mirrored here:
//   game     — eventId REQUIRED; context/resolvesBy rejected (the event IS the
//              context, and it resolves when the game ends).
//   national — eventId REJECTED; context REQUIRED; resolvesBy optional.
export interface CreatePredictionInput {
  // Defaulted to 'game' server-side, so an existing courtside caller that has
  // never heard of this field keeps working untouched.
  scope?: PredictionScope;
  // Required on game scope, rejected on national.
  eventId?: string;
  // Required on national scope, rejected on game.
  context?: string;
  // National only. A DATE ('2026-07-15'), never a datetime.
  resolvesBy?: string;
  question: string;
  kind: PredictionKind;
  options: Array<{ key: string; label?: string }>;
  line?: number;
  // Capped server-side at the 1,000-point starting grant: a question staked
  // above what a new fan has is unplayable by every new fan.
  stake?: number;
  locksAt?: string;
}

// POST /predictions returns the RAW prediction row — no options distribution, no
// myPick. It is not the board shape, so a caller that needs the board re-reads
// GET /events/:id/predictions rather than splicing this in.
export interface CreatedPrediction {
  id: string;
  eventId: string;
  question: string;
  kind: PredictionKind;
  status: PredictionStatus;
  stake: number;
}

// POST /predictions/:id/pick → the created pick row + the fan's NEW balance
// (authoritative, straight out of the debit). 409s: already picked, insufficient
// points, picks closed.
export interface PredictionPickResult {
  id: string;
  predictionId: string;
  pickKey: string;
  stake: number;
  balance: number;
  // Who Wins? picks left today while the daily limit is on (2026-12-29); null or
  // absent when there is no limit.
  whoWinsPicksLeft?: number | null;
}

// POST /predictions/:id/resolve → the settled row + what it paid out.
export interface ResolvedPrediction {
  id: string;
  status: PredictionStatus;
  winningKey: string | null;
  tally: { picks: number; winners: number; pointsPaid: number };
}

// POST /predictions/:id/void → the voided row + what it refunded.
export interface VoidedPrediction {
  id: string;
  status: PredictionStatus;
  tally: { refunded: number; pointsRefunded: number };
}

// GET /predictions/my-picks — the caller's wallet + full pick history,
// newest-first. `net` is what the pick did to the balance: a refund nets 0, a
// still-pending pick reads as -stake (those points ARE debited right now).
//
// Carries BOTH scopes. A national pick reports eventId: null and is captioned by
// its `context` instead — there is no game to link it to. Anything rendering a
// pick must branch on that rather than assume a game.
export interface MyPick {
  pickId: string;
  predictionId: string;
  // NULL on a national pick. Never build a /games/ link without checking.
  eventId: string | null;
  scope: PredictionScope;
  // The national caption ("NBA Finals 2026"); null on a game pick, whose event
  // is its context.
  context: string | null;
  question: string;
  kind: PredictionKind;
  pickKey: string;
  pickLabel: string;
  stake: number;
  payout: number | null;
  status: PredictionStatus;
  winningKey: string | null;
  pickedAt: string;
  resolvedAt: string | null;
  outcome: PickOutcome;
  net: number;
}

// A fan who has never picked has no wallet row, which the backend reads as the
// untouched 1,000-point starting grant — "hasn't played", not "broke".
export interface MyPicksReport {
  balance: number;
  lifetimeEarned: number;
  picks: MyPick[];
}

// GET /leaderboards/points. `pending` is event-scope only ("N picks still live").
export interface LeaderboardEntry {
  badges?: string[];   // drawn by badges.tsx
  userId: string;
  displayName: string | null;
  score: number;
  // null = not on this board at all yet (never picked / never picked on this
  // game). Deliberately NOT the same as ranking last.
  rank: number | null;
  pending?: number;
}

// `top` is the top 20 by row_number; `me` is the caller's own row, pulled
// alongside so a fan outside the cut still sees where they stand.
//
// SCOPE and METRIC are separate axes, not one union — don't collapse them.
// `scope` picks the population (everyone / one game); `metric` picks what is
// measured about them (everything earned / only what was won). The one combo
// the backend refuses is scope='event' + metric='won', which 400s: the event
// board is already net winnings on that game, so "won" has nothing to add.
export interface PointsLeaderboard {
  scope: 'global' | 'event';
  // Echoed back so the page can caption the numbers actually on screen rather
  // than the tab the fan just pressed. Event scope always echoes 'earned'.
  metric: 'earned' | 'won';
  eventId?: string;
  top: LeaderboardEntry[];
  me: LeaderboardEntry;
}

// GET /fans/:userId/points-summary — the PUBLIC card behind a leaderboard name.
// Mirrors predictions.service.ts `pointsSummary()`.
//
// Two deliberate absences, both load-bearing:
//   • No `balance`. The spendable wallet is the one number that feels private;
//     it stays on /predictions/my-picks (caller-only). `lifetimeEarned` is the
//     score and is already public on the board. `balanceHidden: true` is the
//     backend saying that omission is a decision — don't "fix" it by reaching
//     for getMyPicks() to fill a balance into this card.
//   • No pick log. This read is counts, never rows; the pick-by-pick history is
//     caller-only and lives on /picks.
export interface FanPointsSummary {
  badges?: string[];   // drawn by badges.tsx
  userId: string;
  displayName: string;
  // Same basis as the global board (lifetime_earned), so the two never disagree.
  lifetimeEarned: number;
  balanceHidden: true;
  // rank(), so ties share a number — a fan can legitimately be one of three #2s.
  globalRank: number;
  // The winnings board's pair, built from the same SQL fragment that board
  // embeds so the card and the row can't drift. NULL TOGETHER for a fan who has
  // never won — that's "off the board", not last place, and never 0/#0.
  // A card opened from the winnings board must show these two; one opened from
  // the earned board shows globalRank/lifetimeEarned. See FanCard's `board`.
  lifetimeWon: number | null;
  skillRank: number | null;
  // `refunded` is reported but excluded from totalResolved: a void has no
  // outcome, so a question staff pulled must not dent a fan's win rate.
  // totalResolved === won + lost.
  //
  // KNOWN GAP (backend P6): this counts PREDICTIONS ONLY, so on the winnings
  // board it under-reports a fan whose points came from the Arena, contests or
  // parlays — lifetimeWon can be large beside a thin W-L-R. Not fixable here.
  record: {
    won: number;
    lost: number;
    refunded: number;
    totalResolved: number;
  };
  // 0..1, or null when nothing has resolved yet — "unknown", not 0%.
  winRate: number | null;
  // Null only in the edge where a fan's picks were cascaded away with their
  // events but their wallet survived.
  firstPickAt: string | null;
  // Null = has never won one. Distinct from "won a long time ago".
  lastWonAt: string | null;
}

// Resolves to null on a 404, which means this fan has never picked (the wallet
// row is only ever created BY a pick). That's a state the card renders, not an
// error — hence authGetOrNull.
export const getFanPointsSummary = (token: string, userId: string) =>
  authGetOrNull<FanPointsSummary>(
    `/fans/${encodeURIComponent(userId)}/points-summary`,
    token,
  );

// The fan-facing board for one game. Any authenticated role reads it.
export const getEventPredictions = (token: string, eventId: string) =>
  authGet<Prediction[]>(`/events/${eventId}/predictions`, token);

// The National Board. Any authenticated role reads it — opening one is admin/RM,
// but PICKING one is everybody, same as any other question.
export const getNationalPredictions = (token: string) =>
  authGet<NationalPrediction[]>('/predictions/national', token);

// The feed carousel's games-with-open-questions strip. A fan-facing read, same
// as the boards it links to.
export const getOpenPickGames = (token: string) =>
  authGet<OpenPickGame[]>('/predictions/open-games', token);

// THE WHO WINS? LIST (2026-12-29) -- GET /predictions/who-wins (who-wins.service.ts).
// Every game question still taking picks, by tip time, with short team names, the
// question to pick on and the caller's pick.
export interface WhoWinsGame {
  eventId: string;
  questionId: string;
  scheduledAt: string;
  startTimeTba: boolean;
  sport: string;
  league: string;
  home: string;
  away: string;
  stake: number;
  options: { key: string; label: string }[];   // away first, then home
  myPick: { key: string; label: string; stake: number } | null;
  covering: boolean;   // the caller is this game's correspondent: the server refuses their pick
}
// enabled false: WHO_WINS_EVERY_GAME_ENABLED is off and the page jumps to the soonest
// game, as before. On: every game taking picks, and the fan's picks left today.
export interface WhoWinsList {
  enabled: boolean;
  picksPerDay: number | null;
  picksToday: number;
  picksLeft: number | null;
  games: WhoWinsGame[];
}
export const getWhoWinsList = (token: string) =>
  authGet<WhoWinsList>('/predictions/who-wins', token);

// Make a pick. Sends a KEY and nothing else — stake and payout are server-owned.
export const makePick = (token: string, predictionId: string, pickKey: string) =>
  authPost<PredictionPickResult>(`/predictions/${predictionId}/pick`, token, {
    pickKey,
  });

// ---- Staff (admin / regional_manager / field_rep) — the courtside controls ----

export const createPrediction = (token: string, input: CreatePredictionInput) =>
  authPost<CreatedPrediction>('/predictions', token, input);

export const lockPrediction = (token: string, predictionId: string) =>
  authPost<CreatedPrediction>(`/predictions/${predictionId}/lock`, token, {});

// Pays out irreversibly — the console confirms before calling this.
export const resolvePrediction = (
  token: string,
  predictionId: string,
  winningKey: string,
) =>
  authPost<ResolvedPrediction>(`/predictions/${predictionId}/resolve`, token, {
    winningKey,
  });

// The mercy switch: refunds every stake and settles nothing.
export const voidPrediction = (token: string, predictionId: string) =>
  authPost<VoidedPrediction>(`/predictions/${predictionId}/void`, token, {});

// ---- Points identity ----

// The full pick history, every scope, newest-first — there is no server-side
// filter on this read.
//
// FUTURE ENRICHMENT: a `?pending=true` param. The feed's "Your picks" band wants
// only in-play picks plus the last 48h of settled ones, and today it fetches the
// whole history and filters client-side (see feed-picks.tsx). That's honest at a
// handful of picks and wrong at a thousand: this read grows without bound per
// fan, and the feed pays for all of it on every load. A `pending=` (or a date
// floor) on the backend would let the band ask for what it actually renders.
export const getMyPicks = (token: string) =>
  authGet<MyPicksReport>('/predictions/my-picks', token);

// `metric` defaults to 'earned', which is the board this endpoint has always
// served — an existing 2-arg call is byte-identical on the wire apart from the
// explicit param, and gets the same numbers back.
//
// NEVER pass metric='won' with scope='event': the backend 400s that pair on
// purpose (see PointsLeaderboard). The metric is dropped for event scope here
// rather than trusted to callers, so the invalid request can't be constructed.
export const getPointsLeaderboard = (
  token: string,
  scope: 'global' | 'event' = 'global',
  eventId?: string,
  metric: 'earned' | 'won' = 'earned',
) =>
  authGet<PointsLeaderboard>(
    `/leaderboards/points?scope=${scope}${
      eventId ? `&eventId=${encodeURIComponent(eventId)}` : ''
    }${scope === 'event' ? '' : `&metric=${metric}`}`,
    token,
  );

// A national question whose promised settle date has passed while it is STILL
// open or locked — i.e. fans are holding staked points on a question the house
// said it would have settled by now. The feed says so to the fan; the admin
// board pills it as a warning. One rule, so the two can't disagree about who's
// late.
//
// resolvesBy is a DATE, not an instant, so the deadline is the END of that day:
// a question resolving "by Jul 15" is not overdue at 9am on the 15th. Compared
// in UTC because that's the zone the date was stored in — reading it in the
// viewer's zone would make the same question late in Sydney and fine in LA.
export function isNationalOverdue(p: {
  resolvesBy: string | null;
  status: PredictionStatus;
}): boolean {
  if (!p.resolvesBy) return false;
  if (p.status !== 'open' && p.status !== 'locked') return false;
  const due = new Date(`${p.resolvesBy}T23:59:59Z`).getTime();
  return !Number.isNaN(due) && Date.now() > due;
}

// Points are a plain integer count, never money — so they format as a grouped
// count ("1,100"), never through usd(). The ⚡ chip and the picks hero append
// the unit themselves.
// ============================================================================
// TEAM LABEL -- print the school, fall back to the stored name.
//
// THIS REPLACED A 33-VALUE COPY OF THE teams.sport ENUM. (RESOLVER_TICKETS.md E7)
//
// teams.name is stored with the sport baked in -- "Augusta University Baseball",
// "Berry College Volleyball" -- so a card read "Augusta University Baseball vs
// Berry College Baseball" under a corner tag that already said BASEBALL. The old
// fix stripped the suffix here, at render time, against a hardcoded list of all
// 33 values of the backend's sport enum, longest-first so "Beach Volleyball"
// beat "Volleyball". It worked, and it was one new sport away from failing
// SILENTLY, in a way that looked exactly like the bug it was patching.
//
// The projections now carry the school directly (institutions.name), so this is
// a coalesce and there is nothing to keep in sync.
//
// WHY IT IS A FALLBACK AND NOT A REPLACEMENT. Most of the schedule is not
// college teams: of the 91 teams events reference, 11 have an institution and
// the other 80 are pro rows -- Chicago Cubs, Las Vegas Raiders -- with clean
// names and no school behind them. Measured on cloud 2026-08-16, all 9 teams
// whose stored name carries a sport suffix are inside that 11, so the school
// name lands exactly where the bug is and `??` covers everything else.
//
// THE ONE PLACE THAT MUST NOT USE THIS: OpenGamesBand sorts a fan's followed
// games by matching the RAW team name against the raw name /follows/mine
// returns, because /predictions/open-games carries no team ids. Comparing a
// labelled name there would stop every follow matching, silently. Label for the
// eye; compare on the raw string.
//
// AND IT IS NOT UNCONDITIONALLY THE BETTER STRING: "Demo Valley CC Foxes"
// becomes "Demo Valley Community College", which is more correct and less
// characterful. The trade is accepted -- a mascot lost beats a sport printed
// twice -- but it is a trade.
//
// GENDER RENDERS ONLY AS A WORD BESIDE THE GAME (app/game-label.tsx, 2027-01-01), where the API says
// one is needed; never inside a team's name. Before that it rendered nowhere. The old helper promoted a "(M)"/
// "(W)" suffix to a tag, and teams.gender is a better source for it: 25,973 of
// 26,012 rows populated, never disagreeing with the name. It is not rendered
// because it currently has no work to do -- NO team on the schedule carries a
// qualifier, so a tag would appear on 56 of 91 cards to resolve a collision that
// does not occur (cloud has 6 institution-vs-institution matchups; splitting
// them by gender still gives 6). The day two schools meet twice in one sport,
// homeGender/awayGender are already there and it is a render change.
// ============================================================================
export function teamLabel(
  institution: string | null | undefined,
  raw: string | null | undefined,
): string {
  return (institution ?? raw ?? '').trim();
}

export function points(n: number): string {
  return n.toLocaleString('en-US');
}

// Signed net for a pick row ("+200" / "−100" / "0"). Uses a real minus sign to
// match the en-dash/typographic treatment used elsewhere in the app.
export function signedPoints(n: number): string {
  if (n === 0) return '0';
  return n > 0 ? `+${points(n)}` : `−${points(Math.abs(n))}`;
}

// ============================================================================
// TIME — every instant on this site renders in EASTERN TIME, not the viewer's
// zone and not the venue's.
//
// WHY ET AND NOT THE BROWSER'S ZONE. The server spine is already ET end to end:
// arena-streak, oracle, trail and economy all bucket their days with
// `AT TIME ZONE 'America/New_York'`. So the day a game *counts* toward is an ET
// day. Rendering the same instant in the viewer's zone means a Friday 11 PM ET
// tip-off shows as Friday 8 PM to a fan in LA — while the backend files it, and
// the Oracle grades it, under Friday too... but a Saturday 12:30 AM ET game
// shows as *Friday* 9:30 PM in LA and counts as SATURDAY. The fan's card, their
// streak and their calendar disagree, and nothing on screen explains why. One
// zone across the whole product is the only version where the clock a fan reads
// and the clock the ledger keeps are the same clock.
//
// WHY NOT VENUE-LOCAL. Venue-local has the same defect, just harder to see: the
// game still displays as Friday in LA while counting toward Saturday's Oracle,
// and now the date-flip is attributable to a venue the fan may not know the
// location of. More decisively, venue-local CANNOT HELP LOCK TIMES — a lock, a
// contest close, a promotion window and a countdown target belong to the
// platform, not to a stadium, and those are the times that actually cost a fan
// points when they're wrong.
//
// Venue-local is a real Phase II feature, and when we build it it needs an
// `events.venue_tz` column populated from ESPN's venue geo. NOT a state_code
// map: state does not determine timezone (Florida, Indiana, Kentucky, Tennessee
// and six others split across two zones), so a state lookup would be wrong for
// real venues in a way that looks right in testing.
//
// BARE DATES DO NOT COME THROUGH HERE. weekStart ('2026-07-27'), the Oracle's
// date and resolvesBy are YYYY-MM-DD with no instant in them; they keep their
// existing local-noon parse. Only real timestamps get zoned.
// ============================================================================

export const ET_ZONE = 'America/New_York';

// The label is the generic 'ET', not the Intl-derived 'EST'/'EDT'. It's how
// every schedule a fan already reads publishes a kickoff, and it's correct in
// both halves of the year — which the two specific abbreviations are not, in
// the hands of anyone typing one by hand.
export const ET_LABEL = 'ET';

// Intl options plus `zone`, which appends the ET label. It's a separate flag
// rather than `timeZoneName` because passing timeZoneName alongside
// dateStyle/timeStyle is a TypeError, and dateStyle is what most callers want.
export type EtFormatOptions = Intl.DateTimeFormatOptions & { zone?: boolean };

// Constructing an Intl.DateTimeFormat is expensive and these render inside
// lists, so formatters are built once per distinct shape and reused.
const ET_FORMATTERS = new Map<string, Intl.DateTimeFormat>();

function etFormatter(fields: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(fields);
  let fmt = ET_FORMATTERS.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', { ...fields, timeZone: ET_ZONE });
    ET_FORMATTERS.set(key, fmt);
  }
  return fmt;
}

const ET_DATETIME_DEFAULT: Intl.DateTimeFormatOptions = {
  dateStyle: 'medium',
  timeStyle: 'short',
};

const ET_TIME_DEFAULT: Intl.DateTimeFormatOptions = {
  hour: 'numeric',
  minute: '2-digit',
};

// An ISO instant, rendered in ET. Returns '' — never a half-rendered string —
// for null, empty or unparseable input, so each call site keeps its own
// fallback: `etDateTime(iso) || iso`, `|| '—'`, `|| null`, whatever it had.
//
// Default shape is "Jul 26, 2026, 6:35 PM"; pass any Intl field options to
// change it, and `zone: true` to append " ET".
export function etDateTime(
  iso: string | null | undefined,
  opts: EtFormatOptions = {},
): string {
  if (!iso) return '';
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return '';
  const { zone = false, ...fields } = opts;
  const shape = Object.keys(fields).length > 0 ? fields : ET_DATETIME_DEFAULT;
  const text = etFormatter(shape).format(ms);
  return zone ? `${text} ${ET_LABEL}` : text;
}

// A START, honest about an unannounced time. A game whose provider has a date but
// no start time is stored at that date's midnight ET (events.start_time_tba);
// printing that as "12:00 AM" states a time nobody announced. So: the date and
// "time TBA" when tba, otherwise whatever the caller's own formatter says.
export function startLabel(
  iso: string, tba: boolean | null | undefined, withTime: (iso: string) => string,
): string {
  return tba ? `${etDateTime(iso, { weekday: 'short', month: 'short', day: 'numeric' })} · time TBA` : withTime(iso);
}

// Time of day only, in ET — "7:10 PM". The kickoff/lock clock on the Arena
// cards, where the day is already named by the card around it.
export function etTime(
  iso: string | null | undefined,
  opts: EtFormatOptions = {},
): string {
  const { zone = false, ...fields } = opts;
  return etDateTime(iso, {
    ...(Object.keys(fields).length > 0 ? fields : ET_TIME_DEFAULT),
    zone,
  });
}

// The weekday an instant falls on IN ET — "Sunday". A deadline inside the week
// reads better as a weekday than as a date, and the weekday has to be the ET
// one or a Sunday 11 PM ET close is "Sunday" on the server and "Sunday" in
// London but "Sunday" only until you're west of it.
export function etWeekday(
  iso: string | null | undefined,
  opts: EtFormatOptions = {},
): string {
  return etDateTime(iso, { weekday: 'long', ...opts });
}

// ---- The instant <-> ET wall-clock crossings -------------------------------

const pad2 = (n: number) => String(n).padStart(2, '0');

// hourCycle 'h23' rather than hour12:false — en-US with hour12:false renders
// midnight as hour "24" on some engines, which breaks the arithmetic below.
const ET_PART_FIELDS: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
};

type EtParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

// The ET calendar/clock fields of an instant.
function etParts(ms: number): EtParts {
  const parts = etFormatter(ET_PART_FIELDS).formatToParts(ms);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? '0');
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
  };
}

// ET's UTC offset in ms at a given instant (-4h in EDT, -5h in EST). Derived by
// reading the instant's ET wall clock back out of Intl and diffing it against
// UTC, so the DST rules come from the platform's tz database rather than from a
// date we'd have to maintain here twice a year.
function etOffsetMs(ms: number): number {
  const p = etParts(ms);
  const wallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return wallAsUtc - Math.floor(ms / 1000) * 1000;
}

// The ET calendar day an instant lands on, as 'YYYY-MM-DD'.
//
// THE REASON THIS EXISTS rather than `iso.slice(0, 10)`: the API's instants are
// UTC, so slicing gives the UTC day. Everything from 8 PM ET (7 PM in winter)
// onward has already rolled over to tomorrow in UTC, so a slice files an
// evening's worth of activity — which is most of it, on a sports product —
// under the wrong day.
export function etDateKey(iso: string | null | undefined): string {
  if (!iso) return '';
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return '';
  const p = etParts(ms);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

// A staff member's `<input type="datetime-local">` value -> the UTC instant the
// API stores. The input is a bare wall clock with NO ZONE, and the forms now
// say that clock is ET, so this is the only place that decision is applied.
//
// `new Date(value).toISOString()` — what these forms used to do — reads the
// wall clock in the BROWSER's zone, which means a correspondent in Denver
// scheduling a 7:00 PM game writes 01:00Z instead of 23:00Z. Every lock, grade
// and countdown downstream inherits the two-hour error, and nothing about the
// stored row looks wrong.
//
// Two passes: the offset depends on the instant, and the instant depends on the
// offset. The first pass guesses with the offset at the naive UTC reading, the
// second corrects it — which is exact everywhere except inside the one-hour
// spring-forward gap, where the named wall clock does not exist and any answer
// is a choice.
export function etWallClockToIso(wall: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(wall.trim());
  if (!m) return null;
  const naive = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], m[6] ? +m[6] : 0);
  if (Number.isNaN(naive)) return null;
  const guess = naive - etOffsetMs(naive);
  const instant = naive - etOffsetMs(guess);
  return new Date(instant).toISOString();
}

// The reverse crossing: a stored instant -> the 'YYYY-MM-DDTHH:mm' an edit form
// puts back in a datetime-local. Must be ET for the same reason as above, or
// opening an existing row in a non-ET browser and saving it unchanged would
// silently move it.
export function isoToEtWallClock(iso: string | null | undefined): string {
  if (!iso) return '';
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return '';
  const p = etParts(ms);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}`;
}

// ============================================================================
// CONTESTS — the generic contest chassis + pick'em gameplay. POINTS ONLY, the
// same closed loop as predictions: entry costs points, payouts pay points, and
// every move is an immutable point_events row. Mirrors contests.service.ts,
// pickem.service.ts, and points-ledger.service.ts on the backend.
//
// The one live gameplay type is 'pickem'; the other four enum values exist but
// their modules 501 at create, so a fan only ever sees pick'em contests here.
// ============================================================================

export type ContestType =
  | 'pickem'
  | 'survivor'
  | 'squares'
  | 'parlay_board'
  | 'bracket'
  | 'overunder';

// draft/open/locked/live/final/canceled, straight off the contests_status_check.
// Fans meet a contest at 'open' (enter + pick), then it lazy-locks at the first
// kickoff and rides locked -> live -> final; canceled is the mercy exit.
export type ContestStatus =
  | 'draft'
  | 'open'
  | 'locked'
  | 'live'
  | 'final'
  | 'canceled';

// The payout table the chassis owns: config.payouts = [{rank, points}, ...].
// Points paid to each finishing rank at finalize; a contest may have none (a
// pure leaderboard). See ContestsService.assertPayoutsValid.
export interface PayoutRow {
  rank: number;
  points: number;
}

// The contest's per-type config bag (jsonb). The chassis owns `payouts`; a
// pick'em adds `eventIds` (the slate) and optional `pointsPerCorrect` (the
// scoreboard weight, defaulting to 1). Left open-ended to mirror the backend's
// `Record<string, unknown>` — read the known keys, ignore the rest.
export interface ContestConfig {
  payouts?: PayoutRow[];
  eventIds?: string[];
  pointsPerCorrect?: number;
  // Squares config (config bag on a type='squares' contest — see squares.type.ts):
  // squareCost is the points a fan spends per claimed square (entry itself is
  // free), periodPayouts is the per-boundary prize table. Read to show
  // "25 pts/square" where a pick'em shows its entry cost.
  squareCost?: number;
  periodPayouts?: Array<{ period: 1 | 2 | 3 | 'final'; points: number }>;
  // Survivor config (config bag on a type='survivor' contest — see the round-based
  // elimination game). Each round carries the slate of eventIds a fan may pick
  // ONE team from; a team may be used only once across the whole contest. The
  // survivor picks read (getSurvivorPicks) carries only the CURRENT pick per
  // round, not this slate, so the board resolves these eventIds to team names via
  // getEventsByIds (a lookup, so demo fixtures resolve) to render each round's games.
  rounds?: Array<{ round: number; eventIds: string[] }>;
  // Parlay board config (config bag on a type='parlay_board' contest — see
  // parlay.type.ts). Entering is FREE; the TICKET is the buy, staked somewhere in
  // [minStake, maxStake], carrying [minLegs, maxLegs] legs priced by the
  // multipliers ladder (keys are leg counts as strings, because jsonb). The board
  // read (getParlayBoard) carries all of this as `rules`, so a card only needs the
  // stake bounds here — see parlayStakeRangeLabel.
  minLegs?: number;
  maxLegs?: number;
  multipliers?: Record<string, number>;
  minStake?: number;
  maxStake?: number;
  maxTicketsPerUser?: number;
  // Bracket config (config bag on a type='bracket' contest — see bracket.type.ts).
  // seeds is the field in seed order; slots is the TREE, each slot naming the two
  // sources that feed it ({seed:n} in round 1, {winnerOf:slot} after).
  //
  // WHY THE BOARD READS THE TREE FROM HERE and not from the sheet: the sheet's
  // per-slot `participants` are the RESOLVED ones, which stay null for rounds 2+
  // until real games decide them. Drafting a bracket needs the opposite — who the
  // FAN's own earlier picks send to slot 5 — and that is a walk over `from`, which
  // only config carries. See buildDraftTree in bracket-board.tsx.
  seeds?: BracketSeed[];
  slots?: BracketConfigSlot[];
  // Keys are round numbers as strings (jsonb object keys always are). Omitted =>
  // the doubling rule, 2^(round-1). The sheet sends each slot's resolved `points`,
  // so the board reads that rather than recomputing from this.
  roundPoints?: Record<string, number>;
  [key: string]: unknown;
}

// A bare contests row (GET /contests items, POST lifecycle returns). money-free:
// entryCost is a plain point count. opensAt/locksAt/resolvesBy are nullable
// timestamptz strings (a generated pick'em leaves them null and locks off the
// slate's earliest kickoff instead — see the pick sheet). description nullable.
export interface Contest {
  id: string;
  type: ContestType;
  title: string;
  description: string | null;
  status: ContestStatus;
  entryCost: number;
  maxEntries: number | null;
  config: ContestConfig;
  createdBy: string;
  opensAt: string | null;
  locksAt: string | null;
  resolvesBy: string | null;
  createdAt: string;
  updatedAt: string;
}

// A contest_entries row (POST /contests/:id/enter `.returning()`, and detail's
// myEntry). score is `numeric` -> a STRING at rest (keep it a string until the
// render boundary, same discipline as money); rank is null until finalize.
export interface ContestEntry {
  id: string;
  contestId: string;
  userId: string;
  status: 'active' | 'eliminated' | 'withdrawn' | 'final';
  score: string;
  rank: number | null;
  enteredAt: string;
}

// GET /contests/:id — the contest row plus the three read-time extras the list
// deliberately doesn't carry: `playable` (is the type's gameplay module
// installed), `myEntry` (the caller's entry or null), and `entrants` (the live
// count). A detail read also lazy auto-locks the contest, so `status` here is
// honest even if the earliest game has kicked off since the row was written.
export interface ContestDetail extends Contest {
  playable: boolean;
  myEntry: ContestEntry | null;
  entrants: number;
  // Refuses when the caller covers a game on this contest's slate — see
  // EntryAdvisory. Gates ENTERING; the gameplay reads carry their own.
  entry: EntryAdvisory;
}

// One leaderboard row. NOTE the snake_case: this read is raw SQL
// (ContestsService.leaderboard uses db.execute with explicit aliases), so unlike
// every other shape here the keys are user_id/display_name, not camelCase. score
// is `numeric` -> a string; rank() shares a number across ties; seq is the
// stable row_number used for the top-50 cut.
export interface ContestLeaderboardRow {
  badges?: string[];   // drawn by badges.tsx
  user_id: string;
  display_name: string | null;
  score: string;
  status: string;
  rank: number;
  seq: number;
}

// GET /contests/:id/leaderboard — the top 50 by live rank plus the caller's own
// row (`me`), which is null only when the caller has no entry at all.
export interface ContestLeaderboard {
  contestId: string;
  items: ContestLeaderboardRow[];
  me: ContestLeaderboardRow | null;
}

// A fan's side on one game. A pick'em slate picks a TEAM (home/away); an
// over/under slate picks a DIRECTION on the combined total (over/under). Each is
// the closed key set its own sheet upserts — the contest type decides which.
export type PickSide = 'home' | 'away';
export type OuSide = 'over' | 'under';
export type PickValue = PickSide | OuSide;

// One row of the pick sheet: a slate game with team names + schedule + live/
// final scores, the caller's pick and its graded result, and — only once the
// contest has locked — the crowd's split. `status` here is the EVENT's status (a
// game can be final while the contest is still live); the sheet-level
// status/revealed below are the contest's.
//
// `line` is the over/under total, present ONLY on an 'overunder' slate (the
// snapshot frozen at open, so it can't drift). It's a numeric `numeric` column ->
// a STRING at rest, same money discipline: keep it a string, format at render.
//
// `distribution` is present ONLY when the sheet is revealed (locked/live/final);
// pre-lock the backend omits the key entirely (no herding onto the popular side),
// so it's optional here and the UI must guard on `revealed` rather than on it.
// Its shape mirrors the pick set: home/away for pick'em, over/under for O/U.
export interface PickSheetGame {
  eventId: string;
  homeTeam: string | null;
  awayTeam: string | null;
  scheduledAt: string;
  startTimeTba?: boolean | null;   // a date with no start time (startLabel)
  status: EventListItem['status'];
  homeScore: number | null;
  awayScore: number | null;
  line?: string | null;
  pick: PickValue | null;
  // null until graded; true/false as the game finalizes (a tie/push sets false).
  isCorrect: boolean | null;
  distribution?: { home: number; away: number } | { over: number; under: number };
}

// GET/PUT /contests/:id/picks — the whole sheet. `status` is the contest status
// and `revealed` is (status is locked/live/final): the flag the crowd
// distribution rides on. `summary` is the caller's own progress + running score.
export interface PickSheet {
  contestId: string;
  entryId: string;
  status: ContestStatus;
  revealed: boolean;
  pointsPerCorrect: number;
  games: PickSheetGame[];
  summary: { picksMade: number; correct: number };
  // Refuses when the caller covers a game on this sheet — see EntryAdvisory.
  // Sheet-wide: the backend gates the WRITE, not the row, so a refused sheet is
  // read-only end to end rather than picking-around-one-game.
  entry: EntryAdvisory;
}

// PUT /contests/:id/picks body. A PARTIAL sheet is fine — the backend upserts
// per-pick, so sending one game saves that one and leaves the rest. Duplicate
// eventIds in a single body are rejected (400); the tap-to-save UI never sends
// more than one anyway.
export interface SubmitPicksInput {
  picks: Array<{ eventId: string; pick: PickValue }>;
}

// An immutable point_events row (GET /points/ledger items). `points` is SIGNED:
// negative is a spend/debit (contest entry), positive an earn/credit (payout,
// engagement, refund). referenceType/referenceId tie it to what it was about
// (a contest); note is the human line ("Entry: Weekend Pick'em"). Append-only —
// nothing ever updates or deletes one.
export interface PointEvent {
  id: string;
  userId: string;
  actionType: string;
  points: number;
  referenceType: string | null;
  referenceId: string | null;
  note: string | null;
  createdAt: string;
  // WHY THIS ROW EXISTS, resolved by the server. Never absent on a row from
  // GET /points/ledger: the backend throws at boot if a verb it can write has
  // no sentence, so a missing reason is a deployment mismatch rather than a
  // normal state -- which is why this is not optional. See
  // sharp-foxx-api/src/modules/contests/ledger-reasons.ts.
  reason: LedgerReason;
}

// The server's answer to "what was I paid for". `detail` is the RULE, in a
// sentence -- the half a rules page would otherwise carry, and the half that
// goes stale the moment a rule is added.
//
// `source` says where the sentence came from: 'reference' means it was resolved
// from what the row points AT (an adjustment referencing a voided pick is a
// stake coming back, not an operator credit); 'verb' means from what the row IS.
// Rendered nowhere today -- it is on the wire so a regression shows up in the
// payload rather than only as prose that still reads plausibly.
export interface LedgerReason {
  label: string;
  detail: string | null;
  source: 'award' | 'reference' | 'verb' | 'unknown';
}

// GET /contests filters (status/type/limit/offset), same server-paging shape as
// the other browse reads. The backend orders open + live first (the playable
// lobby), then newest — so the default (no status) is already lobby-ordered.
export interface ContestFilters {
  status?: ContestStatus;
  type?: ContestType;
  limit?: number;
  offset?: number;
}

export const getContests = (token: string, params: ContestFilters = {}) => {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.type) qs.set('type', params.type);
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset) qs.set('offset', String(params.offset));
  const s = qs.toString();
  return authGet<Page<Contest>>(`/contests${s ? `?${s}` : ''}`, token);
};

// ---------------------------------------------------------------------------
// GET /contests/mine — "which contests have I entered", in ONE query.
//
// IT DRIVES FROM THE FAN'S ENTRIES, which is why it can be one query at all.
// /picks used to derive this client-side: list a bounded page of the LOBBY, read
// every contest's detail to see whether `myEntry` was set, then read each parlay
// board for its ticket tally — 1 + N + M requests to answer a question the
// fan's own entries answer directly. It was also quietly WRONG for the fans
// who'd played most: an entry older than the lobby scan simply didn't appear, no
// error and no marker. This read has no such horizon; it pages over the entries
// themselves.
//
// A ROW IS NOT A `Contest`, and don't widen it into one. It carries what a list
// of a fan's entries needs and stops: no `config`, no description, no lifecycle
// timestamps, no EntryAdvisory. Anything that needs those wants the detail read
// on the contest's own page — see the cost cell in picks/page.tsx for the one
// place the difference is visible.
//
// Ordering is list()'s verbatim (open + live first, then newest within each), so
// a fan's contests arrive in the order the lobby taught them to expect and this
// client does no sorting of its own.
// ---------------------------------------------------------------------------

// The caller's entry, inlined. Narrower than ContestEntry on purpose: contestId
// and userId are both implied by the read, so the server doesn't repeat them.
export interface MyContestEntry {
  id: string;
  status: ContestEntry['status'];
  // `numeric` -> a STRING at rest, same discipline as everywhere else the score
  // is read. Format at the render boundary.
  score: string;
  rank: number | null;
  enteredAt: string;
}

// The parlay tally that used to cost a GET /contests/:id/tickets per board.
// `staked` is the caller's OWN stake summed across their tickets — not the
// board's, which is what a client summing the board read would have to be
// careful not to produce.
export interface MyContestParlay {
  myTicketCount: number;
  staked: number;
}

export interface MyContest {
  id: string;
  title: string;
  type: ContestType;
  status: ContestStatus;
  entryCost: number;
  createdAt: string;
  playable: boolean;
  entrants: number;
  // NEVER NULL on this read — every row IS an entry of the caller's. That's the
  // whole difference from ContestDetail.myEntry, and it's why the rows need no
  // filtering here.
  myEntry: MyContestEntry;
  // NULL ON EVERY NON-PARLAY TYPE, which is NOT the same as a zeroed tally: the
  // backend gates the join on the type, so null reads "not a parlay board" while
  // { myTicketCount: 0 } would read "a board you hold no tickets on".
  parlay: MyContestParlay | null;
}

// No `type` filter — a fan's own contests are few enough to scan, and narrowing
// them by type is a thing nobody has asked for.
export interface MyContestFilters {
  status?: ContestStatus;
  limit?: number;
  offset?: number;
}

export const getMyContests = (token: string, params: MyContestFilters = {}) => {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset) qs.set('offset', String(params.offset));
  const s = qs.toString();
  return authGet<Page<MyContest>>(`/contests/mine${s ? `?${s}` : ''}`, token);
};

// The contest page's read — carries myEntry + entrants + playable, and lazy
// auto-locks on load so the status the page branches on is honest.
export const getContest = (token: string, id: string) =>
  authGet<ContestDetail>(`/contests/${id}`, token);

// Enter a contest. Spends entryCost through the ledger in the same tx as the
// insert, so a failed debit rolls back cleanly. 409s: already entered, contest
// full, contest not open, or "Insufficient points" (surfaced verbatim inline).
// Returns the created entry row — NOT a balance, so the caller refreshes the ⚡
// chip from its own wallet read (getMyPicks) after this resolves.
export const enterContest = (token: string, id: string) =>
  authPost<ContestEntry>(`/contests/${id}/enter`, token, {});

// Withdraw while still open: refunds the entry fee (a balance-only adjustment,
// not an earn) and deletes the entry, so the fan can re-enter. 409 once the
// contest has locked. The backend returns { withdrawn: id }, which the caller
// doesn't need — a resolved promise is the signal to refresh.
export const withdrawContest = (token: string, id: string) =>
  authDelete(`/contests/${id}/enter`, token);

export const getContestLeaderboard = (token: string, id: string) =>
  authGet<ContestLeaderboard>(`/contests/${id}/leaderboard`, token);

// The caller's pick sheet. Entered fans only (403 otherwise — the sheet is a
// participant's surface). Lazy auto-locks on read, so `revealed` is honest.
export const getPickSheet = (token: string, id: string) =>
  authGet<PickSheet>(`/contests/${id}/picks`, token);

// Upsert picks. Returns the rebuilt sheet, so the tap-to-save UI reconciles its
// optimistic state from the response rather than tracking it by hand. 409s: the
// contest locked, or a picked game already started (lazy per-event lock).
export const submitPicks = (token: string, id: string, input: SubmitPicksInput) =>
  authPut<PickSheet>(`/contests/${id}/picks`, token, input);

// The caller's own points statement, newest first — the immutable ledger made
// visible. Every authenticated caller has one (no @Roles on GET /points/ledger).
export const getPointsLedger = (
  token: string,
  params: { limit?: number; offset?: number } = {},
) => {
  const qs = new URLSearchParams();
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset) qs.set('offset', String(params.offset));
  const s = qs.toString();
  return authGet<Page<PointEvent>>(`/points/ledger${s ? `?${s}` : ''}`, token);
};

// Display label for a contest type. Only 'pickem' is playable in v1; the rest
// are named for the rare admin/list case where a draft of another type exists.
export function contestTypeLabel(type: ContestType): string {
  switch (type) {
    case 'pickem':
      return "Pick'em";
    case 'survivor':
      return 'Survivor';
    case 'squares':
      return 'Score Squares';
    case 'parlay_board':
      // "Parlay" rather than "Parlay board": this label is a BADGE (lobby card,
      // feed rail, my-contests row) where the short word reads better, and the
      // board's own page says the rest.
      return 'Parlay';
    case 'bracket':
      return 'Bracket';
    case 'overunder':
      return 'Over/Under';
  }
}

// Entry cost as fans read it: "Free" at zero, else a grouped point count.
export function contestCost(entryCost: number): string {
  return entryCost > 0 ? `${points(entryCost)} pts` : 'Free';
}

// A squares contest is FREE to enter -- the SQUARE is the buy -- so where a
// pick'em card shows its entry cost, a squares card shows the per-square price
// off config.squareCost ("25 pts/square"). Falls back to "Score Squares" if the cost
// key is missing on an older/odd row.
export function squaresPerSquareLabel(config: ContestConfig): string {
  const c = config.squareCost;
  return typeof c === 'number' && c > 0 ? `${points(c)} pts/square` : 'Score Squares';
}
// THE VERB->LABEL SWITCH THAT USED TO LIVE HERE IS GONE (2026-08-14).
//
// It hand-wrote 26 action types and let TWELVE fall through to
// `actionType.replace(/_/g, ' ')`, so a Bureau Clash bye rendered in a fan's
// statement as the string "arena clash bye" -- and all five Clash verbs, all
// five Bingo verbs, pickem_participation and arena_scout_recap did the same.
//
// It was a THIRD place the platform's verb vocabulary was enumerated, after the
// writers that declare it and ledger-games.ts that buckets it, and being third
// it drifted: nothing made adding a verb require adding a label, so nobody did.
//
// The sentence now arrives on the row as `reason`, resolved by the server, where
// the vocabulary is declared and where a verb with no sentence is a BOOT
// FAILURE rather than a debug string in front of a stranger. See
// sharp-foxx-api/src/modules/contests/ledger-reasons.ts.
//
// Do not reintroduce a client-side fallback for it. A fallback here is a fourth
// enumeration, and it would hide exactly the deployment mismatch it appears to
// protect against.
// ============================================================================

// ============================================================================
// SQUARES (v2 — MULTI-BOARD) — the 10x10 grid gameplay on a type='squares'
// contest. The contest chassis (enter/leaderboard) is shared with pick'em above;
// this is the boards on top. Mirrors squares.service.ts / squares.type.ts on the
// backend. POINTS ONLY: entering is FREE, each claimed square spends
// config.squareCost.
//
// THE MODEL: a contest runs UNLIMITED BOARDS that fill STRICTLY ONE AT A TIME.
// Board 2 accepts nothing until board 1's 100 squares are all claimed; filling
// square #100 spawns the next board in the same transaction. The client never
// names a board — it claims { row, col } and the server routes to the filling one.
// At game start EVERY board locks as-is: the partially-filled one plays with its
// holes and SHARPFOXX OWNS the unclaimed squares. If an SF-owned square wins a
// period, that prize is DEDICATED TO THE NEXT PROMOTION — recorded, paid to
// nobody, never kept as revenue.
//
// GEOMETRY, pinned once so the UI never guesses: row/col are 0..9 GRID INDICES,
// not digits. rowDigits are the HOME team's digits (indexed by row); colDigits
// the AWAY team's (indexed by col). Both are NULL until that BOARD locks at
// kickoff (the digit reveal) — pre-lock the headers show "?". EACH BOARD IS
// RANDOMIZED INDEPENDENTLY, so board 1's digits say nothing about board 2's. A
// winning square's row lands on the home digit, its col on the away digit.
// ============================================================================

// The 1|2|3|'final' boundary a squares prize pays at. 'final' is the whole-game
// boundary (includes OT); 1/2/3 are the per-period line scores.
export type SquaresPeriod = 1 | 2 | 3 | 'final';

// The event header the grid read carries for context: team names + live/final
// score + kickoff. Null only if the joined event row somehow went missing.
export interface SquaresEvent {
  id: string;
  status: EventListItem['status'];
  homeTeam: string | null;
  awayTeam: string | null;
  // Short names (2026-12-29): the school's short name, else its name, else the
  // team's. Absent on an older API; read through `?? homeTeam`.
  homeShort?: string | null;
  awayShort?: string | null;
  homeScore: number | null;
  awayScore: number | null;
  scheduledAt: string;
  startTimeTba?: boolean | null;   // a date with no start time (startLabel)
}

// One occupied square: its grid index (row/col), the owner's display name (null
// if unlinked), and whether it's the caller's. Open squares are simply absent
// from the array.
export interface SquaresClaim {
  row: number;
  col: number;
  displayName: string | null;
  mine: boolean;
}

// A prize-table row BEFORE its period is graded, on one board. v2 has no rollover
// carry, so the prospective pool is simply the configured points.
export interface SquaresPrizePending {
  period: SquaresPeriod;
  basePoints: number;
  status: 'pending';
  prospectivePool: number;
}

// A prize-table row AFTER grading, on one board. Carries the winning square + the
// two digits that hit.
//   'won'       — a fan owned the winning square; pointsPaid reached them.
//   'dedicated' — the winning square was SHARPFOXX's (the board locked partially
//                 filled). pointsPaid is 0 and dedicatedNote records where the
//                 prize went: it is DEDICATED TO THE NEXT PROMOTION — not paid to
//                 anyone, not rolled into the next period, never kept as revenue.
export interface SquaresPrizeGraded {
  period: SquaresPeriod;
  basePoints: number;
  status: 'won' | 'dedicated';
  winner: { userId: string; displayName: string | null } | null;
  winningSquare: { row: number; col: number };
  homeDigit: number;
  awayDigit: number;
  pointsPaid: number;
  dedicatedNote: string | null;
}

export type SquaresPrizeRow = SquaresPrizePending | SquaresPrizeGraded;

// A raw period_results row (a board's `periodResults`), as each boundary lands.
// The board's prizeTable is the display-ready projection of these; kept typed for
// completeness, the UI reads prizeTable.
export interface SquaresPeriodResult {
  period: string;
  homeDigit: number;
  awayDigit: number;
  winRow: number;
  winCol: number;
  winnerUserId: string | null;
  winnerName: string | null;
  basePoints: number;
  pointsPaid: number;
  sfOwned: boolean;
  dedicatedNote: string | null;
}

// A board's own lifecycle, distinct from the CONTEST's status:
//   'filling' — the ONE board taking claims right now (isCurrent).
//   'full'    — all 100 claimed; closed to claims AND releases; waiting for lock.
//   'locked'  — the game started; digits revealed; plays as-is (a partial board
//               keeps its holes, and SharpFoxx owns them).
//   'settled' — every configured period boundary graded.
export type SquaresBoardStatus = 'filling' | 'full' | 'locked' | 'settled';

// ONE BOARD of a squares contest. A contest runs UNLIMITED boards that fill
// STRICTLY ONE AT A TIME — board 2 takes no claims until board 1's 100 squares are
// all gone. Each board has its OWN independent digit randomization, so the same
// game's score lands on a different winning square on every board, and each board
// pays the contest's prize ladder in parallel.
export interface SquaresBoard {
  boardNumber: number; // 1-based fill order
  status: SquaresBoardStatus;
  isCurrent: boolean; // true on the one 'filling' board — the only claimable one
  dimensions: { rows: number; cols: number };
  rowDigits: number[] | null; // THIS board's home-team digits, null until it locks
  colDigits: number[] | null; // THIS board's away-team digits, null until it locks
  lockedAt: string | null;
  claimedCount: number; // 0..100
  sfOwnedCount: number; // unclaimed squares on a LOCKED board — SharpFoxx's; 0 before
  myClaimCount: number; // the caller's squares on THIS board
  claimed: SquaresClaim[];
  prizeTable: SquaresPrizeRow[];
  periodResults: SquaresPeriodResult[];
}

export type SquaresBoardRow = Pick<SquaresBoard, 'boardNumber' | 'status' | 'isCurrent' | 'myClaimCount'>;

// GET /contests/:id/squares — one board of the contest plus the contest-level
// header they share. status is the CONTEST status (open → the filling board is
// claimable; locked/live/final → every board's digits revealed, no more claims).
//
// BREAKING CHANGE vs v1: the flat single grid (top-level rowDigits/claimed/
// prizeTable) is now `boards[]`. There is no compat shim — publishing board 1 as
// "the" grid would be actively wrong once a second board exists.
export interface SquaresGrid {
  contestId: string;
  status: ContestStatus;
  event: SquaresEvent | null;
  squareCost: number;
  dimensions: { rows: number; cols: number };
  // The board a claim would land on right now; null once the contest locks and no
  // board is 'filling' any more.
  currentBoardNumber: number | null;
  totalBoards: number;
  myClaimCount: number; // total across every board; each board carries its own
  // The board-INVARIANT configured prize ladder — what EVERY board pays at each
  // boundary. Each board's live table (winners / dedications) is on the board.
  prizeTable: { period: SquaresPeriod; points: number }[];
  // Only the board asked for (the API before 2027-01-02 sent every board).
  boards: SquaresBoard[];
  shownBoardNumber?: number;
  myWinnings?: number;   // across every board
  // The start of the list of boards: the fan's own first, then the one taking claims, then the rest.
  list?: SquaresBoardRow[];
  // A squares board IS one game, so a covering correspondent is refused the
  // whole grid — see EntryAdvisory.
  entry: EntryAdvisory;
}

// POST /contests/:id/squares/claim response. The request carries NO board — the
// server routes the claim to the current filling board and tells you which one it
// landed on. balance is the caller's new wallet after the spend (null only when
// squareCost is 0); myClaimCount is their new owned total ON THAT BOARD.
// nextBoardNumber is non-null when this claim filled the board and spawned the
// next one — the UI slides the fan onto it. 409s: 'That square is already taken',
// 'Contest is not open for claims', the per-board max-squares cap, or
// 'Insufficient points'; 403 if not entered.
export interface SquareClaimResult {
  contestId: string;
  boardNumber: number;
  claimed: { row: number; col: number };
  squareCost: number;
  myClaimCount: number;
  boardClaimCount: number; // squares claimed on that board after this claim, 1..100
  nextBoardNumber: number | null;
  balance: number | null;
}

// DELETE /contests/:id/squares/claim response (release + refund while open).
// balance is the wallet after the refund (null when squareCost is 0). Releases are
// only allowed on the CURRENT FILLING board — releasing from a board that already
// filled would punch a hole behind the fill frontier, so those 409 with a message
// naming the board.
export interface SquareReleaseResult {
  contestId: string;
  boardNumber: number;
  released: { row: number; col: number };
  balance: number | null;
}

// The boards read — any authenticated fan (a lobby surface), entered or not. Lazy
// auto-locks + reveals EVERY board's digits on first post-kickoff read, so
// status/rowDigits here are honest.
// `list`: how many of the boards to list. No `board`: the one taking claims, or the fan's own.
export const getSquaresGrid = (token: string, id: string, list: number, board?: number | null) =>
  authGet<SquaresGrid>(`/contests/${id}/squares?list=${list}${board ? `&board=${board}` : ''}`, token);

// THE SCORE SQUARES LIST (2026-12-29) -- GET /contests/squares/open
// (SquaresService.openBoards). Every board a fan can still claim on, soonest first.
// squaresLeft is on the board a claim lands on now (board `boardNumber`); mine is
// the caller's squares across every board of the contest.
export interface OpenSquaresBoard {
  contestId: string;
  eventId: string;
  scheduledAt: string;
  startTimeTba: boolean;
  sport: string;
  league: string;
  home: string | null;
  away: string | null;
  squareCost: number;
  finalPayout: number | null;
  maxSquaresPerUser: number | null;
  boardNumber: number;
  squaresLeft: number;
  mine: number;
  featured?: boolean;   // the daily board (absent on an older API)
}
export const getOpenSquaresBoards = (token: string) =>
  authGet<OpenSquaresBoard[]>('/contests/squares/open', token);

// SCORE SQUARES ON ANY GAME (2026-12-29, SQUARES_ANY_GAME_ENABLED). The list of every
// upcoming game today and tomorrow (games with claimed squares first), one game's
// preview, and the claim that makes a game's board. contestId null: no board yet.
export interface SquaresGameRow {
  eventId: string;
  scheduledAt: string;
  sport: string;
  league: string;
  home: string | null;
  away: string | null;
  contestId: string | null;
  featured: boolean;
  claimed: number;
  squaresLeft: number;
  boardNumber: number;
  mine: number;
}
export interface SquaresGamesList {
  enabled: boolean;
  squareCost: number;
  maxSquaresPerUser: number;
  finalPayout: number;
  games: SquaresGameRow[];
}
export const getSquaresGames = (token: string, q = '') =>
  authGet<SquaresGamesList>(`/contests/squares/games${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`, token);

export interface SquaresGamePreview {
  eventId: string;
  scheduledAt: string;
  sport: string;
  league: string;
  home: string | null;
  away: string | null;
  contestId: string | null;
  squareCost: number;
  maxSquaresPerUser: number;
  finalPayout: number;
  canStart: boolean;
  reason: string | null;
}
export const getSquaresGame = (token: string, eventId: string) =>
  authGet<SquaresGamePreview>(`/contests/squares/game/${encodeURIComponent(eventId)}`, token);
export const claimSquareOnGame = (token: string, eventId: string, sq: { row: number; col: number }) =>
  authPost<{ contestId: string; boardCreated: boolean; balance: number | null }>(
    `/contests/squares/game/${encodeURIComponent(eventId)}/claim`, token, sq);

// Claim one square (entered fans only — 403 'Enter the contest before claiming
// squares' otherwise, which the board handles by entering first then retrying).
// NO board parameter by design: the server routes the claim to the contest's
// current filling board, which is what makes the fill-then-spawn sequence
// unforgeable. The response says which board it landed on.
export const claimSquare = (
  token: string,
  id: string,
  ref: { row: number; col: number },
) => authPost<SquareClaimResult>(`/contests/${id}/squares/claim`, token, ref);

// Release one of the caller's own squares while the contest is still open AND the
// square is on the board that's still filling; the cost is refunded to the wallet.
// A square on an already-full board is frozen (409).
export const releaseSquare = (
  token: string,
  id: string,
  ref: { row: number; col: number },
) => authDeleteBody<SquareReleaseResult>(`/contests/${id}/squares/claim`, token, ref);

// Display label for a squares period boundary: 1/2/3 → "Q1"/"Q2"/"Q3",
// 'final' → "Final". (Football-ish, matching the default 4-boundary table.)
export function squaresPeriodLabel(period: SquaresPeriod): string {
  return period === 'final' ? 'Final' : `Q${period}`;
}

// ============================================================================
// SURVIVOR — the round-based elimination game on a type='survivor' contest. The
// contest chassis (enter/leaderboard) is shared with pick'em above; this is the
// round timeline on top. Each round a fan picks ONE team to win from that round's
// slate; a wrong pick (or no pick by lock) eliminates them, and a team may be
// used only ONCE across the whole contest. Mirrors survivor.service.ts on the
// backend. POINTS ONLY: entry costs points like any contest, no money.
//
// GET/PUT /contests/:id/picks share the SAME path as the pick'em sheet but return
// a DIFFERENT shape (a round timeline, not a game sheet) — the backend keys off
// the contest type. So these are typed and named separately from getPickSheet.
// ============================================================================

// One round's CURRENT pick, as the survivor picks read carries it. teamId is the
// team the fan is riding this round (what a re-pick replaces / what the "used
// teams" set derives from); teamName + opponent render the matchup. gameStatus is
// the EVENT's status; scores post as it plays. isCorrect is null until graded,
// then true (survived) / false (eliminated). NOTE the read carries only this
// current pick per round, NOT the round's full slate — the board resolves the
// slate from config.rounds[].eventIds via getEventsByIds.
export interface SurvivorPick {
  eventId: string;
  teamId: string;
  teamName: string;
  opponent: string;
  scheduledAt: string;
  startTimeTba?: boolean | null;   // a date with no start time (startLabel)
  gameStatus: EventListItem['status'];
  homeScore: number | null;
  awayScore: number | null;
  isCorrect: boolean | null;
}

// One round in the timeline. locked flips at that round's first kickoff (no more
// picking); pick is null until the fan picks (an unpicked + locked round is what
// eliminates them). Rounds come back in round order.
export interface SurvivorRound {
  round: number;
  locked: boolean;
  pick: SurvivorPick | null;
}

// GET /contests/:id/picks on a survivor contest. entryStatus is the CALLER's
// standing ('active' = still alive, 'eliminated' = out); contestStatus is the
// contest's lifecycle status; alive/eliminated are the field-wide survivor counts
// for the header ("14 alive · 3 out"). Entered fans only (403 otherwise — a
// participant surface, same as the pick'em sheet).
export interface SurvivorPicks {
  entryStatus: 'active' | 'eliminated';
  contestStatus: ContestStatus;
  alive: number;
  eliminated: number;
  updatedAt?: string | null; updating?: boolean;   // when those two were worked out; true while newer ones are on their way
  rounds: SurvivorRound[];
  // Refuses when the caller covers a game they could still pick — see
  // EntryAdvisory. A fact about the BOARD, not about one round: rendered once
  // under the status header, never repeated down the timeline.
  entry: EntryAdvisory;
}

// PUT /contests/:id/picks body on a survivor contest — pick teamId from eventId
// for the given round. The backend upserts (a pre-lock re-pick replaces), so the
// board sends one round at a time on tap. 409s: the round locked, or the team was
// already used ("You already used <team> in round <N>", surfaced verbatim inline).
export interface SurvivorPickInput {
  round: number;
  eventId: string;
  teamId: string;
}

// The caller's survivor timeline. Entered fans only (403 otherwise). Lazy
// auto-locks on read, so `locked` per round is honest.
export const getSurvivorPicks = (token: string, id: string) =>
  authGet<SurvivorPicks>(`/contests/${id}/picks`, token);

// Submit (or replace, pre-lock) one round's pick. Returns the rebuilt timeline,
// so the board reconciles its optimistic state from the response. 409s: the round
// locked, or the team was already used in an earlier round.
export const submitSurvivorPick = (
  token: string,
  id: string,
  input: SurvivorPickInput,
) => authPut<SurvivorPicks>(`/contests/${id}/picks`, token, input);

// ---- WEEKLY SURVIVOR (2026-12-31) -- men's Division I college basketball, one pick a week ----
// GET /contests/survivor/weekly (weekly-survivor.service.ts). Public: signed out, `me` is null.
// 404 while SURVIVOR_WEEKLY_ENABLED is off. Picks go through submitSurvivorPick above.
// Dates with no time ("2027-01-11") are ET Mondays; the rest are instants.
export interface SurvivorNextStart { date: string; sure: boolean }   // sure false: the earliest it could be
export interface SurvivorPromo {
  state: 'open' | 'playing' | 'between'; points: number; week: number | null; entryClosesAt: string | null; stillIn: number | null; nextStart: SurvivorNextStart | null;
}
export type SurvivorOutcome = 'won' | 'lost' | 'safe' | 'pending';   // safe: the game wasn't played
export interface WeeklyPick {
  week: number; eventId: string; teamId: string; team: string; opponent: string | null; home: boolean; scheduledAt: string | null;
  teamScore: number | null; opponentScore: number | null; outcome: SurvivorOutcome; locked: boolean;
}
export interface WeeklyMe {
  state: 'in' | 'out' | 'won' | 'ended'; outWeek: number | null; outReason: 'lost' | 'missed' | null; survived: number; points: number | null;
  pick: WeeklyPick | null; needsPick: boolean; excused: boolean; history: WeeklyPick[];
}
export interface WeeklySide { teamId: string | null; name: string; rank: number | null; score: number | null }
export interface WeeklyGame { eventId: string; scheduledAt: string; open: boolean; status: EventListItem['status']; home: WeeklySide; away: WeeklySide }
export interface WeeklyRun {
  contestId: string; title: string; startsOn: string; week: number; weekKey: string | null; lastTip: string | null;
  state: 'playing' | 'settling' | 'over'; noWinner: boolean; entryOpen: boolean; entryClosesAt: string | null; entrants: number; stillIn: number;
  // When who is in and out was last worked out. updating: a result is in, and newer ones are on their way.
  updatedAt?: string; updating?: boolean;
  me: WeeklyMe | null; games: WeeklyGame[];
  lastWeek: { week: number; through: number; out: number; noPick: number;
    picks: { team: string; outcome: SurvivorOutcome; fans: number; teamScore: number | null; opponentScore: number | null; opponent: string | null }[] } | null;
  fans: { name: string; me: boolean; picked: boolean; team: string | null; badges?: string[] }[];
}
export interface WeeklySurvivor {
  rules: { points: number; firstWinWeek: number; minWeeksLeft: number; payAfterHours: number; firstStart: string; seasonEnd: string };
  nextStart: SurvivorNextStart | null; previous: { contestId: string; startsOn: string } | null; run: WeeklyRun | null;
}
export const getWeeklySurvivor = (token: string | null, run?: string) =>
  authGet<WeeklySurvivor>(`/contests/survivor/weekly${run ? `?run=${encodeURIComponent(run)}` : ''}`, token);

// ---- PLAYOFF BRACKET CHALLENGE (2027-01-01) -- the NFL playoffs, free, one bracket per fan ----
// GET /brackets/nfl (nfl-bracket.service.ts). Public: signed out, `me` is null. 404 while
// NFL_BRACKET_ENABLED is off. Two brackets a season on one page: `bracket` (13 games, config
// format 'nfl') and `secondChance` (the 7 games from the Divisional round, format 'nfl8', made
// by the job once the Wild Card round is over; null before). Picks are saved whole (all the
// bracket's games + the Big Game total) and the first save enters the fan.
// Slots: AFC Wild Card 1-3, NFC Wild Card 4-6, AFC Divisional 7-8, NFC Divisional 9-10,
// AFC Championship 11, NFC Championship 12, Big Game 13.
export type NflPickResult = 'right' | 'wrong' | 'out' | 'waiting';
export interface NflBracketTeam { teamId: string; region: 'AFC' | 'NFC'; seed: number; name: string; shortName: string; color: string | null }
export interface NflBracketGame {
  slot: number; round: number; teams: [string | null, string | null]; winner: string | null; decidedBy: 'score' | 'admin' | null;
  status: EventListItem['status'] | null; kickoff: string | null; homeTeamId: string | null; homeScore: number | null; awayScore: number | null;
}
export interface NflBracketMe {
  entryId: string; displayName: string; isMine: boolean; picks: Record<string, string>; results: Record<string, NflPickResult>;
  // score: the BRACKET SCORE, and maxPoints the most it can still reach (both null until picks close).
  // won: the POINTS this bracket won, null until they are paid. Never the same number, never added up.
  bigGameTotal: number | null; savedAt: string | null; score: number | null; maxPoints: number | null; won: number | null;
  // The saved standings score and maxPoints come from, once picks close (see NflBracketStandings).
  updatedAt?: string | null; updating?: boolean;
}
// The points fans can win. Nothing here is part of a bracket score. places: 1st, 2nd, 3rd...;
// topPercent/topPoints: everyone else that high; bestPoints: every fan with the best score
// (Second Chance); payScore: fans also win their own bracket score (normally false).
export interface NflBracketAwards { places: number[]; topPercent: number; topPoints: number; bestPoints: number; payScore: boolean }
export interface NflBracket {
  id: string; kind: 'main' | 'second'; title: string; status: 'draft' | 'open' | 'locked' | 'final'; season: number; seasonLabel: string; closed: boolean; closesAt: string | null;
  rounds: { round: number; name: string; points: number }[]; maxPoints: number; awards: NflBracketAwards; tiebreaker: boolean; payAfterHours: number;
  teams: NflBracketTeam[]; slots: { slot: number; round: number; region: 'AFC' | 'NFC' | null; label: string }[]; games: NflBracketGame[];
  entries: number; me: NflBracketMe | null; groups: { id: string; name: string }[];
}
export interface NflBracketView { bracket: NflBracket | null; secondChance: NflBracket | null; message?: string }
// On Play and in open-today, only while a bracket takes picks (the bracket, or Second Chance).
export interface PlayoffBracketPromo {
  contestId: string; kind: 'main' | 'second'; title: string; closesAt: string | null; entries: number; games: number; awards: NflBracketAwards;
}
export interface NflBracketRow {
  place: number; tied: boolean; entryId: string; displayName: string; badges?: string[]; score: number; maxPoints: number; champion: string | null;
  bigGameTotal: number | null; won: number | null; isMe: boolean; canStillWin: boolean;
}
export interface NflBracketStandings {
  closed: boolean; entries: number; group: { id: string; name: string } | null; bigGameTotal?: number | null; exact?: boolean;
  rows: NflBracketRow[]; me: Omit<NflBracketRow, 'canStillWin'> | null; message?: string;
  // Worked out once after a score changes, and saved. updating: a newer set is on its way, and these
  // are the last ones, from updatedAt (null = the first ones are still coming, and rows is empty).
  updatedAt?: string | null; updating?: boolean;
}
export interface NflBracketSave { picks: { slot: number; teamId: string }[]; bigGameTotal?: number }
export const getNflBracket = (token: string | null) => authGet<NflBracketView>('/brackets/nfl', token);
export const saveNflBracket = (token: string, id: string, body: NflBracketSave) => authPut<NflBracketView>(`/brackets/nfl/${id}/picks`, token, body);
export const getNflBracketStandings = (token: string | null, id: string, opts: { group?: string; offset?: number } = {}) =>
  authGet<NflBracketStandings>(`/brackets/nfl/${id}/standings?${new URLSearchParams({ ...(opts.group ? { group: opts.group } : {}), ...(opts.offset ? { offset: String(opts.offset) } : {}) })}`, token);
export const getNflBracketEntry = (token: string | null, id: string, entryId: string) =>
  authGet<NflBracketMe>(`/brackets/nfl/${id}/entries/${entryId}`, token);
export const getNflBracketCard = (token: string | null, id: string, entryId: string) =>
  authGet<{ svg: string; filename: string }>(`/brackets/nfl/${id}/entries/${entryId}/card`, token);

// Staff: the seed check (GET/POST /brackets/nfl/admin...). Confirming opens the bracket when
// the Wild Card games are in the schedule (or a close time is given).
export interface NflSeed { region: 'AFC' | 'NFC'; seed: number; teamId: string }
export interface NflBracketAdmin {
  job: { allowed: boolean; reason: string };
  season: number | null;
  proposal: { season: number; asOf: string | null; complete: boolean; gamesPlayed: { min: number; max: number }; seeds: NflSeed[]; problems: string[] } | null;
  bracket: (Omit<NflBracket, 'me' | 'groups'> & {
    seedsConfirmedAt: string | null; problems: string[]; firstRoundGamesFound: number; closesAtByAdmin: string | null;
    overrides: { winnerTeamId: string; loserTeamId: string; reason: string; at: string }[]; decidedAt: string | null;
    seedsProposedFrom: { standingsAsOf: string | null; problems: string[] } | null;
  }) | null;
  standings: { teamId: string; name: string; conference: string; rank: number | null; record: string }[];
  secondChance: { id: string; status: NflBracket['status']; entries: number; closesAt: string | null } | null;
  opened?: boolean; notOpenedBecause?: string | null;
}
export const getNflBracketAdmin = (token: string) => authGet<NflBracketAdmin>('/brackets/nfl/admin', token);
export const confirmNflBracketSeeds = (token: string, body: { contestId?: string; season?: number; seeds?: NflSeed[]; closesAt?: string | null }) =>
  authPost<NflBracketAdmin>('/brackets/nfl/admin/seeds', token, body);
export const setNflBracketWinner = (token: string, id: string, body: { winnerTeamId: string; loserTeamId: string; reason: string }) =>
  authPost<NflBracketAdmin>(`/brackets/nfl/admin/${id}/winner`, token, body);
// ---- PRIVATE GAME PARTIES (API 2027-01-01, parties.service.ts, behind GAME_PARTIES_ENABLED) ----
// Every route but /status answers 404 while it is off, and to anyone who isn't in the party.
// Guests are known by `no`, their number in the party: never an id.
export type PartyLeague = 'nfl' | 'nba' | 'cbb';
export type PartyWinnerKey = 'q1' | 'half' | 'q3' | 'final';
// undecided: the Big Game before its teams are known. Its sides are then called AFC and NFC.
export interface PartyGameFacts { undecided?: boolean; league: PartyLeague; bigGame: boolean; away: string; home: string; neutral: boolean; scheduledAt: string; startTimeTba: boolean }
export interface PartyGame extends PartyGameFacts {
  eventId: string | null; status: 'scheduled' | 'live' | 'final' | 'postponed' | 'canceled';   // eventId null: undecided
  score: { home: number; away: number } | null; period: string | null; scoreAt: string | null;   // scoreAt: when the score was last checked
}
export interface PartyGameChoice extends PartyGameFacts { eventId: string | null; bingo: boolean; winners: PartyWinnerKey[] }
// unofficial: the square that would win if the quarter ended now. waiting: over, its score by quarter still to come.
export interface PartyWinner {
  key: PartyWinnerKey; label: string; state: 'upcoming' | 'unofficial' | 'waiting' | 'official'; score: { home: number; away: number } | null;
  boards: { board: number; cell: number; member: number | null; why: 'removed' | 'nobody' | null }[];
}
export interface PartyGuest { no: number; name: string; badges?: string[]; host: boolean; late: boolean; squares: number; wins: number; card: 'none' | 'in' | 'checking' | 'done'; filled: number | null; bingo: boolean; lit: number | null }   // filled, bingo and lit are so far while bingoLive is set
// cells: 100, row by row; a guest's number, 0 for a removed guest, null for an open square. Rows are the home team.
export interface PartyBoard { no: number; homeDigits: number[] | null; awayDigits: number[] | null; cells: (number | null)[]; dealt: number[]; open: number }
export interface Party {
  id: string; name: string; prize: string | null; state: 'open' | 'playing' | 'over' | 'off'; closed: boolean; bingo: boolean; squares: boolean;
  game: PartyGame; squareLimit: number; winners: PartyWinner[]; boards: PartyBoard[]; guests: PartyGuest[]; rows: 'home' | 'away';   // rows: whose last digit the board's rows are
  bingoLive: { status: SquareBingoLiveStatus; stall: 'frozen' | 'silent' | null; lastUpdateAt: string | null } | null;
  bingoPlaces: { no: number; place: number }[]; squaresPlaces: { no: number; place: number }[];
  next: (PartyGameFacts & { eventId: string }) | null;      // for someone who came too late to play
  me: { no: number; late: boolean; left: number; card: boolean } | null;
  host: { path: string; url: string | null; offerBoard: boolean; full: boolean } | null;
  now: string;
}
export interface PartyInvite { name: string; host: string | null; bingo: boolean; squares: boolean; closed: boolean; started: boolean; game: PartyGameFacts }
export interface MyParty { id: string; name: string; host: boolean; closed: boolean; home: string; away: string; neutral: boolean; undecided: boolean; scheduledAt: string; startTimeTba: boolean; status: PartyGame['status'] }
export interface NewParty { name: string; eventId?: string; bigGame?: true; bingo: boolean; squares: boolean; winners: PartyWinnerKey[]; squareLimit: number; hostPlays: boolean; prize: string }
export const getPartiesOn = () => authGet<{ enabled: boolean }>('/parties/status', null).then((r) => r.enabled).catch(() => false);
export const getPartyGames = (token: string) => authGet<{ games: PartyGameChoice[]; bigGameSoon: PartyGameChoice | null }>('/parties/games', token);   // bigGameSoon: until its teams are known
export const getMyParties = (token: string) => authGet<{ parties: MyParty[] }>('/parties/mine', token).then((r) => r.parties);
export const getPartyInvite = (code: string) => authGet<PartyInvite>(`/parties/invite/${encodeURIComponent(code)}`, null);
export const getPartyIfIn = (token: string, code: string) => authGet<{ id: string | null }>(`/parties/in/${encodeURIComponent(code)}`, token);   // null: not in it
export const createParty = (token: string, body: NewParty) => authPost<{ id: string }>('/parties', token, body);
export const joinParty = (token: string, code: string) => authPost<{ id: string }>(`/parties/join/${encodeURIComponent(code)}`, token, {});
export const getParty = (token: string, id: string) => authGet<Party>(`/parties/${id}`, token);
export const changeParty = (token: string, id: string, body: { name?: string; prize?: string; squareLimit?: number }) => authPatch<Party>(`/parties/${id}`, token, body);
export const getPartyCard = (token: string, id: string) => authPost<Party>(`/parties/${id}/card`, token, {});
export const claimPartySquare = (token: string, id: string, board: number, cell: number) => authPost<Party>(`/parties/${id}/squares`, token, { board, cell });
export const quickPartySquares = (token: string, id: string) => authPost<Party>(`/parties/${id}/squares/quick`, token, {});
export const releasePartySquare = (token: string, id: string, board: number, cell: number) => authDeleteJson<Party>(`/parties/${id}/squares/${board}/${cell}`, token);
export const addPartyBoard = (token: string, id: string) => authPost<Party>(`/parties/${id}/boards`, token, {});
export const resetPartyLink = (token: string, id: string) => authPost<Party>(`/parties/${id}/link`, token, {});
export const removePartyGuest = (token: string, id: string, no: number) => authDeleteJson<Party>(`/parties/${id}/guests/${no}`, token);
export const closeParty = (token: string, id: string) => authPost<Party>(`/parties/${id}/close`, token, {});
// Admin (/tracking): every party with its host, guests and new members. Totals count people, each once.
export interface PartyReport {
  total: { parties: number; hosts: number; guests: number; people: number; newSignups: number; otherCode: number };
  parties: { id: string; name: string; host: string; away: string; home: string; scheduledAt: string; bingo: boolean; squares: boolean; closed: boolean; undecided: boolean; guests: number; newSignups: number }[];
}
export const getPartyReport = (token: string) => authGet<PartyReport>('/parties/admin/report', token);
// Admin (/beta-report): the founders' weekly Beta report, mirroring the API's BetaReport
// (src/modules/beta-report/beta-report.service.ts). Group numbers only. 404 while BETA_REPORT_ENABLED is off.
// Cy's six groups. Every new member is in exactly one. A link type is a plain string: a type added
// later (friend invites) arrives with its own name and the page shows it as it is.
export type BetaGroup = 'fanplay' | 'contests' | 'campus' | 'social' | 'web' | 'jobs';
export interface BetaLink { code: string; name: string; type: string; group: BetaGroup; defaultGroup: BetaGroup; chosen: boolean; members: number }
export type BetaLeftOut = 'staff' | 'demo' | 'test' | 'bot' | 'inactive' | 'norole';
export type BetaBingoGroup = 'mens' | 'womens' | 'nba' | 'nfl' | 'nhl';
export interface BetaShare { yes: number; judged: number; tooEarly: number; tooEarlyYes: number; target: number }
export interface BetaReport {
  ready: boolean;
  problems: string[];
  today: string;
  start: string | null;
  leftOut: { total: number } & Record<BetaLeftOut, number>;
  members: { all: number; beforeBeta: number; beta: number };
  months: { month: number; from: string; to: string; goal: number; newMembers: number; over: boolean; started: boolean }[];
  total: { goal: number; newMembers: number };
  weeks: { week: number; from: string; to: string; partial: boolean; newMembers: number; goal: number | null; total: number; active: number }[];
  groups: { group: BetaGroup; members: number; target: number }[];
  types: { type: string; members: number }[];       // 'none': no link
  links: BetaLink[];                                 // the 500 with most new members
  linksAll: number;
  played: { newMembers: number; played: number; neverPlayed: number };
  cameBack: BetaShare;
  manyKinds: BetaShare;
  bingo: { groups: { group: BetaBingoGroup; games: number; players: number }[]; games: { eventId: string; name: string; day: string; group: BetaBingoGroup; players: number }[]; gamesListed: number; gamesAll: number };
  parties: { parties: number; hosts: number; guests: number; newMembers: number; leftOutParties: number; hostsTarget: number; newMembersTarget: number };
  messages: { week: { from: string; to: string }; feedback: { total: number; week: number }; work: { total: number; week: number }; suspect: number };
  timeOnSite: 'not measured';
  summary: string;
}
export const getBetaReport = (token: string) => authGet<BetaReport>('/admin/beta-report', token);
// Which of Cy's groups a link's new members count toward; null puts it back to its type's default.
export const setBetaLinkGroup = (token: string, code: string, group: BetaGroup | null) =>
  authPut<BetaLink>(`/admin/beta-report/links/${encodeURIComponent(code)}/group`, token, { group });
// Admin (/party/admin): the Big Game for parties made before its teams were known. problem: why it isn't
// attached by itself. canAttach: by hand.
export interface BigGameStatus {
  day: string | null; waiting: number; attached: number;
  games: { eventId: string; away: string; home: string; scheduledAt: string; startTimeTba: boolean; problem: string | null; canAttach: boolean }[];
}
export const getBigGameStatus = (token: string) => authGet<BigGameStatus>('/parties/admin/big-game', token);
export const attachBigGame = (token: string, eventId: string) => authPost<BigGameStatus & { done: number }>('/parties/admin/big-game/attach', token, { eventId });
export const getPartyQr = (token: string, id: string) => authGet<{ url: string; size: number; path: string }>(`/parties/${id}/qr`, token);

// ============================================================================
// BRACKET — the single-elimination TREE on a type='bracket' contest. The chassis
// (enter/withdraw/finalize) is shared with pick'em and survivor; this is the
// gameplay. A fan picks the WHOLE TREE before round 1 starts — one team per SLOT,
// all the way to the champion — and scores each slot they got right, weighted by
// round (points double each round, so every round is worth the same in total).
// Mirrors bracket.service.ts / bracket.type.ts. POINTS ONLY.
//
// GET/PUT /contests/:id/picks again — same path as the pick'em sheet and the
// survivor timeline, a third shape behind it, dispatched on contest type. Hence
// typed and named separately.
// ============================================================================

// A team as it appears anywhere on the sheet. teamName is null only if the team
// row vanished; seed is null for a team that isn't on a seed line (can't happen
// in a valid tree, but the read is defensive and so is this).
export interface BracketTeamRef {
  teamId: string;
  teamName: string | null;
  seed: number | null;
}

// Where a slot's participant comes from: a seed line (round 1) or the winner of
// an earlier slot (every later round). `winnerOf` always names a LOWER slot
// number — validateConfig enforces it — which is what lets the board resolve a
// draft tree in one ascending pass instead of walking a graph.
export type BracketSlotSource = { seed: number } | { winnerOf: number };

export interface BracketSeed {
  seed: number;
  teamId: string;
}

// One slot as CONFIG carries it (the topology). eventIds is an array and
// winsNeeded may exceed 1 because a slot is a SERIES, not a game — best-of-seven
// postseasons are the reason the shape exists. Both default to the degenerate
// single-game slot everywhere they're read.
export interface BracketConfigSlot {
  slot: number;
  round: number;
  eventIds: string[];
  winsNeeded?: number;
  from: [BracketSlotSource, BracketSlotSource];
}

// THE THREE PICK STATES, plus pending. `wrong` and `unreachable` BOTH score zero
// and are both is_correct=false at rest — and they are NOT the same thing to the
// fan:
//   • wrong        — your team played this game and lost. The game working.
//   • unreachable  — your team never got here (or is already out), so this pick
//                    was decided by something that happened rounds ago.
// Rendering those two identically is what makes a busted bracket look like a
// broken app: seven zeros and no explanation. The backend DERIVES the difference
// and ships a sentence with it — see unreachableReason, which the board must
// render VERBATIM rather than paraphrase.
export type BracketPickResult = 'correct' | 'wrong' | 'unreachable' | 'pending';

// One slot on the sheet. participants are the RESOLVED teams — [null, null] means
// TBD, the feeders haven't decided yet — so they are NOT what a draft renders
// (see ContestConfig.slots). points is this slot's round weight, already resolved
// against config.roundPoints. myPick/result/unreachableReason are null until the
// fan has submitted a tree.
export interface BracketSlotView {
  slot: number;
  round: number;
  points: number;
  eventIds: string[];
  winsNeeded: number;
  // The primary (first) game's kickoff, status and score — a series shows its
  // opener, which is all a one-game slot ever has anyway.
  scheduledAt: string | null;
  startTimeTba?: boolean | null;   // a date with no start time (startLabel)
  gameStatus: EventListItem['status'] | null;
  homeScore: number | null;
  awayScore: number | null;
  participants: [BracketTeamRef | null, BracketTeamRef | null];
  winner: BracketTeamRef | null;
  myPick: BracketTeamRef | null;
  result: BracketPickResult | null;
  // The sentence explaining an `unreachable`, e.g. "Baltimore is out and can no
  // longer reach this game." Present ONLY on that state. Render it as sent.
  unreachableReason: string | null;
}

// One row of the crowd view, top 50, sorted by score then ceiling.
//
// ceiling = score + every slot the entry can still win. THE NUMBER THAT ANSWERS
// "am I dead?": a fan sitting 4th whose ceiling clears the leader's score is in a
// game; one whose ceiling EQUALS their own score is mathematically out and is
// entitled to be told rather than left to work it out from a tree.
//
// KNOWN GAP: no display name. buildSheet selects entry id/userId/score with no
// join to users, so a row can only be labelled "You" (isMe) or by its id — the
// board opens a FanCard to resolve the rest. Typed optional so that adding the
// join on the backend lights up the names here with no frontend change.
export interface BracketStandingsRow {
  badges?: string[];   // drawn by badges.tsx
  entryId: string;
  userId: string;
  score: string;
  ceiling: number;
  isMe: boolean;
  displayName?: string | null;
}

// GET /contests/:id/picks on a bracket contest. Entered fans only (403 — a
// participant surface, same as the other two sheets). Lazy-recomputes the tree on
// read, so `result` and the advance are honest even if a grade never fired.
export interface BracketSheet {
  contestId: string;
  entryId: string;
  contestStatus: ContestStatus;
  // The crowd view is EARNED AT LOCK — the same anti-herding rule pick'em,
  // over/under and survivor apply to their distribution reads. false => standings
  // is absent (pre-lock every score is 0 and every ceiling is the maximum, so it
  // would say nothing anyway).
  revealed: boolean;
  // Bracket entries are never 'eliminated' — an entry whose champion just went out
  // is STILL SCORING on its other branch. They stay 'active' until finalize.
  entryStatus: ContestEntry['status'];
  // numeric -> a STRING at rest, like every other score. Keep it a string to the
  // render boundary.
  score: string;
  ceiling: number;
  slots: BracketSlotView[];
  standings?: BracketStandingsRow[];
}

// PUT /contests/:id/picks body on a bracket contest — THE WHOLE TREE, every slot
// exactly once. The deliberate difference from pick'em, whose PUT takes a partial
// sheet: a slot-5 pick only means anything relative to the slot-1 and slot-2 picks
// the same fan made, so the backend's consistency rule can only be checked against
// a complete tree. 400s on a missing slot, and on an inconsistent one
// ("Inconsistent bracket: slot 5 is your slot-1 winner vs your slot-2 winner, so
// that team can't be your pick there.") — which the board prevents by construction
// rather than discovering on submit.
export interface BracketSubmitInput {
  picks: Array<{ slot: number; teamId: string }>;
}

// The caller's tree. Entered fans only (403 otherwise).
export const getBracketSheet = (token: string, id: string) =>
  authGet<BracketSheet>(`/contests/${id}/picks`, token);

// Commit the whole tree (open contests only — 409 once locked). Returns the
// rebuilt sheet, so the board reconciles from the response.
export const submitBracket = (token: string, id: string, input: BracketSubmitInput) =>
  authPut<BracketSheet>(`/contests/${id}/picks`, token, input);

// ============================================================================
// PARLAY BOARD — the ticket builder on a type='parlay_board' contest. The contest
// chassis (enter/leaderboard) is shared with pick'em above; this is the TICKET
// BOOK on top. Mirrors parlay.service.ts / parlay.type.ts on the backend.
//
// TWO LAYERS, the same shape squares uses: ENTERING is FREE (the entry row is
// just leaderboard presence) and the TICKET is the buy — `stake` points per
// ticket, 2–4 legs. Payout = stake × the ladder's multiplier for that leg count (a
// house table, no odds feed). POINTS ONLY: stakes and payouts are points, never
// money.
//
// A LEG IS A PICK ON A LINED MARKET — a game's TOTAL (over/under) or its SPREAD
// (favorite/underdog against the number). NOT a "team to win": moneyline legs were
// deleted, because a fixed multiplier ladder is only fair over markets that are
// ~50/50 by construction, and a betting line is exactly the number that makes both
// sides even. Stacking four favorites on a fixed ladder was free points.
//
// ONE LEG PER GAME, ACROSS MARKETS: a ticket may not pair a game's total with its
// own spread (correlated outcomes sold as two independent legs). Tapping a sibling
// chip on an already-legged game SWAPS the pick rather than adding a second leg.
//
// TICKETS ARE NOT THE PICK SHEET. /contests/:id/picks serves one revisable sheet
// per entry (pick'em, survivor); a ticket is an IMMUTABLE PURCHASE a fan may hold
// many of, so it gets its own sub-resource: /contests/:id/tickets. You don't edit
// a placed ticket — you cancel it (refund, while the board is open) and build
// another.
//
// LOCKING — the one rule: the CONTEST lock governs everything. The board
// auto-locks at the slate's EARLIEST kickoff, and from that instant there are no
// new tickets and no cancels. So the builder is offered on `status === 'open'`
// only; after that a fan sees their tickets and nothing else.
// ============================================================================

// A ticket's lifecycle. 'voided' is the mercy exit: enough legs voided (tie,
// canceled, postponed) that the survivors fell below minLegs, so the stake was
// refunded. 'won'/'lost' are settled; 'pending' is live.
export type ParlayTicketStatus = 'pending' | 'won' | 'lost' | 'voided';

// One leg's derived grade. 'void' legs stay ON the ticket (a fan should see WHY
// their 3-leg ticket became a 2-leg ticket) and drop out of the effective count,
// which is what REPRICES the ticket to a lower rung of the ladder.
export type ParlayLegResult = 'pending' | 'won' | 'lost' | 'void';

// Which market a leg is on, and which side of it. 'total' pairs with over|under;
// 'spread' pairs with favorite|underdog. The backend enforces the pairing with a
// DB CHECK, so an impossible combination is unrepresentable rather than merely
// rejected.
export type ParlayMarket = 'total' | 'spread';
export type ParlayPick = 'over' | 'under' | 'favorite' | 'underdog';

// One game on the board's slate, as the builder renders it: both teams (ids, for
// the leg body; names, for the chips), kickoff, live/final status + score, and the
// CURRENT lines for both markets — which is what the four chips are built from.
// The team ids are NULLABLE (events.home_team_id / away_team_id are, same as
// EventListItem) — an unlinked side can't be named, so those rows render inert.
//
// THE LINES ARE STRINGS (`numeric` out of pg): keep them strings and format at the
// render boundary, so a half-point line never round-trips through a float.
//
// PER-MARKET AVAILABILITY is the point of these being independently nullable:
//   totalLine null      → no O/U chips on this game
//   spreadFavorite null → no spread chips on this game (the line and the favorite
//                         always arrive together or not at all, folded into one
//                         object so there's a single "is there a spread?" test)
//   both null           → the row renders with inert "No line yet" chips
// A game with only one lined market is still fully playable on that market.
export interface ParlaySlateGame {
  eventId: string;
  scheduledAt: string;
  startTimeTba?: boolean | null;   // a date with no start time (startLabel)
  status: EventListItem['status'];
  homeTeamId: string | null;
  homeTeam: string | null;
  awayTeamId: string | null;
  awayTeam: string | null;
  homeScore: number | null;
  awayScore: number | null;
  totalLine: string | null;
  spreadLine: string | null;
  spreadFavorite: { id: string; name: string | null } | null;
  // True when the CALLER is assigned to cover this game. Per-game rather than
  // per-board because a slate is a menu: this leg is closed to them, the rest
  // of the board is not. The builder renders a covered row inert exactly the
  // way it renders a started one. See ParlayBoardRead.entry.
  covering: boolean;
}

// One leg of one of the caller's tickets. `matchup` is the pre-joined
// "Away @ Home" line (null if either team is unlinked); `result` is the graded
// mark. The event fields are nullable because the read left-joins them.
//
// market / pick / line / favoriteTeam are THIS LEG'S FROZEN SNAPSHOT, taken when
// the ticket was placed — not the game's current line. That's why the slip can say
// "OVER 16.5" or "MIL -1.5" and stay truthful after the live line moves, or even
// after the live spread flips which team is favored. Render these, never the
// slate's; they are what the leg actually grades against.
//
// favoriteTeam / underdogTeam are populated for spread legs only (null on a total —
// nothing is favored in an over/under). Both sides are sent because a slip must
// name the team the pick is ON: "COL +1.5", not "MIL +1.5", which would read as
// Milwaukee being the underdog.
export interface ParlayLeg {
  legId: string;
  eventId: string;
  market: ParlayMarket;
  pick: ParlayPick;
  line: string;
  favoriteTeamId: string | null;
  favoriteTeam: string | null;
  underdogTeam: string | null;
  matchup: string | null;
  scheduledAt: string | null;
  startTimeTba?: boolean | null;   // a date with no start time (startLabel)
  eventStatus: EventListItem['status'] | null;
  homeScore: number | null;
  awayScore: number | null;
  result: ParlayLegResult;
}

// One of the caller's tickets. `multiplier` is `numeric` -> a STRING ("3.00"),
// same discipline as money: keep it a string, parse only at the render boundary
// (formatMultiplier). potentialPayout is stake × the CURRENT multiplier — what it
// pays if every leg still standing wins; on a settled ticket that number is
// history and payoutPoints is what actually paid. legCount/multiplier are
// REWRITTEN at settlement when a void drops a leg, so a repriced ticket shows its
// new rung here.
export interface ParlayTicket {
  id: string;
  contestId: string;
  stake: number;
  legCount: number;
  multiplier: string;
  potentialPayout: number;
  status: ParlayTicketStatus;
  payoutPoints: number | null;
  settledAt: string | null;
  createdAt: string;
  legs: ParlayLeg[];
}

// The board's rules, exactly as the backend will enforce them. `multipliers` is
// the ladder keyed by leg count AS A STRING (it lands in jsonb) — read it with
// String(legCount), and expect a rung for every count in [minLegs, maxLegs].
export interface ParlayRules {
  minLegs: number;
  maxLegs: number;
  minStake: number;
  maxStake: number;
  multipliers: Record<string, number>;
}

// GET /contests/:id/tickets — the whole builder context in one read: the rules,
// the caller's tickets (with legs), their ticket count against the cap, and the
// slate. `status` is the CONTEST status (lazy auto-locked on read, so it's
// honest): the builder is offered only while it's 'open'. Any authenticated fan
// may read it — it's a lobby surface — so a non-entrant sees the board with an
// empty ticket list.
export interface ParlayBoardRead {
  contestId: string;
  status: ContestStatus;
  rules: ParlayRules;
  myTicketCount: number;
  ticketCap: number;
  slate: ParlaySlateGame[];
  tickets: ParlayTicket[];
  // ----------------------------------------------------------------------
  // PARLAY IS THE ONE BOARD WHERE THE ADVISORY IS USUALLY `allowed: true`.
  //
  // A board referencing twenty games commits the fan to nothing — they choose
  // which games to leg. So covering one of them bars that LEG, not the board,
  // and the per-game `covering` flag on ParlaySlateGame is what the builder
  // greys. This board-level advisory refuses ONLY when what's left after the
  // covered games are removed can no longer reach rules.minLegs — i.e. when
  // there is no legal ticket to build at all.
  //
  // Grey the legs, not the board, unless THIS says otherwise.
  // ----------------------------------------------------------------------
  entry: EntryAdvisory;
}

// POST /contests/:id/tickets body. Legs must name DISTINCT slate games (one leg per
// game even across markets) and each leg's market must be LINED on its game — both
// are 400s otherwise, the second naming the game ("No spread yet on Rockies @
// Brewers").
//
// NOTE WHAT IS NOT SENT: the line. The server snapshots the game's CURRENT line
// onto the leg at creation. A client that could name its own line could name a
// stale or invented one, so the client picks a SIDE and the house says the number.
// This is also why a placed ticket is never edited — you cancel and rebuild, which
// re-snapshots at the then-current lines.
export interface BuildParlayTicketInput {
  stake: number;
  legs: Array<{ eventId: string; market: ParlayMarket; pick: ParlayPick }>;
}

// POST /contests/:id/tickets response — the built ticket plus the caller's new
// balance (the stake was just spent), so the ⚡ chip moves without a wallet
// re-read. 403 if the caller hasn't entered ("Enter the contest before building a
// ticket" — the board chains enter → ticket, exactly like squares' claim); 409s:
// 'Insufficient points', the ticket cap, or the slate having started.
export interface BuildParlayTicketResult {
  ticket: ParlayTicket;
  balance: number;
}

// DELETE /contests/:id/tickets/:ticketId response. The stake comes back as a
// signed 'adjustment' (a REFUND, not an earn — it must not inflate lifetime
// earned), the ticket row is deleted and its cap slot freed. 409 once the board
// has locked.
export interface CancelParlayTicketResult {
  contestId: string;
  canceledTicketId: string;
  refunded: number;
  balance: number;
}

// The board read. Lazy auto-locks on load, so `status` is honest even if the
// slate's earliest game kicked off since the row was written.
export const getParlayBoard = (token: string, id: string) =>
  authGet<ParlayBoardRead>(`/contests/${id}/tickets`, token);

// Build and stake a ticket. 403s for a caller with no entry, so the board enters
// first then retries (same chain squares uses for a first claim).
export const buildParlayTicket = (
  token: string,
  id: string,
  input: BuildParlayTicketInput,
) => authPost<BuildParlayTicketResult>(`/contests/${id}/tickets`, token, input);

// Tear a ticket up while the board is open — refunds the stake.
export const cancelParlayTicket = (token: string, id: string, ticketId: string) =>
  authDeleteJson<CancelParlayTicketResult>(`/contests/${id}/tickets/${ticketId}`, token);

// A multiplier as fans read it: "3" not "3.00", "2.5" not "2.50". Takes either
// the `numeric` string off a ticket or a plain ladder number; a genuinely
// unparseable value passes through rather than rendering NaN.
export function formatMultiplier(multiplier: string | number): string {
  const n = typeof multiplier === 'number' ? multiplier : Number(multiplier);
  if (!Number.isFinite(n)) return String(multiplier);
  return String(Number(n.toFixed(2)));
}

// A line as fans read it: "16.5" not "16.50", "3" not "3.0". Lines arrive as
// `numeric` strings, so this is the one place they become display text — never a
// float on the way through (a .5 line must survive verbatim). An unparseable value
// passes through rather than rendering NaN, same posture as formatMultiplier.
export function formatLine(line: string | number): string {
  const n = typeof line === 'number' ? line : Number(line);
  if (!Number.isFinite(n)) return String(line);
  return String(Number(n.toFixed(2)));
}

// A leg's market pick as the SLIP shows it — the ticket's own frozen snapshot:
//   total  → "OVER 16.5" / "UNDER 16.5"
//   spread → "MIL -1.5" (took the favorite) / "COL +1.5" (took the underdog)
//
// The spread label names THE TEAM THE PICK IS ON, with the sign that team carries:
// the favorite gives points (−), the underdog gets them (+). Naming the favorite
// either way and just flipping the sign would produce "MIL +1.5", which every
// reader parses as Milwaukee being the underdog — the exact opposite of the pick.
// Falls back to a generic anchor when that side's team name didn't come through
// (an unlinked team row).
export function parlayLegLabel(leg: {
  market: ParlayMarket;
  pick: ParlayPick;
  line: string;
  favoriteTeam?: string | null;
  underdogTeam?: string | null;
}): string {
  const line = formatLine(leg.line);
  if (leg.market === 'total') {
    return `${leg.pick === 'over' ? 'OVER' : 'UNDER'} ${line}`;
  }
  return leg.pick === 'favorite'
    ? `${leg.favoriteTeam ?? 'Favorite'} -${line}`
    : `${leg.underdogTeam ?? 'Underdog'} +${line}`;
}

// The ladder as the board's visual hook: "2 legs ×3 · 3 legs ×6 · 4 legs ×12".
// Keys are leg counts as strings, so sort them NUMERICALLY (string order would
// put "10" before "2").
export function parlayLadderLabel(multipliers: Record<string, number>): string {
  return Object.entries(multipliers)
    .map(([legs, mult]) => [Number(legs), mult] as const)
    .filter(([legs]) => Number.isFinite(legs))
    .sort((a, b) => a[0] - b[0])
    .map(([legs, mult]) => `${legs} legs ×${formatMultiplier(mult)}`)
    .join(' · ');
}

// A parlay board is FREE to enter -- the TICKET is the buy -- so where a pick'em
// card shows its entry cost, a parlay card shows the stake range off
// config.minStake/maxStake ("25–500 pts/ticket"). Falls back to the documented
// backend defaults (25/500) when the keys are missing on an older/odd row, and
// collapses to a single figure when the bounds are equal.
export function parlayStakeRangeLabel(config: ContestConfig): string {
  const min = typeof config.minStake === 'number' && config.minStake > 0 ? config.minStake : 25;
  const rawMax = typeof config.maxStake === 'number' && config.maxStake > 0 ? config.maxStake : 500;
  const max = rawMax >= min ? rawMax : min;
  return min === max
    ? `${points(min)} pts/ticket`
    : `${points(min)}–${points(max)} pts/ticket`;
}

// ============================================================================
// THE ENGAGEMENT ECONOMY — what passive activity is worth, and the admin dials
// that set it. Mirrors economy.service.ts / points-ledger.service.ts.
//
// POINTS ONLY, same as everything else on this ledger: a closed-loop score with
// no cash value. An "earn" is a fan being paid for showing up, reading, and
// picking — never for spending money.
//
// TWO AUDIENCES, one table pair, and the split matters for the types below:
//   * FAN   — GET /points/earn-menu + POST /points/engagement. Point values come
//             back PRE-MULTIPLIED (a live 2x weekend turns a 25-point check-in
//             into 50) with the promotion named alongside, so the UI never does
//             the arithmetic. Multipliers here are NUMBERS: the backend's config
//             cache is the one place the numeric(3,1) crosses to Number().
//   * ADMIN — GET/PATCH /economy/actions, CRUD /economy/promotions. These return
//             raw table rows, so a promotion's multiplier arrives as the numeric
//             STRING pg hands over. Format it with formatMultiplier(), never
//             math on it — same rule money lives under (CLAUDE.md).
// ============================================================================

// Every action_type the economy knows. The set is CODE-DEFINED on the backend
// (engagement-actions.ts): each one needs a hook that can actually fire it, so
// admins tune the rows but never add or remove them. Mirrored here because the
// promotion editor's applies-to picker has to offer exactly this list.
export const ENGAGEMENT_ACTION_TYPES = [
  'daily_checkin',
  'watch_live_game',
  'article_read',
  'national_pick',
  'team_follow',
  'referral_bonus',
] as const;

export type EngagementActionType = (typeof ENGAGEMENT_ACTION_TYPES)[number];

// What a CLIENT may self-report. referral_bonus is server-fired only — it's
// worth 100 points and pays SOMEONE ELSE, so a self-reportable one would be a
// mint. The endpoint's zod enum enforces this; the type stops us sending it.
export type ClientEarnAction = Exclude<EngagementActionType, 'referral_bonus'>;

// POST /points/engagement's answer. THE IMPORTANT PART: an engagement earn
// never errors at the fan. Hitting today's cap comes back `capped`, a disabled
// or zero-valued action comes back `skipped`, and BOTH carry a null balance and
// null points — nothing was written. Only a real earn has numbers in it.
export interface EarnResult {
  balance: number | null;
  lifetimeEarned: number | null;
  // Today's limit swallowed it.
  capped: boolean;
  // The action is off, unknown, or priced at 0.
  skipped: boolean;
  eventId: string | null;
  // What actually landed, promotion already applied.
  points: number | null;
  // Set only when a promotion boosted this earn — what to tell the fan.
  promotion: { name: string; multiplier: number } | null;
}

// Report an engagement action. Fire-and-mostly-forget: see useEngagementEarn in
// earn-context.tsx, which is the only thing that should call this.
export const earnEngagement = (token: string, actionType: ClientEarnAction) =>
  authPost<EarnResult>('/points/engagement', token, { actionType });

// One live promotion, as the banner strip reads it. appliesTo null = every
// engagement earn, which the UI words differently ("on everything").
export interface EarnMenuPromotion {
  name: string;
  multiplier: number;
  endsAt: string;
  appliesTo: string[] | null;
}

// One row of the Ways-to-earn panel. `points` is what it pays RIGHT NOW;
// `basePoints` is the unpromoted value, which only differs when `promotion` is
// set — that pair is what lets the panel strike the old number through instead
// of showing a bigger one with no explanation. dailyCap 0 = uncapped, in which
// case remainingToday is null (render "unlimited", never "0 left").
export interface EarnMenuItem {
  actionType: string;
  label: string;
  description: string | null;
  points: number;
  basePoints: number;
  dailyCap: number;
  usedToday: number;
  remainingToday: number | null;
  promotion: { name: string; multiplier: number; endsAt: string } | null;
}

export interface EarnMenu {
  items: EarnMenuItem[];
  promotions: EarnMenuPromotion[];
}

// The whole panel in one call — enabled actions at today's price, the caller's
// usage against each cap, and the live promotion banners. Open to every
// authenticated role (everyone has a wallet).
export const getEarnMenu = (token: string) =>
  authGet<EarnMenu>('/points/earn-menu', token);

// ---- Admin: the actions table ----------------------------------------------

// A raw engagement_actions row. updatedAt/updatedBy are null until an admin has
// tuned it — "never touched since seed" is a real state the console shows.
export interface EngagementAction {
  id: string;
  actionType: string;
  label: string;
  description: string | null;
  points: number;
  dailyCap: number;
  enabled: boolean;
  sortOrder: number;
  updatedAt: string | null;
  updatedBy: string | null;
}

// PATCH body. Every field optional, but an EMPTY patch is a 400 (it would stamp
// the audit trail for a non-event). `description: null` CLEARS it; omitting it
// leaves it alone — the one field where null and undefined differ.
export interface UpdateEngagementActionInput {
  points?: number;
  dailyCap?: number;
  enabled?: boolean;
  label?: string;
  description?: string | null;
  sortOrder?: number;
}

// The DB CHECK bounds, mirrored here so the console can refuse an out-of-range
// value before the round-trip. The backend's zod mirrors the same constraints —
// three copies of one truth, on purpose: the DB is the guarantee, zod turns a
// violation into a readable 400, and this turns it into an inline field error.
export const ACTION_POINTS_MAX = 500;
export const ACTION_DAILY_CAP_MAX = 20;

// Every row, DISABLED INCLUDED — a disabled action is what an admin came for.
// admin + regional_manager (RM is read-only; the PATCH below 403s for them).
export const getEngagementActions = (token: string) =>
  authGet<{ items: EngagementAction[] }>('/economy/actions', token);

// Tune one action. Admin only. There is deliberately no create/delete: the
// action SET ships with code (a hook must exist to fire it), so `enabled: false`
// is the delete equivalent — it stops paying, the row and its history survive.
export const updateEngagementAction = (
  token: string,
  id: string,
  input: UpdateEngagementActionInput,
) => authPatch<EngagementAction>(`/economy/actions/${id}`, token, input);

// ---- Admin: promotions ------------------------------------------------------

// Filters by WINDOW relative to now, not by `enabled`: a disabled promotion
// inside its window still lists as active (with enabled:false), because that's
// exactly what an admin asking "why isn't the 2x running?" needs to see.
export type PromotionScope = 'upcoming' | 'active' | 'past' | 'all';

// A raw point_promotions row. `multiplier` is the numeric STRING pg returns —
// formatMultiplier() to display, Number() only where arithmetic is unavoidable.
export interface PointPromotion {
  id: string;
  name: string;
  multiplier: string;
  startsAt: string;
  endsAt: string;
  // null = ALL engagement earns (the platform-wide case).
  appliesTo: string[] | null;
  enabled: boolean;
  createdBy: string | null;
  createdAt: string;
}

export interface CreatePromotionInput {
  name: string;
  // 1–5. Sent as a NUMBER (the API's zod takes a number and does the .toFixed(1)
  // itself before handing pg the decimal string).
  multiplier: number;
  startsAt: string;
  endsAt: string;
  appliesTo?: string[] | null;
  enabled?: boolean;
}

export interface UpdatePromotionInput {
  name?: string;
  multiplier?: number;
  startsAt?: string;
  endsAt?: string;
  // null WIDENS to all engagement earns; omitted leaves the targeting alone.
  appliesTo?: string[] | null;
  enabled?: boolean;
}

export const PROMOTION_MULTIPLIER_MIN = 1;
export const PROMOTION_MULTIPLIER_MAX = 5;

export const getPromotions = (token: string, scope: PromotionScope = 'all') =>
  authGet<{ items: PointPromotion[]; scope: PromotionScope }>(
    `/economy/promotions?scope=${scope}`,
    token,
  );

export const createPointPromotion = (token: string, input: CreatePromotionInput) =>
  authPost<PointPromotion>('/economy/promotions', token, input);

// Any field, including the enabled kill switch, on a RUNNING promotion — that's
// the point of having one (a 5x melting the economy gets turned down at 9pm).
export const updatePointPromotion = (
  token: string,
  id: string,
  input: UpdatePromotionInput,
) => authPatch<PointPromotion>(`/economy/promotions/${id}`, token, input);

// Hard delete ONLY while startsAt is still in the future. A promotion that has
// run is referenced by ledger notes and comes back 409 — the console shows
// Disable instead of Delete for those, so this should never see one.
export const deletePointPromotion = (token: string, id: string) =>
  authDeleteJson<{ deleted: boolean; id: string }>(
    `/economy/promotions/${id}`,
    token,
  );

// Where a promotion sits relative to now. Derived client-side for the row chips
// on the admin page (the list is fetched with scope=all so all three show at
// once); the server's own scope filter uses the same boundaries.
export function promotionWindowState(
  p: Pick<PointPromotion, 'startsAt' | 'endsAt'>,
  now: number = Date.now(),
): 'upcoming' | 'active' | 'past' {
  const starts = new Date(p.startsAt).getTime();
  const ends = new Date(p.endsAt).getTime();
  if (now < starts) return 'upcoming';
  if (now >= ends) return 'past';
  return 'active';
}

// ============================================================================
// BEAT THE ORACLE — the first Arena game, under /arena/oracle.
//
// FREE, DAILY, ONE PICK. Not a contest: no entry cost, no entry row, no
// lifecycle beyond "today's game" — which is why it mounts at /arena/<game>
// rather than under /contests. Mirrors oracle.service.ts on the backend.
//
// EVERY FAN ROUTE HERE IS UNGATED (no @Roles) — any authenticated caller plays,
// staff included. The Arena is the free front door, so the nav link and the
// page access are all-roles, matching.
//
// THE OUTCOME FIELD IS THE CONTRACT. The backend collapses three nullable
// columns (day status, correct, points) into ONE 'pending' | 'win' | 'loss' |
// 'void' on both the day card's myPick and every history row. Nothing here
// re-derives it from the parts — a client that inferred "graded" from
// `correct !== null` would call a voided day a loss.
// ============================================================================

// Oracle day lifecycle. 'scheduled' is included for completeness but a fan
// never sees it: GET /arena/oracle/today runs ensureOpen first, which flips any
// due day to 'open' before the card is built.
export type OracleDayStatus = 'scheduled' | 'open' | 'graded' | 'voided';

// Which side of the matchup — the Oracle's call, and the settled result.
export type OracleSide = 'home' | 'away';

// Ride WITH the house engine, or FADE it. Riding is safe and pays flat; fading
// pays the Oracle's own odds back at whoever beat it.
export type OracleChoice = 'ride' | 'fade';

// How one pick turned out. Pre-derived server-side — see the header.
export type OracleOutcome = 'pending' | 'win' | 'loss' | 'void';

// What recordPlay did to the play streak. 'frozen' in particular is a thing the
// UI must ANNOUNCE (a freeze was spent to save the streak), not swallow;
// 'already_recorded' is the idempotent re-pick and says nothing new.
export type StreakOutcome =
  | 'started'
  | 'continued'
  | 'frozen'
  | 'reset'
  | 'already_recorded';

// The shared Arena streak block — identical on the day card and the pick
// response, so both render it through the same component.
export interface OracleStreaks {
  // Showing up. Moves on distinct played days; a missed day is forgiven by a
  // freeze or resets it.
  playStreak: number;
  // Being right. Moves only on results, and a VOID never touches it.
  winStreak: number;
  bestWinStreak: number;
  // Banked forgiveness, 0..2 (MAX_FREEZES on the backend).
  freezes: number;
  // Played days banked toward the next freeze, 0..6.
  freezeProgress: number;
  // Derived server-side so the rail never does the arithmetic. Reads 0 when the
  // fan is at the freeze cap — the card hides the line there rather than
  // promising a freeze that can't land.
  daysToNextFreeze: number;
  lastPlayedDate: string | null;
}

// A badge the fan owns. The backend deliberately ships NO names or art — what a
// fan EARNED must not change with a redesign — so the copy lives client-side,
// keyed off `key`. See oracleBadgeMeta.
export interface OracleBadge {
  key: string;
  earnedAt: string;
  // Snapshot data captured at earn time (which streak, which pick). Display
  // only; nothing branches on it.
  metadata: Record<string, unknown> | null;
}

// Today's card. Everything the Oracle screen renders about the game itself.
export interface OracleDay {
  id: string;
  date: string;
  status: OracleDayStatus;
  // "Away at Home", already assembled (a team with no row degrades to TBD).
  matchup: string;
  homeTeam: string | null;
  awayTeam: string | null;
  // THE SIDE A FADE BACKS — the mirror of oracle.team below, and sent for
  // exactly the same reason: so the card can say "back the Marlins to win 21"
  // without joining sides to names. Deriving it here from homeTeam/awayTeam +
  // oracle.side is the very join oracle.team exists to avoid, and it is the one
  // that breaks quietly when a rep-created event has no linked team row.
  //
  // NOT inside `oracle`, deliberately: that block is the HOUSE'S POSITION, and
  // this is the one position the house did not take.
  //
  // NULLABLE, exactly like oracle.team. The API sends the raw null rather than a
  // placeholder because the fallback ("the away side") is fan-facing copy, and
  // that lives here — see sideName() in today-card.tsx.
  fadeTeam: string | null;
  oracle: {
    side: OracleSide;
    // 50..80, per the CHECK constraint. Never 100 — the fade multiplier would
    // divide by zero.
    confidence: number;
    // Which actual team the Oracle is on, so the card says "the Oracle likes
    // Milwaukee" without joining sides to names.
    team: string | null;
  };
  // What each side pays TODAY, at this day's confidence, with the current
  // admin-tuned reward values — PRE-COMPUTED by the same function that grades
  // the pick, so the card shows the number that lands in the wallet rather than
  // a base plus a formula. Rendered VERBATIM: never recomputed here, and the
  // fade figure is never derived from the confidence. That formula is
  // server-owned and admin-tunable — the confidence ceiling moved 95 → 80 (and
  // the fade cap 30 → 40) without a line of this client changing.
  //
  // 0 MEANS AN ADMIN DISABLED THAT REWARD — a config state the API reports
  // honestly rather than papering over. It is not a prize of nothing, so the
  // card suppresses that side's promise line rather than rendering "win 0".
  payouts: { ride: number; fade: number };
  // The live ride/fade split. The social pressure IS the feature.
  split: { ride: number; fade: number; total: number };
  // Picks close at KICKOFF (the event's scheduled_at), not at midnight.
  locksAt: string;
  locked: boolean;
  event: {
    id: string;
    status: string;
    homeScore: number | null;
    awayScore: number | null;
  };
  // Which side actually covered. null while open, and null on a VOID — a
  // washed day has no answer, which is different from not having one yet.
  resultSide: OracleSide | null;
  myPick: {
    choice: OracleChoice;
    outcome: OracleOutcome;
    pointsAwarded: number | null;
  } | null;
}

// GET /arena/oracle/today. `day: null` is NOT an error — a day with no game
// still returns the streak block, because the streak is why the fan opened the
// app and 404ing the screen would hide it.
export interface OracleToday {
  date: string;
  day: OracleDay | null;
  streaks: OracleStreaks;
  badges: OracleBadge[];
  // Refuses when the fan covers today's game — see EntryAdvisory. The streak
  // block and the Oracle's call still render; only the two buttons go.
  entry: EntryAdvisory;
}

// POST /arena/oracle/pick response.
export interface OraclePickResult {
  pick: { id: string; choice: OracleChoice; createdAt: string };
  date: string;
  lockedAt: string;
  streaks: OracleStreaks;
  streakOutcome: StreakOutcome;
  // Freezes spent covering missed days (0 unless streakOutcome === 'frozen').
  freezesConsumed: number;
  // True when this play crossed the 7-day mark and minted a freeze.
  freezeEarned: boolean;
}

export interface OracleHistoryItem {
  pickId: string;
  eventId?: string; // absent from an API older than 2026-12-16
  date: string;
  matchup: string;
  choice: OracleChoice;
  oracleSide: OracleSide;
  confidence: number;
  resultSide: OracleSide | null;
  outcome: OracleOutcome;
  pointsAwarded: number | null;
}

// GET /arena/oracle/history — the last 30, with the fan's record over exactly
// that window so the header line needs no second call. Voids are excluded from
// both sides of the record: a washed day was neither a win nor a loss.
export interface OracleHistory {
  items: OracleHistoryItem[];
  record: { wins: number; losses: number; fadeWins: number; window: number };
}

// GET /arena/oracle/leaderboard — TWO boards, because they answer two different
// questions. Weekly points is "who is winning right now" (resets Monday ET, and
// is summed from the LEDGER so streak bonuses count). Slayers is career fade
// wins, never resets, and is the game's status symbol.
export interface OracleLeaderboards {
  weekly: {
    window: string;
    items: Array<{
      rank: number;
      userId: string;
      displayName: string;
      badges?: string[];
      points: number;
      picks: number;
    }>;
  };
  slayers: {
    window: string;
    items: Array<{
      rank: number;
      userId: string;
      displayName: string;
      badges?: string[];
      fadeWins: number;
      hasBadge: boolean;
    }>;
  };
}

export const getOracleToday = (token: string) =>
  authGet<OracleToday>('/arena/oracle/today', token);

// 404 = nothing scheduled today, 409 = locked at kickoff OR already picked.
// All three surface as the shared "<status> <message>" Error; the card matches
// on the status prefix to decide whether to re-read the day (a 409 means the
// screen is stale) or just say what happened.
export const submitOraclePick = (token: string, choice: OracleChoice) =>
  authPost<OraclePickResult>('/arena/oracle/pick', token, { choice });

export const getOracleHistory = (token: string) =>
  authGet<OracleHistory>('/arena/oracle/history', token);

export const getOracleLeaderboard = (token: string) =>
  authGet<OracleLeaderboards>('/arena/oracle/leaderboard', token);

// ---- Oracle display helpers -------------------------------------------------

// The badge copy the backend deliberately doesn't ship. Keys mirror
// ORACLE_BADGES in arena-items.service.ts; an unknown key (a badge shipped by a
// newer API than this build) degrades to a generic medallion rather than
// rendering nothing, because a fan who EARNED something must always see it.
export function oracleBadgeMeta(key: string): {
  icon: string;
  name: string;
  hint: string;
} {
  switch (key) {
    case 'oracle_slayer':
      return {
        icon: '🏆',
        name: 'Oracle Slayer',
        hint: '10 career wins disagreeing with the Oracle — you beat the house on purpose',
      };
    case 'oracle_streak_10':
      return { icon: '🔮', name: 'Ten Straight', hint: '10-win streak' };
    case 'oracle_streak_20':
      return { icon: '👑', name: 'Twenty Straight', hint: '20-win streak' };
    default:
      return { icon: '🎖️', name: key.replace(/_/g, ' '), hint: 'Arena badge' };
  }
}

// "Locks in 1h 24m" / "Locks in 45s" / "Locking now". Coarse above an hour,
// down to seconds in the last minute — the granularity a fan actually reads at
// each distance, and the reason the card's ticker runs every second.
export function oracleLockCountdown(locksAt: string, now: number = Date.now()): string {
  const ms = new Date(locksAt).getTime() - now;
  if (Number.isNaN(ms)) return '';
  if (ms <= 0) return 'Locking now';
  const secs = Math.floor(ms / 1000);
  if (secs < 60) return `Locks in ${secs}s`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `Locks in ${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Locks in ${hrs}h ${mins % 60}m`;
  return `Locks in ${Math.round(hrs / 24)}d`;
}

// "You disagree with the Oracle" / "You agree with the Oracle" — the locked-in
// state the buttons become. Fans see Agree and Disagree (2026-12-27); 'ride' and
// 'fade' stay the API's code names for the two sides.
export function oracleChoiceLabel(choice: OracleChoice): string {
  return choice === 'fade'
    ? 'You disagree with the Oracle'
    : 'You agree with the Oracle';
}

// The graded reveal, in the fan's own terms. FOUR readings, not two, because a
// RIDE and a FADE lose for opposite reasons and one line can't cover both:
// a fade loss means the Oracle was right, but a ride loss means the Oracle was
// WRONG and the fan went with it. Telling a rider "the Oracle was right" after
// they lost alongside it is simply false.
//
// Never mocking, in any branch — the fan comes back tomorrow.
export function oracleOutcomeCopy(
  choice: OracleChoice,
  outcome: OracleOutcome,
): { headline: string; sub: string } {
  if (outcome === 'void') {
    return {
      headline: 'No result, streaks safe.',
      sub: 'The game was washed, so nothing counted against you. Your streaks carry.',
    };
  }
  if (outcome === 'pending') {
    return {
      headline: 'The machine and the crowd await the final.',
      sub: 'Your call is locked in. Come back when this one settles.',
    };
  }
  if (outcome === 'win') {
    return choice === 'fade'
      ? {
          headline: 'You beat the Oracle.',
          sub: 'You took the other side and the other side landed.',
        }
      : {
          headline: 'You and the Oracle got it right.',
          sub: 'The Oracle called it and you agreed.',
        };
  }
  return choice === 'fade'
    ? {
        headline: 'The Oracle was right.',
        sub: 'It held this time. There is another call tomorrow.',
      }
    : {
        headline: 'The Oracle missed this one.',
        sub: 'You agreed with it and it went the other way. Tomorrow is a fresh call.',
      };
}

// The inline celebration after a pick lands. Reads the streak's OWN account of
// what happened rather than diffing numbers client-side — 'frozen' and 'reset'
// are both "the play streak moved" to a diff, and they mean opposite things.
export function streakOutcomeCopy(
  outcome: StreakOutcome,
  streaks: OracleStreaks,
  freezesConsumed: number,
): string {
  switch (outcome) {
    case 'frozen':
      return `❄️ ${
        freezesConsumed === 1 ? 'A freeze' : `${freezesConsumed} freezes`
      } saved your streak — ${streaks.playStreak} 🔥`;
    case 'reset':
      return `Fresh start — play streak: ${streaks.playStreak} 🔥`;
    default:
      return `Play streak: ${streaks.playStreak} 🔥`;
  }
}

// ============================================================================
// FOXX TRAIL — the second Arena game, under /arena/trail.
//
// A SEASON, NOT A DAY. The Oracle is one call with no memory beyond a streak;
// the Trail is a route of ordered towns, a per-fan POSITION on that route, and a
// collection (pennants) that accumulates over months. Same free-daily chassis,
// same streak block, completely different shape of progress — which is why the
// two games get two sections here rather than one generic one.
//
// THE STREAK BLOCK IS SHARED, deliberately and on the backend's own terms
// (trail.service.ts's streakBlock is a copy of the Oracle's, so "the streak
// widget is one component that renders against any Arena game's response").
// Aliased below rather than re-declared — two identical interfaces would drift.
//
// THE OUTCOME FIELD IS THE CONTRACT, same as the Oracle: myPick.outcome arrives
// pre-collapsed to pending/win/loss/void. Nothing here re-derives it from the
// day status and a nullable `correct`.
//
// TWO SHAPES THE BACKEND IS INCONSISTENT ABOUT, both typed defensively here
// because a client that assumed the happy path would crash on an empty platform:
//   * GET /map's no-season branch omits `seasonTrophyHeld` entirely.
//   * GET /leaderboard's no-season branch returns `season_board: null` (snake
//     case) instead of `seasonBoard`, so the field is genuinely absent there.
// Both are optional below. Do NOT "fix" them by asserting — the null branches
// are what an un-seeded environment returns.
// ============================================================================

// Trail day lifecycle. A fan never sees 'scheduled' (GET today runs the auto-
// open sweep first) and 'voided' is how a REST STOP resolves in v1.
export type TrailDayStatus = 'scheduled' | 'open' | 'graded' | 'voided';

// Which team. The Trail has no house opinion to ride or fade — you pick a side.
export type TrailSide = 'home' | 'away';

// Same pre-derived outcome union the Oracle ships.
export type TrailOutcome = 'pending' | 'win' | 'loss' | 'void';

// The shared Arena streak block, under the name the Arena surfaces use. Same
// object the Oracle returns — see the header.
export type ArenaStreaks = OracleStreaks;

// The lock countdown is Arena-shared, not Oracle-specific: both games lock at
// first pitch and both read the same coarse-to-fine string. Re-exported under
// the Arena name rather than duplicated; the Oracle's own files keep the name
// they were written against.
export const arenaLockCountdown = oracleLockCountdown;

// The season the bus is driving. `sport` is free text on purpose (a demo season
// on a sport we don't stream yet must not need an ALTER TYPE).
export interface TrailSeason {
  id: string;
  sport: string;
  name: string;
  startsOn: string | null;
  endsOn: string | null;
  status: string;
  createdAt: string;
}

// A town's school, when the route pinned one. Null for a town with no linked
// institution — the route is editorial, and a stop can be a place rather than a
// program.
export interface TrailSchool {
  name: string;
  mascot: string | null;
  city: string | null;
  stateCode: string | null;
}

// Today's stop. NOTE the field name: the day card calls it `name`, while the
// MAP's town rows call the same thing `townName`. Mirrored as-is rather than
// normalised — these are the contract, and quietly renaming one would hide a
// backend change behind a client that still compiled.
export interface TrailTown {
  id: string;
  positionIndex: number;
  name: string;
  region: string;
  // The correspondent's one-liner about the place. The thing that makes this a
  // town rather than a fixture, and the only editorial copy on the card.
  intro: string | null;
  school: TrailSchool | null;
}

export interface TrailDay {
  id: string;
  date: string;
  status: TrailDayStatus;
  town: TrailTown;
  // STATED, not inferred from a null event: a rest stop is its own card (the
  // bus parked), and v1 auto-voids it so streaks survive untouched.
  restStop: boolean;
  // "Away at Home", pre-assembled. NULL on a rest stop — there is no game.
  matchup: string | null;
  homeTeam: string | null;
  awayTeam: string | null;
  // The live split. The social pressure IS the feature, same as the Oracle's.
  split: { home: number; away: number; total: number };
  // Kickoff, which is also the lock. NULL on a rest stop.
  locksAt: string | null;
  // Defaults TRUE server-side when there is no event to compare against, so a
  // rest stop never reads as pickable.
  locked: boolean;
  event: {
    id: string;
    status: string;
    homeScore: number | null;
    awayScore: number | null;
  } | null;
  // Which side actually covered. null while open, and null on a rest stop.
  winnerSide: TrailSide | null;
  myPick: {
    side: TrailSide;
    outcome: TrailOutcome;
    pointsAwarded: number | null;
  } | null;
}

// The Scenic Route: seven played days in one ET week opens a chest. All-or-
// nothing by design — a partial reward for five days would make the seventh
// optional.
export interface TrailScenicRoute {
  weekStart: string;
  daysPlayed: number;
  daysToChest: number;
  earnedThisWeek: boolean;
}

// Where the fan is on the route. Zeros (never null) for a fan who hasn't played
// this season — "town 0 of 6" is the honest starting line.
export interface TrailProgress {
  position: number;
  pennants: number;
  townCount: number;
  // Pre-rendered server-side ("town 1 of 6") so every client says it the same
  // way. Rendered verbatim; nothing here rebuilds it from the parts.
  label: string;
  scenicRoute: TrailScenicRoute;
}

// GET /arena/trail/today. `season: null` (no active season) and `day: null` (no
// town scheduled) are BOTH normal — the streak block still renders, because the
// streak is why the fan opened the app.
export interface TrailToday {
  date: string;
  season: TrailSeason | null;
  day: TrailDay | null;
  progress: TrailProgress | null;
  streaks: ArenaStreaks;
  // Duplicates progress.scenicRoute when a season is live; null when none is.
  scenicRoute: TrailScenicRoute | null;
  // Refuses when the fan covers the town's game — see EntryAdvisory. The town,
  // the map and the streak rail are untouched; only the two buttons go.
  entry: EntryAdvisory;
}

// POST /arena/trail/pick response. The chest fires inside the same transaction
// as the pick, so it lands here rather than on a later read.
export interface TrailPickResult {
  pick: { id: string; side: TrailSide; createdAt: string };
  date: string;
  town: { name: string; region: string };
  seasonName: string;
  lockedAt: string | null;
  streaks: ArenaStreaks;
  streakOutcome: StreakOutcome;
  freezesConsumed: number;
  freezeEarned: boolean;
  scenicRoute: {
    weekStart: string;
    daysPlayed: number;
    daysToChest: number;
    // null unless THIS play was the seventh of the week. `freezeGranted: false`
    // means the fan was already at the freeze cap — a fact, not an error.
    chest: { points: number; freezeGranted: boolean } | null;
  };
}

// One stop on the map. `pennant` is this fan's own — the backend joins their
// user_items in, so the client never asks "do I own this town" per row.
export interface TrailMapTown {
  id: string;
  positionIndex: number;
  townName: string;
  region: string;
  intro: string | null;
  school: TrailSchool | null;
  pennant: boolean;
  earnedAt: string | null;
  // When (and whether) this town has its day on the calendar yet, so the map can
  // say "coming Thursday" ahead of the bus.
  scheduledDate: string | null;
  dayStatus: TrailDayStatus | null;
}

// A leg of the route. `complete` is counted from pennants held; `trophyHeld` is
// the durable item row. Shown side by side deliberately — a leg that reads
// complete with no trophy is a grading bug that should be visible.
export interface TrailRegion {
  region: string;
  towns: number;
  pennants: number;
  complete: boolean;
  trophyKey: string;
  trophyHeld: boolean;
}

export interface TrailMap {
  season: TrailSeason | null;
  towns: TrailMapTown[];
  regions: TrailRegion[];
  progress: TrailProgress | null;
  // Absent on the no-season branch — see the header.
  seasonTrophyHeld?: boolean;
}

// A collected item. The backend ships NO names or art (what a fan EARNED must
// not change with a redesign); `metadata` is the snapshot captured at earn time
// and is the only reason the pennant book can render a town that a completed
// season has since archived.
export interface TrailItem {
  key: string;
  type: string;
  earnedAt: string;
  metadata: Record<string, unknown> | null;
}

export interface TrailPennants {
  pennants: TrailItem[];
  trophies: TrailItem[];
  totals: { pennants: number; trophies: number };
}

// GET /arena/trail/leaderboard — two boards answering two questions. WEEKLY is
// what keeps the game joinable (a fan who finds the Trail in week nine can't
// catch a 40-town position but can absolutely win this week); SEASON is the
// standings.
export interface TrailLeaderboards {
  season: TrailSeason | null;
  weekly: {
    window: string;
    items: Array<{
      rank: number;
      userId: string;
      displayName: string;
      badges?: string[];
      pennants: number;
      plays: number;
    }>;
  } | null;
  // Optional, not merely nullable — the no-season branch omits the key. See the
  // header.
  seasonBoard?: {
    window: string;
    townCount: number;
    items: Array<{
      rank: number;
      userId: string;
      displayName: string;
      badges?: string[];
      position: number;
      pennants: number;
    }>;
  } | null;
}

export const getTrailToday = (token: string) =>
  authGet<TrailToday>('/arena/trail/today', token);

// 404 = no season or no town today, 409 = rest stop / locked at first pitch /
// already called. Same "<status> <message>" Error every route here throws; the
// town card matches on the prefix to decide whether to re-read (a 409 means the
// screen is stale) or just say what happened.
export const submitTrailPick = (token: string, side: TrailSide) =>
  authPost<TrailPickResult>('/arena/trail/pick', token, { side });

export const getTrailMap = (token: string) =>
  authGet<TrailMap>('/arena/trail/map', token);

export const getTrailPennants = (token: string) =>
  authGet<TrailPennants>('/arena/trail/pennants', token);

export const getTrailLeaderboard = (token: string) =>
  authGet<TrailLeaderboards>('/arena/trail/leaderboard', token);

// ---- Trail display helpers --------------------------------------------------

// Which actual team a side is, for a button that has to say "Milwaukee" rather
// than "home". Degrades to the side's own name rather than to null so the
// button always has a label.
export function trailSideTeam(day: TrailDay, side: TrailSide): string {
  const team = side === 'home' ? day.homeTeam : day.awayTeam;
  return team ?? (side === 'home' ? 'Home' : 'Away');
}

// The graded reveal, in the fan's own terms. FOUR readings, because the Trail's
// loss is not the Oracle's: a wrong call here doesn't cost you your place, it
// just means the bus doesn't move. Saying "you lost" would be both harsher and
// less true than "the bus waits", which is the actual game state.
//
// Never mocking, in any branch — the fan comes back tomorrow, and tomorrow is
// the same town.
export function trailOutcomeCopy(
  outcome: TrailOutcome,
  town: string,
  progress: { position: number; townCount: number } | null,
): { headline: string; sub: string } {
  if (outcome === 'void') {
    return {
      headline: 'Rest stop — streaks safe.',
      sub: 'No game to call, so nothing counted against you. Your streaks carry.',
    };
  }
  if (outcome === 'pending') {
    return {
      headline: 'The bus is idling.',
      sub: 'Your call is locked in. Come back when this one settles.',
    };
  }
  if (outcome === 'win') {
    return {
      headline: `PENNANT CLAIMED: ${town} 🏁`,
      sub: progress
        ? `The bus rolls on (town ${progress.position} of ${progress.townCount}).`
        : 'The bus rolls on.',
    };
  }
  return {
    headline: 'The bus waits.',
    sub: `Same town, new chance tomorrow. ${town} isn't going anywhere.`,
  };
}

// The inline celebration after a Trail pick lands. Same three-way read as the
// Oracle's (a freeze SAVING a streak and a streak RESETTING are both "the number
// moved" to a diff, and they mean opposite things) — in the Trail's voice.
export function trailStreakCopy(
  outcome: StreakOutcome,
  streaks: ArenaStreaks,
  freezesConsumed: number,
): string {
  switch (outcome) {
    case 'frozen':
      return `❄️ ${
        freezesConsumed === 1 ? 'A freeze' : `${freezesConsumed} freezes`
      } saved your streak — play streak ${streaks.playStreak} 🔥`;
    case 'reset':
      return `Back on the bus — play streak ${streaks.playStreak} 🔥`;
    default:
      return `The bus is boarding — play streak ${streaks.playStreak} 🔥`;
  }
}

// The pennant book's card copy, read out of the earn-time SNAPSHOT rather than
// out of a live town row — which is the whole reason the snapshot exists. A
// pennant minted before a field was captured degrades to something renderable
// instead of blanking a card the fan genuinely earned.
export function trailItemMeta(item: TrailItem): {
  title: string;
  region: string | null;
  season: string | null;
  date: string | null;
} {
  const m = item.metadata ?? {};
  const str = (v: unknown): string | null =>
    typeof v === 'string' && v.trim() !== '' ? v : null;
  return {
    title: str(m.townName) ?? str(m.region) ?? 'Collected',
    region: str(m.region),
    season: str(m.seasonName),
    // The snapshot's own date if it captured one, else the day the pennant was
    // earned — as an ET day. `earnedAt.slice(0, 10)` would give the UTC day,
    // which puts anything collected after 8 PM ET on tomorrow's card.
    date: str(m.date) ?? (etDateKey(item.earnedAt) || null),
  };
}

// A trophy's copy. Leg trophies carry a region, the season trophy doesn't — one
// glyph and one line each, keyed off what the snapshot actually holds.
export function trailTrophyMeta(item: TrailItem): {
  icon: string;
  title: string;
  sub: string | null;
} {
  const meta = trailItemMeta(item);
  const towns = typeof item.metadata?.towns === 'number' ? item.metadata.towns : null;
  if (meta.region) {
    return {
      icon: '🏆',
      title: `${meta.region} — leg complete`,
      sub: towns ? `Every one of ${towns} towns` : meta.season,
    };
  }
  return {
    icon: '👑',
    title: meta.season ? `${meta.season} — the whole road` : 'Season complete',
    sub: towns ? `All ${towns} towns` : null,
  };
}

// ============================================================================
// CORRESPONDENT'S CALL — the third Arena game, under /arena/call.
//
// WEEKLY, NOT DAILY, and almost every difference from the Oracle and the Trail
// falls out of that one fact. ONE covered local game becomes the week's event,
// the correspondent publishes a five-question card by Thursday, fans lock
// answers before kickoff and may revise until then, and the correspondent grades
// it from the stands afterwards. Mirrors call.service.ts on the backend.
//
// TWO FAN ROUTES, BOTH UNGATED (no @Roles) — GET current and POST entry. That is
// the whole surface: there is NO leaderboard, NO history, and NO answer
// distribution, so /arena/call is a much shorter page than /arena/oracle. The
// missing distribution is a decision, not an omission: five questions of LOCAL
// KNOWLEDGE are exactly what the pot is paying for, and a visible consensus is
// what would let a fan with none of it free-ride on the fans who have it. See
// the long note in call.service.ts.
//
// ----------------------------------------------------------------------------
// COMPLETE SUBMIT, AND NO PARTIAL SAVE ANYWHERE. POST /arena/call/entry takes
// ALL FIVE answers plus the tiebreaker or it 400s naming the slot. There is no
// draft endpoint, because call_entries.answers and tiebreaker_answer are both
// NOT NULL and 0 is a legal tiebreaker (so there is no sentinel for "not yet").
//
// The client therefore holds in-progress answers in React state and writes once.
// A fan who answers three questions and closes the app LOSES THEM. That is the
// backend's stated, accepted tradeoff — and it is why the answer sheet says so
// above the first question rather than burying it. Do not add a per-question
// "Saved ✓" here; the pick sheet's save-on-tap is the one pattern from that
// surface that must NOT be copied, because nothing has left the browser.
// ----------------------------------------------------------------------------
//
// `streaks` IS ALWAYS null, EXPLICITLY. Not absent, and not a shape to render:
// ArenaStreakService is built on ET calendar days and would hand a weekly game a
// 7-day gap every week — burning both freezes and resetting a streak the fan
// never broke. The Call has no streak in v1, so no chip is drawn for it anywhere,
// including the Arena hub's shared strip.
//
// WHICH CALL IS "CURRENT": the most recent non-draft Call with
// week_start <= this ET Monday — deliberately NOT `= thisWeek`. A Saturday
// game's card would otherwise vanish at midnight Sunday while it is still
// ungraded and still the thing the fan is waiting on. CONSEQUENCE FOR COPY: a
// fan opening the app on Monday may be looking at LAST week's locked card, so
// every surface must name the card's own week and must never say "this week"
// unconditionally. See callWeekLabel.
// ============================================================================

// The Call lifecycle. A fan never sees 'draft' (the read excludes it), and
// nothing currently WRITES 'locked' — no sweep exists for it. Openness is
// therefore read off `locked` (derived in SQL from locks_at <= now(), against
// the DATABASE clock) and NEVER off status === 'locked'.
export type CallStatus = 'draft' | 'published' | 'locked' | 'graded' | 'voided';

// One answer option. Keys are STABLE AND SEMANTIC ('home', 'more', 'b1') and are
// never derived from the labels, because an entry stores the KEY — a label edit
// must not orphan a locked answer.
export interface CallOption {
  key: string;
  label: string;
}

// One of the five slots. The prompt and the options are SERVER-RENDERED from a
// template; the composer only ever sent { templateId, params }. Two or three
// options depending on the template (the four *_bucket templates are three).
//
// THE TWO GRADED FIELDS ARE ABSENT, NOT NULL, UNTIL THE CARD IS GRADED. The read
// attaches them inside its `status === 'graded'` gate rather than inside
// fanQuestionView, which is left byte-identical because compose's preview shares
// it — so a correspondent proofreading the fan view cannot be handed the answer
// key. Optional here for exactly that reason: a component that wants them has to
// admit they might not be there.
export interface CallQuestion {
  id: string;
  index: number;
  templateId: string;
  prompt: string;
  options: CallOption[];
  resolution?: CallResolution;
  // The answer key. NULL on push and void by constraint
  // (call_questions_resolution_agreement_check) — there is no right answer to a
  // question the game or the coverage refused to settle.
  correctKey?: string | null;
}

// WHAT THE CORRESPONDENT DID WITH A QUESTION. Three distinct sentences, never
// collapsed to a boolean and never merged into one value:
//
//   'answered' — it was called, and correctKey holds the answer.
//   'push'     — the game landed exactly on the number. A fact about THE GAME.
//   'void'     — the correspondent couldn't see it. A fact about THE COVERAGE.
//
// 'pending' is the column's default and cannot arrive on a graded card; it stays
// in the union because the column can hold it, not because a screen renders it.
export type CallResolution = 'pending' | 'answered' | 'push' | 'void';

// The fan's own result on one question, as scored.
//
// A VOID SCORES AS A PUSH — this map has no 'void' member, and that is the
// backend's deliberate join: a question the correspondent couldn't see must not
// cost the fan a point, and the score only ever distinguishes right from
// not-right. So a row's MARK comes from here and its EXPLANATION comes from the
// question's `resolution`. "It landed exactly on the number" and "we couldn't
// see it" are different sentences behind the same mark, and the screen owes the
// fan the right one.
export type CallResult = 'correct' | 'push' | 'wrong';

// THE POT'S TERMS — the four fields the backend's `potView()` projects, and
// ALL that the staff reads carry. The schedule list, the compose preview and the
// publish response send exactly this and nothing more.
//
// NOTE WHAT IS NOT HERE: `points`, `projectedPoints`, `entrants`. They are added
// by GET /arena/call/current alone (CallPot, below) — the terms are what the
// house is offering, the counts are what a live card has taken, and only the fan
// read has both. A staff surface that wants a purse figure DERIVES it with
// callPurse().
//
// `snapshotted` is false before publish, where the numbers are the defaults the
// snapshot WILL take rather than the ones it took.
export interface CallPotTerms {
  snapshotted: boolean;
  // THE BASE, AND WHICH BASE DEPENDS ON WHO IS ASKING — read the comment on
  // CallPot below before using it. On a TERMS payload (a draft's preview, a
  // staff list) this is the FLOOR: where the pot starts, because those surfaces
  // have no field size to resolve against. On the fan read it is the base the
  // field has actually reached.
  basePoints: number;
  perEntrantPoints: number;
  // THE MOST THIS CARD'S BASE CAN GROW TO — the top of the ramp it froze at
  // publish. Sent as a number rather than derived here from the ladder shape:
  // the fan copy quotes it ("grows with the field up to 5,000"), and a figure
  // written into the client would be a lie the first time the house retunes,
  // exactly as the per-entrant rate would be. Equal to basePoints on a flat
  // card, so the sentence degrades correctly rather than needing a branch.
  baseCeilingPoints: number;
  // THE ADVERTISED SPLIT, AND THE CONFIGURED PERCENTAGES. Band 1 is everyone
  // tied at the top score, band 2 the next distinct score down, band 3 the one
  // after, and these total 100.
  //
  // THEY ARE NOT WHAT A SETTLED CARD PAID. The settlement renormalizes across
  // only the OCCUPIED bands, so a week with two distinct scores splits 62.5/37.5
  // off a snapshot that reads 50/30. These belong on the OPEN card, where they
  // are the promise being made; they are not rendered beside a settled one. See
  // CallSettlementBand.
  //
  // `minEntrants` IS THE FIELD SIZE THAT OPENS THE BAND (0 / 10 / 50 today): a
  // band pays nothing until that many cards are filed, and its percentage
  // renormalizes into the bands above it until then. So a five-entrant week is
  // NOT a small purse cut three ways — it is the WHOLE purse on the top score.
  //
  // THE POT CONCENTRATES, IT DOES NOT SHRINK, and no copy anywhere may imply
  // otherwise. A closed band is a band the card has not GROWN into yet, which is
  // why the fan sheet renders closed bands rather than hiding them: the promise
  // is that the card gets richer as the room fills, and a hidden band cannot
  // make it.
  bands: Array<{ band: number; pct: number; minEntrants: number }>;
}

// The weekly purse AS THE FAN READ SENDS IT — the terms plus the live counts.
// GET /arena/call/current is the ONLY endpoint that returns this shape; every
// other pot on this surface is CallPotTerms or a plain number.
// THE FAN READ'S POT. Everything in CallPotTerms plus the counts — and one
// field changes meaning here, which is the only reason this note exists:
//
//   `basePoints` ON THIS SHAPE IS RESOLVED AT THE CURRENT FIELD, not the floor.
//   It is the whole reason the sub-line adds up: basePoints + perEntrantPoints x
//   entrants === points, on every card, in every state. Under the old step
//   ladder it was the floor while `points` already resolved the rung, so a
//   600-entrant card printed a 3,700 purse above a line that summed to 1,700.
export interface CallPot extends CallPotTerms {
  entrants: number;
  // Which kind of card this pot is on. Sent so no client has to infer "is this
  // final?" from the status string.
  settled: boolean;
  // THE PURSE — basePoints + perEntrantPoints × entrants — present in every
  // state, and THE ONLY PURSE FIGURE THIS CLIENT RENDERS. The backend keeps it
  // apart from projectedPoints because the two answer different questions and
  // this one tracks the grader; on the fan read they are the same arithmetic.
  points: number;
  // WHAT THE BANDS ACTUALLY TOOK. Settled cards only. Equal to `points` on an
  // ordinary graded card, and 0 on the two cards this field exists for: a voided
  // one, and a DEGENERATE one where nobody scored above zero, where a purse that
  // was advertised all week pays out nothing at all.
  paidPoints?: number;
  // Live cards only — OMITTED once settled, because nothing is projected about a
  // card that has already paid. THIS CLIENT NEVER READS OR WRITES IT: it renders
  // `points` in both states, so there is one purse figure and no second one to
  // fall out of step with it.
  projectedPoints?: number;
}

// THE PURSE, DERIVED — base + perEntrant × entrants, for the staff surfaces
// whose pot is terms-only. This is the same arithmetic the backend does in
// CallGradingService.potFor and ships as `points` on the fan read and as `pot`
// on the grade sheet; the schedule list ships neither, so the desk works it out
// from the terms and the entry count sitting beside them.
//
// DERIVED, NOT PROMISED. On an unsnapshotted pot (`snapshotted: false`, i.e. a
// draft) the terms are today's house defaults, so this is what the card WOULD
// play for and not what anybody has been told — check the flag before presenting
// it as the latter. Once snapshotted it is exact.
export const callPurse = (pot: CallPotTerms, entrants: number) =>
  pot.basePoints + pot.perEntrantPoints * entrants;

// One band of the settled table: a distinct score, the fans tied at it, and what
// that band took.
//
// `pct` IS ON THE WIRE AND IS DELIBERATELY NOT RENDERED. It is the CONFIGURED
// percentage, not the renormalized one — printing it beside `points` would put
// percentages that don't sum to 100 next to points that do, and hand the fan an
// arithmetic check that comes out wrong. Points and members only.
export interface CallSettlementBand {
  band: number;
  // Correct answers, which IS the score — the grader stores score = correct.
  score: number;
  // How many fans tied at that score. They split `points` evenly between them.
  members: number;
  pct: number;
  points: number;
}

// The settled band table. Present on BOTH terminal states so a client switches
// on `voided` rather than on the absence of a key, and null while the card is
// live. A voided settlement carries no bands: nothing was scored.
//
// AN EMPTY `bands` ON A NON-VOID SETTLEMENT IS THE DEGENERATE CARD — the grader
// refuses to split the purse when the top score is 0, because paying it would
// hand the largest payout in the game to a room that demonstrated nothing. Two
// different cards reach it (every fan wrong, or every question pushed/voided),
// it is not an error and not a loading state, and the screen owes it a sentence.
export interface CallSettlement {
  voided: boolean;
  bands: CallSettlementBand[];
}

// The game the card is written on. A covered SharpFoxx broadcast, always —
// a feed game has no correspondent in the stands, and the backend refuses one.
export interface CallEventInfo {
  id: string;
  sport: string;
  status: string;
  venue: string | null;
  scheduledAt: string;
  startTimeTba?: boolean | null;   // a date with no start time (startLabel)
  // "Away at Home", already assembled, and ASSEMBLED FROM THE SCHOOL where the
  // teams have one -- so it reads "Albany State University at Georgia State
  // University" rather than repeating "Baseball" twice beside a card about one
  // baseball game. RESOLVER_TICKETS.md E8.
  matchup: string;
  // !! RAW teams.name, AND THE COMPOSE SCREEN MUST KEEP USING THESE. !!
  // CallComposeContext is built from this pair and interpolated into the
  // question text, which is PERSISTED as call_questions.prompt and graded
  // against later ("Who wins: Chicago Sky or Minnesota Lynx?"). Swapping the
  // school in there is not a render change, it is a write: every prompt already
  // stored carries the raw name, so one card would end up mixing the two.
  // Whether new prompts should read better is a product decision, filed rather
  // than taken.
  homeTeam: string | null;
  awayTeam: string | null;
  // The school behind each side, null for the pro rows. Present so a surface can
  // label independently of `matchup`; nothing needs it yet.
  homeInstitution: string | null;
  awayInstitution: string | null;
}

// CALLER OF THE WEEK — the title the tiebreaker decides, and the whole of what
// it decides. Closest guess to the actual takes it; the prize is a user_items
// badge, so it shows in the winner's inventory after this card is history.
//
// AN ARRAY BECAUSE A TIE AWARDS EVERYONE TIED, and nothing breaks that tie
// further — there is no submission-time fallback here and no "first correct"
// rule. Copy reads "Callers of the Week" whenever this is longer than one.
export interface CallCallerOfTheWeek {
  winners: Array<{
    userId: string;
    displayName: string;
    // The card's correct count, not a tiebreaker figure.
    score: number;
    // |guess − actual|. THE ONE PLACE A DISTANCE MAY BE RENDERED, and only
    // beside the fan's own card where it explains a title. It stays out of the
    // settlement block and off the band table — see breaksTies.
    distance: number;
  }>;
  youWon: boolean;
}

export interface CallCard {
  id: string;
  weekStart: string;
  status: CallStatus;
  tiebreakerPrompt: string | null;
  publishesAt: string | null;
  // Kickoff. Null only on a draft, which a fan never receives — the type stays
  // honest about it rather than being asserted away.
  locksAt: string | null;
  // DERIVED IN SQL against the database clock, not computed from locksAt here:
  // the fan's phone, the API container and the database must not be able to
  // disagree about whether the game has started.
  locked: boolean;
  // WHICH VOID THIS WAS — true only on a card the 24h sweep washed, false on
  // every other card including every live one. Read it through callVoidCopy()
  // rather than branching on it directly: it is one of THREE causes and it is
  // not the first one to test (see that helper for the order and why).
  //
  // SENT, NEVER DERIVED. `now > locksAt + 24h` is necessary for the sweep but
  // not sufficient — a staff void on day three satisfies it too — so a client
  // computing this itself would tell a fan the correspondent never filed on a
  // card a human deliberately pulled.
  autoVoided: boolean;
  createdAt: string;
  correspondent: { repId: string; displayName: string | null };
  event: CallEventInfo;
  questions: CallQuestion[];
  // Nullable in the payload. publish() refuses a card without one, so it is
  // unreachable on a published Call — the guard stays anyway.
  tiebreaker: {
    prompt: string;
    // What it actually was, released only on a graded card.
    actual: number | null;
    yourAnswer: number | null;
    // SENT AS AN EXPLICIT FALSE so a client cannot infer a role from the mere
    // presence of the block, AND THE COPY MUST RESPECT IT. Under distinct-score
    // bands the tiebreaker settles nothing about the money: everyone tied at a
    // score is in the same band and paid the same, and the order within a band
    // is submission time. So: no "closest wins", no "you were 3 off" beside the
    // pot, and the band table is never sorted by distance from the actual.
    //
    // STILL FALSE, AND ITS MEANING IS UNCHANGED BY callerOfTheWeek BELOW. The
    // title is recognition; this flag is about money. Do not read one off the
    // other in either direction.
    breaksTies: boolean;
    // CALLER OF THE WEEK — what the tiebreaker DOES decide, which is a name and
    // not a payout. Closest guess to `actual` takes it; it is a user_items badge,
    // so it also lands in the winner's inventory and outlives this card.
    //
    // PLURAL BY CONSTRUCTION. A tie on distance awards everyone tied — the array
    // is the authority on how many, the copy reads "Callers of the Week" the
    // moment there is more than one, and nothing here breaks that tie further.
    //
    // NULL IN FOUR STATES, all of them ordinary and none of them an error: the
    // card is still open (nothing has been graded to be closest to), the card was
    // voided (nothing was scored at all), nobody scored above zero (the same
    // degenerate card the purse pays nothing on — there is no room to honour),
    // and any card whose tiebreaker block itself is absent.
    callerOfTheWeek: CallCallerOfTheWeek | null;
  } | null;
  pot: CallPot;
}

// The caller's own card, FAN-SAFE COLUMNS ONLY — the shape POST /entry hands
// back, and the base of the settled one below. `editable` is the SERVER's read
// of whether the fan may still revise (it is `!locked`); read it rather than
// re-deriving it.
export interface CallEntryBase {
  id: string;
  // questionId -> optionKey. Every one of the five, always: a partial entry is
  // not a representable row.
  answers: Record<string, string>;
  tiebreakerAnswer: number;
  submittedAt: string;
  updatedAt: string;
  editable: boolean;
}

// WHAT HAPPENED TO THE CARD, and THE ONE FIELD THE UI SWITCHES ON — the Oracle's
// and the Trail's ladder verbatim, for their stated reason: a client must never
// be made to derive the state of a card from three nullable columns.
//
//   'void'    — the Call was washed. Nothing was scored; participation paid.
//   'pending' — entered, not yet graded (open, or past kickoff and waiting).
//   'graded'  — settled. Not 'win'/'loss': a five-question card has no single
//               binary outcome, and the per-question map is where the truth is.
export type CallOutcome = 'pending' | 'graded' | 'void';

// The caller's own card on the fan read, with the grading half attached.
//
// EVERY GRADED FIELD IS OPTIONAL BECAUSE IT IS ABSENT, NOT NULLED, on a live
// card — the backend omits the keys entirely rather than sending a shape. Switch
// on `outcome` and the optionality stops being a nuisance: it is the type system
// refusing to let a component read a score off an open card.
export interface CallEntry extends CallEntryBase {
  outcome: CallOutcome;
  // questionId -> correct | push | wrong. NULL on a voided card — the honest
  // record of "nothing was scored".
  results?: Record<string, CallResult> | null;
  correctCount?: number | null;
  // COUNTED SEPARATELY, NEVER FOLDED INTO wrongCount, AND IT INCLUDES THE VOIDS
  // — a void scores as a push, so this is "questions that couldn't cost you a
  // point" and there is no separate void counter to render. The distinction
  // between the two lives in the per-question copy, not in these numbers.
  pushCount?: number | null;
  wrongCount?: number | null;
  // Correct answers. This is what the bands are cut on.
  score?: number | null;
  // THE RECEIPT — one payment, folding participation, the per-correct, the
  // Whistle and any share of the pot, priced at GRADING TIME.
  //
  // IT IS NOT ITEMISED ON SCREEN AND MUST NOT BE. The reward values are
  // admin-tunable and can move between the grade and the fan opening the card,
  // so any breakdown this client computed from `payouts` would be arithmetic
  // about prices that no longer apply, presented beside a number that is real.
  // On a VOIDED card this is the participation the wash paid.
  pointsAwarded?: number | null;
  // SENT, NEVER DERIVED. The rule is wrong === 0 && correct >= 1, and both
  // halves are load-bearing: the obvious client-side `wrongCount === 0` would
  // award a Whistle to an all-push card, which has nothing right about it.
  whistle?: boolean;
  // DERIVED TRUTH ABOUT THE POT, NOT A RECEIPT — and THIS CLIENT RENDERS IT
  // NOWHERE. It is recomputed from the stored scores, while pointsAwarded is
  // payment history, and after a downward regrade they legitimately disagree
  // (the grader never claws back, so the fan keeps the difference). Putting both
  // on one screen invites a subtraction whose answer is "the house owes you",
  // which is false. pointsAwarded is the receipt; the band table explains the
  // pot.
  potPoints?: number;
  // Which band they landed in, or null: below the last paying band, or the
  // degenerate card where no band paid at all.
  band?: number | null;
}

// What each outcome pays, at the current admin-tuned reward values. Pre-computed
// for the same reason the Oracle pre-computes ride/fade: a fan should read the
// number that will land in their wallet, not a base value and a formula.
//
// goldenWhistle is paid on wrong === 0 AND correct >= 1 — a push must never cost
// the bonus, but a card where all five pushed has nothing right about it either.
export interface CallPayouts {
  perCorrect: number;
  goldenWhistle: number;
  participation: number;
}

// GET /arena/call/current. `call: null` is NOT an error — a week with nothing
// published still renders, same as the Oracle's null day and the Trail's null
// season.
//
// ----------------------------------------------------------------------------
// THE RESULTS BLOCK ARRIVES BEHIND ONE GATE — status === 'graded', computed once
// on the backend, with every graded field hanging off that single boolean. Three
// keys carry it: the per-question `resolution`/`correctKey`, the per-entry
// grading half on `myEntry`, and `settlement` here. On a live card all three are
// ABSENT rather than nulled.
//
// WHAT THIS CLIENT DOES WITH IT, decided once so no surface re-litigates it:
//
//   THE RECEIPT LEADS AND IT IS NOT ITEMISED. pointsAwarded is the big figure on
//   a graded card, with the correct count as the headline beneath it. The score
//   is countable off the answer key; the payment is not derivable anywhere, and
//   any breakdown computed here would price it off reward values that may have
//   moved since the grade.
//
//   THE PURSE AND THE RECEIPT ARE NEVER ADJACENT. The settlement renders BELOW
//   the answer key, five rows and a tiebreaker away from pointsAwarded, so the
//   two numbers can never invite a subtraction. That is structural, not a
//   wording rule — nothing prevents arithmetic like distance.
//
//   NO PERCENTAGES IN THE SETTLEMENT. See CallSettlementBand.
//
//   POTPOINTS IS NEVER RENDERED. See CallEntry.
//
//   A PUSH IS NEVER A LOSS AND NEVER A NEAR-MISS, and a void is never the fan's
//   fault. The mark comes from `results`, the sentence from `resolution`.
// ----------------------------------------------------------------------------
export interface CallCurrent {
  weekStart: string;
  call: CallCard | null;
  // The settled band table on both terminal states, null while the card is live.
  settlement: CallSettlement | null;
  myEntry: CallEntry | null;
  payouts: CallPayouts;
  // Always null — see the section header. Typed as the literal so a component
  // that tries to render a streak block here fails to compile.
  streaks: null;
  // The conflict-of-interest advisory. A correspondent covering THIS week's game
  // reads the card and grades it; they do not file one against it.
  entry: EntryAdvisory;
}

// POST /arena/call/entry body. ALL FIVE answers or a 400 naming the slot.
export interface CallEntryInput {
  answers: Record<string, string>;
  tiebreakerAnswer: number;
}

// POST /arena/call/entry response. `replaced` is false on the first card of the
// week and true when the fan changed their mind — the write is an upsert, so
// replacing is the normal path rather than a collision.
//
// `myEntry` HERE IS THE BASE SHAPE, NOT THE FAN-READ ONE: the write path returns
// entryView, which carries no `outcome` and no grading half — it cannot, because
// a submission only succeeds on an open card. The page folds it into `current`
// as outcome: 'pending', which is the only value it could have.
export interface CallEntryResult {
  callId: string;
  weekStart: string;
  replaced: boolean;
  locksAt: string;
  myEntry: CallEntryBase;
}

export const getCallCurrent = (token: string) =>
  authGet<CallCurrent>('/arena/call/current', token);

// 404 = no Call open. 409 = locked, or already graded/voided. 400 = a missing,
// unknown or illegal answer, NAMING THE QUESTION BY ITS SLOT. All surface as the
// shared "<status> <message>" Error; the sheet matches on the status prefix to
// decide whether to re-read (a 409 means the screen is stale) and on the slot to
// decide which question to mark. See callErrorSlot.
//
// A REJECTED SUBMISSION LEAVES THE PREVIOUS ENTRY EXACTLY AS IT WAS — the whole
// write is one transaction. A fan who tries to change their mind at kickoff
// keeps the card they had; they do not lose it for having been late.
export const submitCallEntry = (token: string, input: CallEntryInput) =>
  authPost<CallEntryResult>('/arena/call/entry', token, input);

// The tiebreaker's upper bound, mirroring submitEntrySchema. A fat-finger guard,
// not a DB CHECK — the column says only >= 0. Enforced client-side too so a typo
// is caught at the input rather than as a 400 after five taps of work.
export const CALL_TIEBREAKER_MAX = 100000;

// The number of slots, mirroring CALL_QUESTION_COUNT. Used only for copy ("all 5
// required") and the progress denominator — the QUESTIONS THEMSELVES always come
// from the payload, so a card that somehow carried four still renders four.
export const CALL_QUESTION_COUNT = 5;

// "Week of Jul 20" — a card naming its OWN week, which every Call surface must
// do, UNCONDITIONALLY. `current` returns the most recently PUBLISHED non-draft
// Call, which need not be the current week's in either direction: a fan opening
// the app on Monday may be looking at last week's locked card, and a card
// published ahead of its week is the current card before its week begins.
//
// (This used to say "week_start <= this Monday". That predicate is gone — it hid
// a live card whose week had not started and cost a day of entries. See the
// header on CallService.current in the API.)
//
// SIX SURFACES RENDER THIS AND FIVE OF THEM CANNOT BE WRONG, because they state
// a date and stop: the desk table, the compose and grade headers, the my-games
// receipt and the fan card's empty state. Only the fan card's kicker makes a
// RELATIVE claim on top of it, and that claim is callWeekRelation's job below.
//
// Local noon, same reason as everywhere else on the site: a bare YYYY-MM-DD
// through `new Date` is UTC midnight, which renders as the day before for every
// fan west of Greenwich.
export function callWeekLabel(weekStart: string): string {
  const t = callWeekNoon(weekStart);
  if (t === null) return weekStart;
  return `Week of ${new Date(t).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })}`;
}

// A week-start (an ET Monday, 'YYYY-MM-DD') as a local-NOON timestamp, or null
// if it does not parse. Noon rather than midnight for callWeekLabel's reason
// above, and it is what makes the day arithmetic in callWeekRelation safe: a DST
// boundary makes a "day" 23 or 25 hours long, so anchoring at noon leaves the
// difference an hour off a whole number of days and a round() lands it.
function callWeekNoon(weekStart: string): number | null {
  const [y, m, d] = weekStart.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 12).getTime();
}

// ============================================================================
// WHERE THE SHOWN CARD SITS RELATIVE TO THE FAN'S OWN WEEK.
//
// THE SUFFIX ON THE KICKER IS A CORRECTIVE, NOT A DATELINE. The dateline is
// callWeekLabel and it always renders. This answers a different question --
// "does this card need explaining?" -- and the answer is usually no.
//
// IT REPLACED `call.weekStart !== weekStart`, which asserted ONE relation for
// every relation that was not equality, and there are three. It was wrong in
// both directions:
//
//   AHEAD. A card for Monday 08-17's game is filed under week 08-17; on the
//   Sunday before, the fan's week is 08-10. The card is live, unlocked and the
//   thing they should be filling in -- and it read "last week's card".
//
//   OLDER THAN LAST WEEK. Measured on production: nothing published between
//   Jul 30 and Aug 14, so the week-07-27 card was the fan-facing card that whole
//   time, and from Aug 10 to Aug 14 it was TWO weeks old and still labelled
//   "last week's card". Four days, and it predates the ahead case entirely.
//
// FOUR RELATIONS, AND ONLY TWO OF THEM SAY ANYTHING:
//
//   'ahead'    -> NOTHING. A future card is the one state where the fan can act:
//                 it is open, it is enterable, and a "next week's card" tag reads
//                 as "not yet your turn" and talks them out of the exact thing
//                 the card exists for. The class the suffix renders into is
//                 `call-kicker__stale` and a card ahead of its week is the
//                 opposite of stale -- if a caption needs a second class to be
//                 said, it is a second concept, and this one is not needed at
//                 all. A past card needs explaining; a future card does not.
//   'current'  -> NOTHING. The normal case.
//   'last'     -> the specific, warm one. Correct in the overwhelmingly common
//                 case (a Monday or Tuesday fan looking at the card that just
//                 graded), and it is what stops them waiting on a result for
//                 tonight's game.
//   'earlier'  -> honest for the rest. It says the one thing that needs saying --
//                 this is not the current week -- without inventing a distance
//                 the kicker beside it already states exactly.
//
// NULL IS A FIFTH STATE AND IT IS NOT 'current'. An unparseable week means we do
// not KNOW the relation, which is a different fact from knowing it is this week,
// and collapsing the two would be the tolerant fallback that hides the defect.
// It renders nothing (a corrective nobody can justify should not be shown) --
// but callWeekLabel beside it prints the raw string, so a malformed week is
// visible on the card rather than smoothed over.
// ============================================================================
export type CallWeekRelation = 'ahead' | 'current' | 'last' | 'earlier';

export function callWeekRelation(
  cardWeek: string,
  currentWeek: string,
): CallWeekRelation | null {
  const card = callWeekNoon(cardWeek);
  const now = callWeekNoon(currentWeek);
  if (card === null || now === null) return null;
  const days = Math.round((now - card) / 86_400_000);
  if (days < 0) return 'ahead';
  if (days === 0) return 'current';
  return days === 7 ? 'last' : 'earlier';
}

// Which question a 400 was about, as a ZERO-BASED slot, or null if the message
// names no slot (an unknown-question error, or anything else).
//
// THE SERVER NAMES THE SLOT AND NOT THE UUID, on purpose — "Question 3" is what
// the fan is looking at. Both of its slot-bearing messages start the same way:
//   "Question 3 has no answer -- all 5 are required"
//   "Question 3: 'xyz' is not one of its answers (home, away)"
// so one match covers both. A long sheet with an error only at the bottom is an
// error nobody acts on, which is the whole reason this exists.
export function callErrorSlot(message: string): number | null {
  const hit = /\bQuestion (\d+)\b/.exec(message);
  if (!hit) return null;
  const n = Number(hit[1]);
  return Number.isFinite(n) && n >= 1 ? n - 1 : null;
}

// The card's state, collapsed ONCE so no component re-derives it from a status
// plus a nullable — the same refusal the Oracle and the Trail make with
// myPick.outcome.
//
// ORDERED BY WHICH READING STOPS BEING TRUE FIRST. Note what is NOT tested here:
// `status === 'locked'`. The sweep does write that status now — it is scheduled
// every ten minutes as of 2026-08-14, where this comment used to say "there is
// no sweep for it" — but the status still must not be the test, and the reason
// has only moved: a card is locked the instant kickoff passes, and the sweep is
// what NOTICES, up to ten minutes later. Trusting the status would leave a live
// submit button over a locked game for those ten minutes.
export type CallPhase = 'open' | 'locked' | 'graded' | 'voided';

export function callPhase(call: CallCard): CallPhase {
  if (call.status === 'voided') return 'voided';
  if (call.status === 'graded') return 'graded';
  return call.locked ? 'locked' : 'open';
}

// How long after kickoff an ungraded card is written off, mirroring
// CALL_VOID_AFTER_HOURS in sharp-foxx-api/src/modules/arena/call-grading.service.ts.
//
// MIRRORED, NOT DERIVED — the client cannot read the server's constant, so this
// is a copy and copies drift. It lives here as a name rather than as a bare 24
// in each sentence that quotes it, so the drift is one edit instead of a search.
// The authority is the backend; if the two ever disagree, the backend is right
// and this is stale.
export const CALL_VOID_AFTER_HOURS = 24;

// Hours left before an ungraded card is washed, or null when the card is not on
// that clock (no kickoff recorded). Negative means the sweep is overdue to take
// it -- which is a real state, not an impossible one: the sweep runs every ten
// minutes, so a card can sit a few minutes past its own deadline.
export function callHoursToVoid(locksAt: string | null): number | null {
  if (!locksAt) return null;
  const locked = new Date(locksAt).getTime();
  if (Number.isNaN(locked)) return null;
  return (locked + CALL_VOID_AFTER_HOURS * 3600_000 - Date.now()) / 3600_000;
}

// The same collapse for a STAFF list row, which is a different shape and carries
// one state the fan card cannot: a DRAFT.
//
// The fan read (`CallCard`) has a server-computed `locked` boolean; a list row
// has `status` + `locksAt` and nothing else, so the kickoff comparison happens
// here. It is the same rule callPhase applies — the clock decides, not the
// status — written once for the shape that has to do it itself.
export type CallStaffPhase = 'draft' | CallPhase;

export function callListPhase(item: {
  status: CallStatus;
  locksAt: string | null;
}): CallStaffPhase {
  if (item.status === 'draft') return 'draft';
  if (item.status === 'voided') return 'voided';
  if (item.status === 'graded') return 'graded';
  // 'published' or 'locked' — the clock decides, exactly as in callPhase. A null
  // locksAt cannot happen on a published card (publish sets it) but reads as
  // "not locked yet" rather than throwing.
  return item.locksAt !== null && new Date(item.locksAt) <= new Date()
    ? 'locked'
    : 'open';
}

// WHY THE WEEK WAS WASHED, in the fan's terms. The Oracle's oracleOutcomeCopy
// pattern: one helper owns the branching so no component re-derives a cause from
// two fields, and every branch is written next to the others where they can be
// read against each other.
//
// THREE CAUSES, AND ONLY ONE OF THEM IS ANYBODY'S FAULT. A fan told only that
// their answers stopped mattering assumes the product broke; people forgive a
// reason. The three:
//
//   CALLED OFF     — the game never happened. Nobody's fault, and the most
//                    common non-sweep void: the staff void button is literally
//                    labelled "The game didn't happen".
//   NEVER FILED    — the 24h sweep. The common one, and the only one where
//                    something went wrong on our side.
//   PULLED         — a human washed a card on a game that did happen. Rare, and
//                    the honest thing to say is that we don't say more.
//
// ---------------------------------------------------------------------------
// THE ORDER IS LOAD-BEARING, and it is not the order of the union.
//
// event.status is a POSITIVE-ONLY signal. Nothing forces anyone to PATCH a
// called-off game to 'postponed', so 'postponed'/'canceled' PROVES the game
// didn't happen while 'scheduled' proves nothing at all. So it is tested FIRST
// (when it speaks, it is right and it outranks how the void was written) and
// its absence falls through rather than concluding the game was played.
//
// autoVoided is tested SECOND: by then we know of no called-off game, so "the
// answers never came back" is the truthful reading of a sweep.
//
// The fallback is LAST and says the least, because it is the branch where we
// genuinely do not know why a human ended the week.
// ---------------------------------------------------------------------------
//
// NO BLAME AND NO CLOCK IN ANY BRANCH. The correspondent is not named — "the
// answers never came back from the stands" is the same fact without a byline on
// somebody the fan may know locally — and the 24-hour figure stays out, because
// it is the correspondent's deadline and it invites "so what happens at hour
// 23?" It is already in their own notification, where it belongs.
export function callVoidCopy(call: CallCard): string {
  const tail = 'There is a new game on Thursday.';
  if (call.event.status === 'postponed' || call.event.status === 'canceled') {
    return `The game was called off, so there was nothing to grade — nothing counted against you. ${tail}`;
  }
  if (call.autoVoided) {
    return `The answers never came back from the stands, so the week was voided — nothing counted against you. ${tail}`;
  }
  return `The card was pulled before it could be graded — nothing counted against you. ${tail}`;
}

// ============================================================================
// CORRESPONDENT'S CALL — THE STAFF SIDE. Compose, publish, grade, void.
//
// Mirrors call.controller.ts, call.service.ts and call-grading.service.ts. Three
// surfaces sit on it: the editorial desk (/arena/call/desk), the compose tool
// (/arena/call/compose/:callId) and the grade tool (/arena/call/grade/:callId).
//
// ----------------------------------------------------------------------------
// `:id` IS THE CALL ID, NOT THE EVENT ID — the single most expensive thing to
// get wrong on this surface. Every route below reads `events/:id`, and every
// handler behind it resolves `WHERE call_events.id = $1` (call.service.ts
// loadCall, call-grading.service.ts loadCall). The path segment is named for
// what a Call is ABOUT, not for what it is keyed by. An event id here is a 404.
//
// Which matters because the two ids are both UUIDs and both in scope on every
// screen that uses this: the workspace holds an eventId, the desk holds a
// callId, and nothing but the parameter name distinguishes them. Hence
// `callId` as the parameter name on every wrapper here, never `id`.
// ----------------------------------------------------------------------------
//
// THE ROLE SPLIT IS THREE-WAY, and only two thirds of it are expressible as a
// role:
//
//   CREATE  (POST events, GET events)     admin + regional_manager. Editorial
//                                         designates the week's game and names
//                                         the correspondent. A rep cannot.
//   COMPOSE (questions/preview/publish/   + field_rep. The COARSE gate only —
//            grade/void)                  assertCanCompose is the real rule.
//
// assertCanCompose (call.service.ts:1258) is a fact about two ROWS: is this rep
// the named correspondent, and are they still assigned to the game. A @Roles
// decorator can only see the token, so it cannot live in the guard — which means
// ANY field rep can reach a compose/grade route for someone ELSE's Call and take
// a 403 from the service. That is the house pattern (coarse gate + fine-grained
// ownership, same as /national-admin's assertMayAdminister), and the pages must
// render that 403 as a state rather than as an error box. See isCallForbidden.
// ============================================================================

// The twelve template ids, mirroring CallTemplateId in call-templates.ts and the
// template_id CHECK in drizzle/arena_call.sql. Stated here so a composed slot is
// type-checked; the PICKER's contents are NOT built from this list — they come
// from the server's `availableTemplates`, which is already filtered to the
// event's sport. See app/arena/call/templates.ts for the param shapes.
export type CallTemplateId =
  | 'who_wins'
  | 'margin_bucket'
  | 'combined_points'
  | 'first_to_n'
  | 'overtime'
  | 'team_points_bucket'
  | 'longest_play'
  | 'half_scoring'
  | 'turnovers_bucket'
  | 'halftime_lead'
  | 'first_scorer_jersey'
  | 'threes_bucket';

// One entry in the compose picker, as `templatesForSport` hands it over: already
// narrowed to THIS GAME'S SPORT by the server, which is the authority (a
// three-pointers question never reaches a football card). The client renders
// this list verbatim rather than filtering a local catalog, so a template
// retired on the backend disappears from the picker without a deploy here.
export interface CallTemplateChoice {
  id: CallTemplateId;
  // Staff-facing copy ("T3 - Combined points, more or fewer than N"). Fans never
  // see it — they see the rendered prompt.
  label: string;
  // Whether this template can land EXACTLY on its number. Three can, and this is
  // the flag the GRADE screen wants — but the grade sheet does not carry it (see
  // getCallGradeSheet), so the grade tool sources it from here via preview.
  pushPossible: boolean;
}

// The event as the staff reads see it: CallEventInfo plus `source`, echoed so an
// editor can see WHY a game was accepted. NULL is the covered-game marker, and
// a non-null source is exactly what create refuses.
export interface CallStaffEvent extends CallEventInfo {
  source: string | null;
}

// repView. The fan card's `correspondent` is the same row minus userId.
export interface CallCorrespondent {
  repId: string;
  userId: string;
  displayName: string | null;
}

// THE COMPOSER'S PROJECTION (questionView) — what a SAVE and a PUBLISH echo
// back, params included, so a correspondent can see their own parameters landed.
//
// `params` IS THE FIELD THAT DECIDES WHETHER A CARD IS EDITABLE. It arrives here
// and on publish, and NOWHERE ELSE: preview runs through fanQuestionView, which
// omits it. A compose session that did not itself write a slot therefore cannot
// re-send that slot's params — and because the questions PUT is a whole-card
// REPLACE, it cannot send the OTHER slots either without rewriting this one.
// That is why the compose tool tracks which slots it holds params for. See
// docs/call-staff-backend-spec.md P3.
export interface CallComposedQuestion {
  id: string;
  index: number;
  templateId: CallTemplateId;
  params: Record<string, unknown>;
  prompt: string;
  options: CallOption[];
  resolution: CallResolution;
  correctKey: string | null;
}

// THE PREVIEW'S PROJECTION — fanQuestionView PLUS `params`. The fan half is the
// whole point of the preview: a correspondent proofreading the card must not be
// shown something fans will not receive, and must not be handed the answer key
// on a graded one (no `resolution`, no `correctKey` — those are the composer's
// projection, CallComposedQuestion).
//
// `params` IS ON THE WIRE and this client does not read it yet. It is what the
// correspondent typed, sent so a whole-card re-save can round-trip the slots
// that were not edited — which is precisely the thing the compose tool's
// cold-start branch says it cannot do and renders read-only over. Typed here so
// the option is visible; changing that branch is a product decision, not a type
// fix.
export interface CallPreviewQuestion {
  id: string;
  index: number;
  templateId: CallTemplateId;
  prompt: string;
  options: CallOption[];
  params: Record<string, unknown>;
}

// The publish checklist. `problems` is already human-readable copy written by
// the backend ("Needs exactly 5 questions (currently 3)", "The game has already
// started") — RENDER IT VERBATIM. Rewriting it here would mean maintaining a
// second copy of a list whose whole job is to name whatever the server will
// refuse on, and the two would drift on the first new rule.
//
// `warnings` IS ADVICE AND MUST NEVER GATE THE BUTTON. Same verbatim-copy rule,
// opposite consequence: a problem is something publish will REFUSE on, a warning
// is something publish will happily accept and a correspondent may still want to
// reconsider — today, a tiebreaker that reads like a restatement of one of the
// five questions. `ready` does not account for it and neither does this client:
// a card with warnings and no problems publishes on the first tap.
//
// TYPED REQUIRED, AND READ DEFENSIVELY IN EXACTLY ONE PLACE for the length of
// the rollout only: the field shipped in its own push, so a client reaching an
// older pod mid-deploy gets a payload without it. See the guard in
// compose/[callId]/page.tsx — it carries the note saying to delete it, and this
// type is what it gets deleted back to.
export interface CallPublishable {
  ready: boolean;
  problems: string[];
  warnings: string[];
}

// callView — the fields every staff response spreads. Identical to the fan
// CallCard's own head, kept separate because the staff shapes carry different
// question projections and none of them carry `myEntry`.
export interface CallStaffCardBase {
  id: string;
  weekStart: string;
  status: CallStatus;
  tiebreakerPrompt: string | null;
  publishesAt: string | null;
  // Kickoff. Null on a draft — publish is what sets it.
  locksAt: string | null;
  // Derived in SQL against the DATABASE clock, never recomputed here.
  locked: boolean;
  createdAt: string;
}

// POST /arena/call/events body. BOTH IDS ARE REQUIRED, and correspondentRepId is
// a field_reps id (NOT a user id): editorial NAMES the correspondent rather than
// having it inferred from the caller, because the caller is an editor and the
// correspondent is whoever is going to be in that gym.
export interface CreateCallInput {
  eventId: string;
  correspondentRepId: string;
}

// POST /arena/call/events response. Carries `availableTemplates` so the compose
// tool opens with a full picker and NO second read — create hands over
// everything the first slot needs. `questions` is always empty here.
export interface CallCreated extends CallStaffCardBase {
  event: CallStaffEvent;
  correspondent: CallCorrespondent;
  questions: CallComposedQuestion[];
  availableTemplates: CallTemplateChoice[];
}

// One slot on the way out. templateId + params ONLY — the client never sends
// `prompt`, `options`, or an option key, because the server generates all three
// from the template and freezes them at insert. `index` is 0-based (0..4).
export interface CallQuestionInput {
  index: number;
  templateId: CallTemplateId;
  params: Record<string, unknown>;
}

// PUT /arena/call/events/:callId/questions body.
//
// REPLACE, NOT PATCH, AND THE MOST DANGEROUS SHAPE ON THIS SURFACE. The backend
// DELETEs every question on the Call and re-inserts exactly what this array
// holds. Sending one edited slot DELETES THE OTHER FOUR. Every caller must send
// the whole card it intends to exist.
//
// Fewer than five is legal while drafting (publish is where five is required),
// so a three-question array is a three-question card, not a partial update.
//
// tiebreakerPrompt: undefined leaves it alone, null clears it, a string sets it.
export interface SaveCallQuestionsInput {
  questions: CallQuestionInput[];
  tiebreakerPrompt?: string | null;
}

// PUT response. Note what it carries and what it does NOT: the rendered card
// (params included) and the publish checklist, but no `availableTemplates` and
// no pot — the compose tool keeps the templates it was handed at create/preview.
//
// THE SAVE RESPONSE *IS* THE PREVIEW, which is why the compose tool has no
// separate preview round trip: `questions` here holds the server-rendered
// prompts and generated options, and `publishable` holds everything still
// blocking Thursday. GET preview exists for a session that arrives cold.
export interface CallSaveResult extends CallStaffCardBase {
  event: CallStaffEvent;
  questions: CallComposedQuestion[];
  publishable: CallPublishable;
}

// GET /arena/call/events/:callId/preview — the Thursday-night proofread, and the
// cold-start read for both staff tools. Fan-exact questions (no params, no
// answer key), the pot the card will play for, and the publish checklist.
export interface CallPreview extends CallStaffCardBase {
  event: CallStaffEvent;
  // Null only if the correspondent's rep row vanished under the Call.
  correspondent: CallCorrespondent | null;
  questions: CallPreviewQuestion[];
  tiebreaker: { prompt: string } | null;
  // TERMS ONLY, and before publish they are the DEFAULTS the snapshot will take
  // (snapshotted: false) rather than numbers anyone has been promised yet.
  //
  // There is no entrant count anywhere on this read, so there is no purse to
  // derive either — which is right: preview's card is a draft, and a draft has
  // no entrants by construction. basePoints IS the whole figure until it
  // publishes.
  pot: CallPotTerms;
  availableTemplates: CallTemplateChoice[];
  publishable: CallPublishable;
}

// POST /arena/call/events/:callId/publish response. The card as published, with
// the pot as SNAPSHOTTED — from here on those numbers are what fans were
// promised, and no later edit to the code-side defaults may move them.
export interface CallPublished extends CallStaffCardBase {
  event: CallStaffEvent;
  questions: CallComposedQuestion[];
  // TERMS ONLY — the snapshot's numbers, not a purse. A card one millisecond old
  // has no entrants to count, so the backend sends no `points` here and this
  // client must not invent one.
  pot: CallPotTerms;
}

// One row of the editorial schedule (GET /arena/call/events).
export interface CallListItem {
  // THE CALL ID — what every compose/grade route wants. `event.id` is the other
  // one, and it is the workspace's key, not this surface's.
  id: string;
  weekStart: string;
  status: CallStatus;
  // "Away at Home", already assembled.
  matchup: string;
  correspondent: { repId: string; displayName: string | null };
  event: {
    id: string;
    sport: string;
    status: string;
    scheduledAt: string;
    startTimeTba?: boolean | null;   // a date with no start time (startLabel)
  };
  // 0..5 — the drafting progress bar, straight off a count.
  questionCount: number;
  entryCount: number;
  publishesAt: string | null;
  locksAt: string | null;
  // TERMS ONLY — no `points`, no `entrants`, no `projectedPoints`. The list is
  // a `potView()` projection and carries nothing the fan read adds; a purse
  // figure here is callPurse(pot, entryCount), and entryCount above is the
  // entrant count it wants.
  pot: CallPotTerms;
}

// GET /arena/call/events response. Split on the CURRENT ET WEEK, not on status:
// 'upcoming' is this week and later in whatever state, 'past' is everything
// before it. So a Saturday game graded on Sunday is still 'upcoming' until
// Monday, which is correct — it is still the live object.
export interface CallList {
  scope: 'upcoming' | 'past';
  // This ET Monday, as the backend computes it. The client does NOT re-derive
  // it: a browser in another timezone would disagree about which week it is.
  thisWeek: string;
  // True when the list was NARROWED TO THE CALLER'S OWN CARDS. Role-derived on
  // the backend, and sent so a list can title itself honestly without inferring
  // the narrowing from the `scope` it asked for (which is a when, not a whose).
  mine: boolean;
  items: CallListItem[];
}

// ----------------------------------------------------------------------------
// GRADING
// ----------------------------------------------------------------------------

// What a correspondent may record. 'pending' is the column's default and is not
// a thing anyone can SEND — the union excludes it so a screen cannot offer it.
export type CallGradeResolution = Exclude<CallResolution, 'pending'>;

// One question on the grade sheet. NOTE WHAT IS MISSING: `templateId`. The
// backend's gradeSheet projection is hand-written rather than questionView, so
// this client cannot tell from here whether a question CAN push — which is
// exactly the affordance the grade screen needs. It joins `preview` on question
// id to recover it, and degrades to offering Push everywhere if that read fails
// (the server accepts a push on any question; only the game decides whether it
// was one). See docs/call-staff-backend-spec.md.
export interface CallGradeSheetQuestion {
  id: string;
  index: number;
  prompt: string;
  // The FROZEN options — what fans actually answered, not a re-render. The
  // correct key must be one of these.
  options: CallOption[];
  // 'pending' on a first grade; the previous verdict on a regrade.
  resolution: CallResolution;
  correctKey: string | null;
}

// GET /arena/call/events/:callId/grade — everything the parking lot needs, in
// one read.
export interface CallGradeSheet {
  callId: string;
  weekStart: string;
  status: CallStatus;
  locksAt: string | null;
  // THE ONLY THING THAT DECIDES WHETHER GRADING IS OPEN, derived in SQL against
  // the database clock. A card cannot be graded before kickoff (409), and this
  // is the flag that says so — never a Date comparison here.
  locked: boolean;
  gradedAt: string | null;
  tiebreaker: {
    prompt: string | null;
    // Non-null on a regrade: what was recorded last time.
    actual: number | null;
  };
  questions: CallGradeSheetQuestion[];
  entries: number;
  // The purse as it will be computed: base + perEntrant x entries. A plain
  // number here, not the CallPot shape the fan surfaces render.
  pot: number;
}

// One graded slot. correctKey is required iff resolution is 'answered', and
// FORBIDDEN otherwise — a push or a void has no right answer by constraint
// (call_questions_resolution_agreement_check), and sending one is a 400 naming
// the slot rather than a 500 with a constraint string in it.
export interface CallGradeAnswer {
  questionId: string;
  resolution: CallGradeResolution;
  correctKey?: string | null;
}

// POST body. THE WHOLE CARD IN ONE REQUEST — all five answers plus the
// tiebreaker actual, or it 400s. That is a product requirement rather than an
// optimisation: a two-step flow gets abandoned in a parking lot, and an
// abandoned grade is a card that never settles and a pot that never pays.
export interface CallGradeInput {
  answers: CallGradeAnswer[];
  tiebreakerActual: number;
}

// One band of the settlement, as the GRADER reports it.
//
// `share` IS THIS SHAPE'S POINTS FIELD, and it is NOT the fan read's `points`
// (CallSettlementBand). Same table, two names, because they come from different
// services — do not spread one into the other.
export interface CallGradeBand {
  band: number;
  score: number;
  members: number;
  pct: number;
  share: number;
}

// POST response, and the receipt the grade screen renders.
export interface CallGradeResult {
  callId: string;
  // 'dry_run' when ?dryRun=true — the settlement computed, nothing written.
  status: 'graded' | 'regraded' | 'dry_run';
  entries: number;
  pot: number;
  potPaid: number;
  // Points fans are holding ABOVE what the corrected settlement says they are
  // owed, because a downward regrade LEAVES THEM THE OVERPAYMENT. The grader
  // never claws back. 0 on a first grade and on an identical re-POST.
  potOverpaid: number;
  pointsPaid: number;
  whistles: number;
  bands: CallGradeBand[];
  // Operational warnings (the >2000-entry single-transaction ceiling). Rendered,
  // not swallowed: it is the only place that ceiling becomes visible.
  warnings: string[];
}

// POST /arena/call/events/:callId/void response. 'already_terminal' is NOT an
// error — the card was already graded or already voided, and the backend refuses
// to fail a human's request over a state it is happy with.
export interface CallVoidResult {
  callId: string;
  status: 'voided' | 'already_terminal';
  entries: number;
  pointsPaid: number;
}

// ----------------------------------------------------------------------------
// The wrappers. Every one takes `callId` by name — see the section header.
// ----------------------------------------------------------------------------

// Designate the week's game and name its correspondent. Admin + RM.
//
// 409s worth surfacing verbatim, because each names a different fix: a feed
// game, a game that is not scheduled or has already started, a CORRESPONDENT WHO
// IS NOT ASSIGNED TO THE GAME (assign them first), a week that already has a
// live Call, or a game that already has one.
export const createCall = (token: string, input: CreateCallInput) =>
  authPost<CallCreated>('/arena/call/events', token, input);

// The editorial schedule. Admin sees every Call; a regional_manager sees only
// their own roster's, and an RM with no manager rep profile gets a 403.
//
// NO 'mine' SCOPE YET — a field_rep correspondent cannot list their own Calls
// (see docs/call-staff-backend-spec.md P1), which is why the desk's create flow
// hands over a compose link and why the workspace tile can only find PUBLISHED
// cards.
export const getCallEvents = (token: string, scope: 'upcoming' | 'past' = 'upcoming') =>
  authGet<CallList>(`/arena/call/events?scope=${scope}`, token);

// Write the card. WHOLE-CARD REPLACE — see SaveCallQuestionsInput. Draft-only:
// a published Call is a 409, because fans are answering those exact question ids.
export const saveCallQuestions = (
  token: string,
  callId: string,
  input: SaveCallQuestionsInput,
) => authPut<CallSaveResult>(`/arena/call/events/${callId}/questions`, token, input);

// The card as fans will see it, plus the publish checklist. Also the grade
// tool's source for `templateId` (and thus pushPossible), which its own sheet
// does not carry.
export const getCallPreview = (token: string, callId: string) =>
  authGet<CallPreview>(`/arena/call/events/${callId}/preview`, token);

// Take it live. Requires exactly five questions and a tiebreaker prompt,
// counted INSIDE the publishing transaction — so a stale `publishable.ready`
// cannot talk this into succeeding.
export const publishCall = (token: string, callId: string) =>
  authPost<CallPublished>(`/arena/call/events/${callId}/publish`, token, {});

// The grade sheet: five questions with their frozen options and any previous
// verdict, the tiebreaker, the entrant count, and the pot.
export const getCallGradeSheet = (token: string, callId: string) =>
  authGet<CallGradeSheet>(`/arena/call/events/${callId}/grade`, token);

// Grade — and REGRADE, which is the same route and the same button. An identical
// re-POST is free (every delta comes out 0) and a correction can only ever pay a
// fan more.
//
// dryRun computes the entire settlement and writes NOTHING. It is deliberately
// OFF the default path on the grade screen: it costs a round trip the 2-minute
// budget does not have, so it is a valve a correspondent can reach, never a step
// they must take.
//
// 409 before kickoff ("that game has not started yet"), 409 on a draft or a
// voided card, 400 naming the SLOT (1-based) on a bad or missing verdict.
export const gradeCall = (
  token: string,
  callId: string,
  input: CallGradeInput,
  dryRun = false,
) =>
  authPost<CallGradeResult>(
    `/arena/call/events/${callId}/grade${dryRun ? '?dryRun=true' : ''}`,
    token,
    input,
  );

// Wash the card: every entrant keeps their participation points and nothing is
// scored. NOT gated on the clock — games get called off in the morning — but it
// does require a PUBLISHED card (a draft 409s: there is nothing to wash) and it
// refuses a GRADED one, because undoing a settled card would need a clawback
// this game does not do. Regrade instead.
export const voidCall = (token: string, callId: string) =>
  authPost<CallVoidResult>(`/arena/call/events/${callId}/void`, token, {});

// ----------------------------------------------------------------------------
// Staff-side helpers
// ----------------------------------------------------------------------------

// WHETHER THE COMPOSE 400s COUNT SLOTS FROM ZERO. They do, today:
// saveQuestions interpolates the DTO's `index` (0..4) straight into its message,
// while the fan-entry and grading paths both interpolate `question_index + 1`.
// One flag rather than a fork, so when the backend evens this up (see
// docs/call-staff-backend-spec.md P2) this becomes `false` and the branch below
// disappears with it.
const COMPOSE_SLOTS_ARE_ZERO_BASED = true;

// Which slot a COMPOSE error was about, as a zero-based slot, or null.
//
// A SEPARATE FUNCTION FROM callErrorSlot ON PURPOSE, and not a parameter on it:
// the two paths genuinely disagree about what "Question 3" means, and a shared
// parser with a mode flag is exactly the kind of thing that gets called with the
// wrong mode. The messages this reads:
//   "Question 0: invalid params for template 'combined_points'"
//   "Question 2: template 'threes_bucket' does not apply to football"
//
// Both are near-unreachable from the compose tool — the picker is built from the
// server's own sport-filtered list, and params are validated client-side against
// the same bounds before the PUT — so this is a backstop that flags the slot
// rather than a routine path.
export function callComposeErrorSlot(message: string): number | null {
  const hit = /\bQuestion (\d+)\b/.exec(message);
  if (!hit) return null;
  const n = Number(hit[1]);
  if (!Number.isFinite(n)) return null;
  return COMPOSE_SLOTS_ARE_ZERO_BASED ? n : n - 1;
}

// A 403 from assertCanCompose — "this isn't your Call" — as distinct from every
// other failure. The compose and grade pages render it as a STATE (a rep opened
// a colleague's Call, or was unassigned from the game since it was created)
// rather than as a red error box, because it is not a fault and there is nothing
// to retry.
//
// Matches on the status prefix the shared client puts on every Error, the same
// way the answer sheet matches 409/404 to decide whether to re-read.
export function isCallForbidden(message: string): boolean {
  return message.startsWith('403');
}

// A Call's lifecycle as a staff-facing word. Deliberately NOT callPhase(): that
// one collapses status + locked into what a FAN's card is doing, and drops the
// distinction between a draft and a published card — which is the entire
// difference between the compose tool and the grade tool.
export function callStatusLabel(status: CallStatus): string {
  switch (status) {
    case 'draft':
      return 'Draft';
    case 'published':
      return 'Published';
    case 'locked':
      return 'Locked';
    case 'graded':
      return 'Graded';
    case 'voided':
      return 'Voided';
  }
}

// Which tool a Call belongs in. Drafts are written; everything else is graded
// (or read). Used by the desk to route a row, so the correspondent lands on the
// screen the card is actually waiting on.
export function callStaffRoute(call: { id: string; status: CallStatus }): string {
  return call.status === 'draft'
    ? `/arena/call/compose/${call.id}`
    : `/arena/call/grade/${call.id}`;
}

// ============================================================================
// SPORTS BINGO — the fourth built Arena game, under /arena/bingo.
//
// Mirrors sharp-foxx-api/src/modules/arena/bingo.service.ts. Read
// drizzle/arena_bingo.sql before changing anything in this section: the two
// rules below are written into that schema with the full argument, and they are
// the kind of thing that gets "improved" by accident.
//
// ----------------------------------------------------------------------------
// THE FIRST ARENA GAME WHOSE OUTCOME IS DRAWN RATHER THAN EARNED, and the whole
// shape of this section follows from that. There is no pick, so there is no
// streak (the migration declines arena_streaks participation outright and says
// why) — `BingoToday` therefore carries NO streak block, and a component that
// tries to render one will fail to compile rather than draw a zero.
//
// ----------------------------------------------------------------------------
// !!  THE TWO RULES. Both are enforced on the backend. THIS CLIENT MUST NOT
// !!  UNDERMINE THEM, and it does not rely on the backend to hold them either.
//
//   1. PAID CARDS CLOSE WHEN THE FIRST BALL IS CALLED. `claim.canPurchase` is
//      false for the entire time any ball is in the air. There is nothing to
//      sell after 19:00 and no route here that tries.
//
//   2. THE NEAR-MISS IS NEVER PLACED BESIDE A PURCHASE CONTROL. `patterns[].
//      needed` — "one from the blackout" — is honest information about a card
//      the fan already holds, and it is the tension the game is made of. Beside
//      a way to spend it becomes a near-win illusion driving a purchase, which
//      is the mechanic gambling regulators name.
//
//      RULE 1 IS MOST OF THE ENFORCEMENT: today() derives both halves from one
//      clock read, so the payload cannot carry a true `canPurchase` and an
//      interesting `needed` at the same time. THE UI DOES NOT LEAN ON THAT.
//      /arena/bingo gates the whole near-miss rail on `night.called > 0` — a
//      different field, a stricter condition — so rule 2 holds in the layout
//      even if somebody later relaxes rule 1. See the page.
// ----------------------------------------------------------------------------

// The night's lifecycle. 'voided' means the night could not be run AT ALL (zero
// balls called): cards washed, purchases refunded. A night that ran SHORT is not
// this — it settles with fewer balls and pays normally.
export type BingoNightStatus = 'open' | 'drawing' | 'settled' | 'voided';

// The pattern set is CODE-DEFINED on the backend (every pattern is read by a
// specific line of game logic, so a pattern an admin invented would be one
// nothing can pay). Adding one here without adding it there pays nobody.
export type BingoPattern = 'line' | 'four_corners' | 'blackout';

// Which rung of the flavour ladder produced a ball's sentence. Stored so the
// degradation is VISIBLE — expect 'matchup' to dominate at launch, because stat
// lines are filed after a game ends while the draw runs DURING the slate.
export type BingoFlavourSource = 'stat_line' | 'matchup' | 'none';

// Free is index 0 and index 0 is free, both directions, enforced by a CHECK.
export type BingoCardSource = 'free' | 'purchased';

export interface BingoNight {
  // The ET calendar day. UNIQUE (date) IS the game: every fan in the country is
  // watching the same 56 balls.
  date: string;
  status: BingoNightStatus;
  firstDrawAt: string;
  drawCount: number;
  drawsPerTick: number;
  tickIntervalMinutes: number;
  // How many balls have been called. THE GATE FOR THE NEAR-MISS RAIL — see the
  // section header.
  called: number;
  // When the next unfilled slot is DUE. Null once every slot is filled, which is
  // also what stops the poll. This is the only field on the platform that tells
  // a client when its own data will next move; the page schedules against it
  // rather than against a fixed interval.
  nextCallAt: string | null;
  payouts: Record<BingoPattern, number>;
}

// One called ball. `label` is server-rendered ("B-10") off the column ranges —
// the letter is derived from the number and never stored, so this client renders
// what it is given rather than re-deriving a second opinion.
export interface BingoBall {
  slotIndex: number;
  number: number;
  label: string;
  drawnAt: string;
  // Decoration, and it can be null: "the number is the fact; the sentence is
  // decoration. A null flavour still commits the ball."
  flavourText: string | null;
  flavourSource: BingoFlavourSource | null;
}

export interface BingoCardPattern {
  pattern: BingoPattern;
  complete: boolean;
  // Squares short on the BEST candidate line, not the first. 0 means complete.
  // RULE 2's payload — see the section header for where it may be rendered.
  needed: number;
  // What this pattern pays TONIGHT, snapshotted onto the night at open so an
  // admin edit at 21:00 cannot reprice a night in flight.
  points: number;
  awardedAt: string | null;
  pointsAwarded: number | null;
}

export interface BingoCard {
  id: string;
  cardIndex: number;
  source: BingoCardSource;
  costPoints: number;
  // 25, row-major. Index 12 is the free centre and holds 0.
  numbers: number[];
  // The 25-bit mask. Carried because the backend ships it; the UI reads `daubed`
  // instead, which is the same fact already unpacked.
  marks: number;
  // 25 booleans, row-major. DERIVED, NEVER CLAIMED — this is exactly (this
  // card's numbers) INTERSECT (tonight's called balls). The fan never writes it,
  // and there is deliberately no tap-to-daub route: the tap would be theatre and
  // the mark is arithmetic.
  daubed: boolean[];
  // Marked squares NOT counting the free centre. 0..24.
  called: number;
  // How many balls had already been called when this card was issued. The free
  // card stays claimable all night, so this is the column that answers "why did
  // my card only fill six squares". Always 0 on a purchased card, by rule 1.
  issuedAtSlot: number;
  patterns: BingoCardPattern[];
}

export interface BingoClaim {
  freeCardHeld: boolean;
  cardsHeld: number;
  maxCards: number;
  // TRUE ALL NIGHT, by design: "there is no reason to punish a fan who arrives
  // at 21:00, and the free arm should have the widest door in the building."
  canClaimFree: boolean;
  // RULE 1. False for the entire time any ball has been called.
  canPurchase: boolean;
  purchaseClosesAt: string;
  extraCardCost: number;
}

export interface BingoToday {
  night: BingoNight;
  // NEWEST FIRST (the backend orders by slot_index DESC) — the screen leads with
  // what just happened.
  balls: BingoBall[];
  cards: BingoCard[];
  claim: BingoClaim;
}

// POST /arena/bingo/cards returns the issued card and NOT a pattern block —
// which is right, and worth typing rather than papering over: a card issued
// before the first ball has nothing to need, and one issued mid-night gets its
// patterns from the re-read that follows. Typed as an omission of the full card
// so the two shapes can never drift apart.
export type BingoIssuedCard = Omit<BingoCard, 'patterns'>;

// NO BALANCE ON THE WIRE, deliberately, and this client does not invent one. A
// purchase debits inside the claim transaction and the ⚡ chip repairs on the
// next wallet read — the same honest shape the Oracle takes when it refuses to
// toast a pick whose points are decided later. Nothing here calls applyBalance.
export const getBingoToday = (token: string) =>
  authGet<BingoToday>('/arena/bingo/today', token);

// `purchase` absent/false = the free card (index 0). True = an extra, for
// points.
//
// 409 on: already holding the free card, three cards held, or — for a purchase —
// the first ball already called. That last one is RULE 1, and the backend's
// message says WHY rather than just refusing ("every card tonight faces the same
// 56 numbers"), so the page renders the server's sentence rather than its own.
//
// 18+ GATE lives on this route and not on the read, same placement as the
// Oracle's pick — so an un-attested fan sees the whole night and is stopped only
// when they play. It matters more here than anywhere else on the platform: this
// is the first pure chance game and the paid card is the clearest consideration.
export const claimBingoCard = (token: string, purchase = false) =>
  authPost<BingoIssuedCard>('/arena/bingo/cards', token, { purchase });

// ---- Rendering helpers -----------------------------------------------------

// The five column ranges: B 1-15, I 16-30, N 31-45, G 46-60, O 61-75. NOT
// decoration and NOT optional — they are what a person who has played in a hall
// recognises on sight, and what lets a ball be called as "B-7" rather than "7".
export const BINGO_COLUMNS = ['B', 'I', 'N', 'G', 'O'] as const;

// Row-major index of the free centre. Column N holds four numbers, not five.
export const BINGO_FREE_INDEX = 12;

// Which column a number sits in. Used for the call board, which lays the whole
// 1-75 pool out by column; a called ball's own label comes from the server.
export function bingoColumnOf(n: number): number {
  return Math.floor((n - 1) / 15);
}

// "B-7" for a number that has NOT been called. The only place this client
// composes a call label itself — a called ball arrives with `label` already
// rendered by the server, and that one is always preferred. This exists for the
// one square the blackout ring points at, which by definition has no ball yet.
// Same derivation as the backend's callLabel, off the same column ranges.
export function bingoNumberLabel(n: number): string {
  return `${BINGO_COLUMNS[bingoColumnOf(n)]}-${n}`;
}

// "Line" / "Four corners" / "Blackout". A switch and not a title-case transform,
// because 'four_corners' is a wire key rather than a phrase.
export function bingoPatternLabel(pattern: BingoPattern): string {
  switch (pattern) {
    case 'line':
      return 'Line';
    case 'four_corners':
      return 'Four corners';
    default:
      return 'Blackout';
  }
}

// Which tick a slot landed in. Four slots share one draws_at — the tick is the
// reveal moment, the slot is the ball — so this is what groups the balls the fan
// saw arrive together.
export function bingoTickOf(slotIndex: number, drawsPerTick: number): number {
  return drawsPerTick > 0 ? Math.floor(slotIndex / drawsPerTick) : slotIndex;
}

// "in 6m" / "in 45s" / "any moment now" — an ARRIVAL, not a deadline, and the
// copy has to say so. Every other countdown in the Arena is a lock the fan must
// beat, so they all read "Locks in 6m" and go urgent at the end. Nothing here is
// expiring: the balls come whether or not the fan is watching, and dressing an
// arrival as a deadline would manufacture a reason to sit on the page. The
// 20-minute cadence exists precisely so this is a check-back game rather than a
// dwell one that competes with the sport the platform points at.
export function bingoCallCountdown(
  nextCallAt: string,
  now: number = Date.now(),
): string {
  const ms = new Date(nextCallAt).getTime() - now;
  if (Number.isNaN(ms)) return '';
  // Past due. The cron may run a beat late — draws_at (intended) and drawn_at
  // (actual) are separate columns on purpose — so this is a normal reading and
  // not an error one.
  if (ms <= 0) return 'any moment now';
  const secs = Math.floor(ms / 1000);
  if (secs < 60) return `in ${secs}s`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `in ${mins}m`;
  const hrs = Math.floor(mins / 60);
  return `in ${hrs}h ${mins % 60}m`;
}

// ============================================================================
// SQUARE BINGO — a DIFFERENT GAME from Sports Bingo above, under
// /arena/square-bingo/[eventId]. One card per fan per game: 24 squares that are
// sentences about the game ("Both teams score 65") and a free centre, settled
// from the game's own box score. Nothing here is a number from 1 to 75.
//
// Mirrors sharp-foxx-api/src/modules/arena/square-bingo.service.ts (CardView)
// and bingo/resolve-card.ts (Resolution). Read drizzle/square_bingo_cards.sql and
// docs/square-bingo/FINDINGS.md before changing anything in this section.
//
// ----------------------------------------------------------------------------
// !!  THE CLIENT COMPUTES NOTHING. Every hit, miss, push, void, line and pattern
// !!  comes from GET .../resolution, which the server derives and never stores.
//
//   * The ONLY write is issuing a card (POST events/:eventId/card). No daub, no
//     claim, no prize: there is no route here that could make one.
//   * patternMasks arrive WITH THE CARD, from the card's own patterns_version,
//     because two fans at one game can hold different pattern sets and a copy of
//     the masks in this file would be a second source of truth that drifts. The
//     masks are used to DRAW outlines only — whether a pattern is won is
//     resolution.patterns, never a mask test here.
//   * The client still has to KNOW a set to label it. A card whose
//     patternsVersion is not in SQUARE_BINGO_PATTERN_VERSIONS, or whose masks
//     name a key with no label, is shown with its squares and a sentence saying
//     its patterns are unknown to this app — NEVER drawn with the newest set's
//     names (FINDINGS §9). squareBingoPatternsKnown() is that test.
//   * The cell label (`short`) is the server's, derived from the square's own
//     rule and the cell's stored threshold. The cell's `text` is the square's
//     words and is shown verbatim; nothing here abbreviates or truncates a
//     square, because a clipped "Fewer than 130" reads as its opposite.
//   * pushesFill is READ OFF THE CARD, never assumed: it was fixed at issue.
// ----------------------------------------------------------------------------

export type SquareBingoLeague = 'cbb' | 'nba' | 'nfl' | 'nhl' | 'cwbb';   // nfl: API 2026-12-31, nhl and cwbb: 2027-01-01, each off until its switch is on
export type SquareBingoBand = 'high' | 'mid' | 'low';

export interface SquareBingoSquareCell {
  index: number; // 0-24, row-major; 12 is the free centre
  free: false;
  squareId: string; // a FROZEN id: its rule never changes once a card holds it
  threshold: number | [number, number] | null; // the card's own, stored at issue
  text: string; // the square in words, threshold substituted. THE authority.
  short: string; // the cell label, at most 30 characters (server-derived)
  // How this square is met EXACTLY, for plain words only (never grading): 'number' = it
  // landed exactly on its number (7 turnovers on "7 or fewer"); 'tie' = the teams or
  // halves were level, on a square reading "(a tie counts)"; null = it cannot be.
  exactFill: 'number' | 'tie' | null;
  band: SquareBingoBand;
  cardClass?: string; // Guide cards only: Easy / Moderate / Difficult
  corner?: 'corner' | 'stand-in'; // Guide cards only
}
export interface SquareBingoFreeCell {
  index: number;
  free: true;
}
export type SquareBingoCell = SquareBingoSquareCell | SquareBingoFreeCell;

export interface SquareBingoCard {
  id: string;
  eventId: string;
  league: SquareBingoLeague;
  libraryVersion: string;
  recipe: string;
  seed: string;
  playerSquares: boolean;
  pushesFill: boolean;
  patternsVersion: string;
  issuedAt: string;
  cells: SquareBingoCell[];
  // Pattern key -> every instance mask (bit i = cell i). A pattern is complete when
  // ANY instance is. Keyed by string, not by the four keys this app knows, because
  // a newer set may name one it does not — see squareBingoPatternsKnown.
  patternMasks: Record<string, number[]>;
  // How this card's deal departed from its recipe's designed mix; [] = dealt exactly.
  // Fixed at issue and stored (deal_relaxations). Today's engine cards are always [].
  // The screen does not render it: it is a measurement fact (Drew counts and excludes
  // relaxed cards), not something a fan acts on.
  dealRelaxations: SquareBingoDealRelaxation[];
  // The card's points (API square-bingo-points.service.ts CardPoints). OPTIONAL: an API
  // build from before points (2026-12-28) does not send it. Read it through
  // squareBingoPoints(), never directly, so a missing or malformed block is just null.
  points?: unknown;
  // FOUR CORNERS AT HALFTIME (API square-bingo-four-corners.service.ts, 2026-12-29). When
  // this card's Four Corners is decided: 'final' (an end-of-game pattern, every older card),
  // 'halftime' (decided at the break, its own points) or 'none' (dealt after tip-off: it
  // cannot win Four Corners). OPTIONAL: older API builds send neither. Read fourCorners
  // through squareBingoFourCorners(), never directly.
  fourCornersRule?: SquareBingoFourCornersRule;
  fourCorners?: unknown;
  gameLabel?: GameLabel;
}

// ---- Four Corners at halftime (API 2026-12-29) --------------------------------------
// All four corners by halftime wins the server's winPoints (50), separate from a full-game
// bingo. One corner the server could not check counts for the fan, and the card says so;
// two or more, or any miss, and it does not win. Decided once, never taken back.
export type SquareBingoFourCornersRule = 'final' | 'halftime' | 'none';
export type SquareBingoFourCornersStatus = 'cannot-win' | 'waiting' | 'won' | 'not-won';
export interface SquareBingoFourCornersCorner {
  index: number;
  squareId: string;
  threshold: number;
  result: 'hit' | 'miss' | 'unchecked' | null; // null = not decided yet
  counted: boolean; // the one unchecked corner counted for the fan
  whyNotChecked: string | null; // the server's sentence, shown as written
}
export interface SquareBingoFourCorners {
  rule: 'halftime' | 'none';
  // 'naia': Drew's score-only corners on a Sidearm game (API 2026-12-28, step 2).
  kind: 'drawn' | 'naia';
  // How the halftime result was fixed; null until settled.
  settledBy: 'live' | 'confirmed' | 'posted' | null;
  halfScore: { home: number; away: number } | null;
  status: SquareBingoFourCornersStatus;
  winPoints: number;
  corners: SquareBingoFourCornersCorner[];
  unchecked: number;
  points: { state: 'paid' | 'over_limit' | 'off' | 'none'; amount: number | null } | null;
  decidedAt: string | null;
}
const FC_STATUSES: readonly string[] = ['cannot-win', 'waiting', 'won', 'not-won'];
const FC_RESULTS: readonly unknown[] = ['hit', 'miss', 'unchecked', null];
const FC_POINTS: readonly string[] = ['paid', 'over_limit', 'off', 'none'];
export function squareBingoFourCorners(raw: unknown): SquareBingoFourCorners | null {
  if (!raw || typeof raw !== 'object') return null;
  const f = raw as Record<string, unknown>;
  const whole = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0;
  if (f.rule !== 'halftime' && f.rule !== 'none') return null;
  if (typeof f.status !== 'string' || !FC_STATUSES.includes(f.status) || !whole(f.winPoints) || !whole(f.unchecked)) return null;
  if (!Array.isArray(f.corners)) return null;
  const corners: SquareBingoFourCornersCorner[] = [];
  for (const c of f.corners as Record<string, unknown>[]) {
    if (!c || !whole(c.index) || typeof c.squareId !== 'string' || !whole(c.threshold) || !FC_RESULTS.includes(c.result)) return null;
    corners.push({
      index: c.index as number, squareId: c.squareId, threshold: c.threshold as number,
      result: c.result as SquareBingoFourCornersCorner['result'], counted: c.counted === true,
      whyNotChecked: typeof c.whyNotChecked === 'string' ? c.whyNotChecked : null,
    });
  }
  let points: SquareBingoFourCorners['points'] = null;
  if (f.points && typeof f.points === 'object') {
    const p = f.points as Record<string, unknown>;
    if (typeof p.state !== 'string' || !FC_POINTS.includes(p.state)) return null;
    points = { state: p.state as 'paid', amount: whole(p.amount) ? (p.amount as number) : null };
  }
  const hs = f.halfScore as Record<string, unknown> | null | undefined;
  return {
    rule: f.rule, status: f.status as SquareBingoFourCornersStatus, winPoints: f.winPoints as number, corners,
    kind: f.kind === 'naia' ? 'naia' : 'drawn',
    settledBy: f.settledBy === 'live' || f.settledBy === 'confirmed' || f.settledBy === 'posted' ? f.settledBy : null,
    halfScore: hs && whole(hs.home) && whole(hs.away) ? { home: hs.home as number, away: hs.away as number } : null,
    unchecked: f.unchecked as number, points, decidedAt: typeof f.decidedAt === 'string' ? f.decidedAt : null,
  };
}

// ---- The gym confirmer (API 2026-12-28, step 2) ----------------------------------
// The halftime score of a Sidearm (NAIA) game, for its Four Corners. Admin or the field rep
// assigned to the game (403 otherwise); 422 for a game that settles from the live feed.
// Mirrors sharp-foxx-api square-bingo-halftime-confirm.service.ts HalftimeConfirmView.
export interface HalftimeScore { home: number; away: number }
export type HalftimeConfirmState = 'enter' | 'fixable' | 'paying' | 'waiting' | 'final';
export type HalftimeConfirmOutcome = 'accepted' | 'fixed' | 'unchanged' | 'feed_mismatch' | 'closed';
export interface HalftimeConfirmView {
  eventId: string;
  home: string;
  away: string;
  status: string;
  state: HalftimeConfirmState;
  current: (HalftimeScore & { by: string; at: string }) | null;
  fixUntil: string | null;
  feed: (HalftimeScore & { source: 'live-feed' | 'courtside' }) | null;
  settled: { home: number | null; away: number | null; by: 'confirmed' | 'posted' | 'live'; at: string } | null;
  cards: number;            // Four Corners cards on this game
  settledCards: number;     // of those, how many are decided
  // Entries refused because a live score disagreed: saved and shown, never paid from.
  refused: { home: number; away: number; feed: HalftimeScore | null; byName: string; at: string }[];
  // A game that says "Women's" or "Men's": the form names it, and the person confirms which it is.
  scheduledAt?: string;
  gameLabel?: GameLabel;
}
export const getSquareBingoHalftime = (token: string, eventId: string) =>
  authGet<HalftimeConfirmView>(`/arena/square-bingo/events/${encodeURIComponent(eventId)}/halftime`, token);
export const confirmSquareBingoHalftime = (token: string, eventId: string, score: HalftimeScore & { game?: 'womens' | 'mens' }) =>
  authPost<{ outcome: HalftimeConfirmOutcome; view: HalftimeConfirmView }>(`/arena/square-bingo/events/${encodeURIComponent(eventId)}/halftime`, token, score);

// ---- Square Bingo points (API 2026-12-28) ------------------------------------------
// 100 points per winning card (the amount is the server's), at most dailyLimit paid
// cards per fan per ET game date, never taken back. Each card is decided once, at its
// first win: 'paid' or 'over_limit'. 'not_eligible' never pays (the card predates
// points, or points were off when it won); 'unpaid' is not decided yet.
export type SquareBingoPointsState = 'not_eligible' | 'unpaid' | 'paid' | 'over_limit';
export interface SquareBingoPoints {
  state: SquareBingoPointsState;
  amount: number;          // paid: what it paid; unpaid: what a win would pay now (0 = points off); else 0
  gameDate: string;        // YYYY-MM-DD, the ET date the daily limit counts on
  paidOnDate: number;      // this fan's paid cards on gameDate
  dailyLimit: number;
  resultChanged: boolean;  // paid, then a correction took the bingo away: the fan keeps the points
}
const POINTS_STATES: readonly string[] = ['not_eligible', 'unpaid', 'paid', 'over_limit'];
// The points block, or null when it is absent (an older API) or not the expected shape.
// A page that gets null shows exactly what it showed before points existed.
export function squareBingoPoints(raw: unknown): SquareBingoPoints | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const whole = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0;
  if (typeof p.state !== 'string' || !POINTS_STATES.includes(p.state)) return null;
  if (!whole(p.amount) || !whole(p.paidOnDate) || !whole(p.dailyLimit) || (p.dailyLimit as number) < 1) return null;
  if (typeof p.gameDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(p.gameDate)) return null;
  return {
    state: p.state as SquareBingoPointsState, amount: p.amount as number, gameDate: p.gameDate,
    paidOnDate: p.paidOnDate as number, dailyLimit: p.dailyLimit as number, resultChanged: p.resultChanged === true,
  };
}

// Mirrors generate-card.ts DealRelaxation.
export interface SquareBingoDealRelaxation {
  rule: 'class-mix';
  from: string;
  to: string;
  swaps: number;
  wanted: Record<string, number>;
  dealt: Record<string, number>;
}

// POST answers 201 either way; `issued` false means the card was already held.
export interface SquareBingoIssue {
  card: SquareBingoCard;
  issued: boolean;
}

export type SquareBingoVoidReason =
  | 'players-unpublished'
  | 'score-only-team-row'
  | 'periods-incomplete'
  | 'minutes-unreconciled'
  | 'halftime-only'
  | 'not-checked'
  | 'stat-missing'
  | 'quarters-missing'
  | 'periods-missing'
  | 'not-in-box-score';

export type SquareBingoUnresolvable =
  | 'not-final'
  | 'no-box-score'
  | 'league-not-supported'
  | 'team-row-missing'
  | 'final-score-missing'
  | 'team-row-disagrees-with-final';

export type SquareBingoCellResult =
  | { index: number; free: true }
  | { index: number; free: false; squareId: string; result: 'hit' | 'miss' | 'push' }
  | { index: number; free: false; squareId: string; result: 'void'; voidReason: SquareBingoVoidReason };

export interface SquareBingoResolution {
  eventId: string;
  status: 'resolved' | 'partial' | 'unresolvable'; // partial = at least one void
  unresolvable?: SquareBingoUnresolvable;
  cardLibraryVersion: string;
  resolverLibraryVersion: string;
  cells: SquareBingoCellResult[]; // 25 when evaluated; EMPTY when unresolvable
  pushesFill: boolean;
  patternsVersion: string; // the set that judged it — the card's own
  marks: number;
  filled: number; // what lines and patterns were judged on
  lines: number[]; // indexes into card.patternMasks.straight_line
  bingo: boolean;
  patterns: Record<string, boolean>;
  hits: number;
  misses: number;
  pushes: number;
  voids: number;
  linesBlockedByVoid: number;
  linesBlockedByPush: number;
}

export interface SquareBingoResolved {
  card: SquareBingoCard;
  resolution: SquareBingoResolution;
}

const squareBingoEventPath = (eventId: string) =>
  `/arena/square-bingo/events/${encodeURIComponent(eventId)}/card`;
const squareBingoCardPath = (id: string) =>
  `/arena/square-bingo/cards/${encodeURIComponent(id)}`;

// Deal the caller's card for a game, or return the one already held. 409 once the
// game has tipped (or its start is TBA) and no card is held; 422 when the game is
// not a cbb/nba game or no card can be dealt. Both messages are the SERVER'S
// sentence and the page renders them as written. AGE-GATED (403
// AGE_ATTESTATION_REQUIRED): wrap it in useAgeGate().runGated() at the call site.
export const issueSquareBingoCard = (token: string, eventId: string) =>
  authPost<SquareBingoIssue>(squareBingoEventPath(eventId), token, {});

// The caller's card for a game. A 404 is "no card yet" — a STATE the page renders,
// not an error — so it resolves to null (authGetOrNull).
export const getMySquareBingoCard = (token: string, eventId: string) =>
  authGetOrNull<SquareBingoCard>(squareBingoEventPath(eventId), token);

// The caller's points for this game's date, card or not, for "Get my card": what a win
// pays and how many of the day's paid cards are used. null on a 404 (an API from before
// points, or no such event) and on a malformed answer: the page then says nothing about
// points, as it did before.
export const getSquareBingoPoints = async (token: string, eventId: string): Promise<SquareBingoPoints | null> =>
  squareBingoPoints(await authGetOrNull<unknown>(`/arena/square-bingo/events/${encodeURIComponent(eventId)}/points`, token));

// One of the caller's own cards. result is null until the game is final.
export interface SquareBingoCardListItem {
  cardId: string;
  eventId: string;
  home: string;
  away: string;
  scheduledAt: string;
  startTimeTba: boolean;
  status: EventListItem['status'];
  homeScore: number | null;
  awayScore: number | null;
  issuedAt: string;
  gameLabel?: GameLabel;
  patternsVersion: string;
  patternMasks: SquareBingoCard['patternMasks'];
  settledAt?: string | null; // when its latest outcome was recorded; null until there is one
  points?: unknown;          // read through squareBingoPoints(); absent from an API before points
  result:
    | (Pick<SquareBingoResolution, 'status' | 'bingo' | 'lines' | 'patterns'> & { unresolvable: string | null })
    | null;
}

export interface SquareBingoCardList {
  total: number; // every card held; items is the newest 100 games
  items: SquareBingoCardListItem[];
}

// Every card the caller holds, newest game first. The token says whose.
export const getMySquareBingoCards = (token: string) =>
  authGet<SquareBingoCardList>('/arena/square-bingo/cards', token);

// A card by id: its holder, or an admin. Someone else's card answers 404.
export const getSquareBingoCard = (token: string, id: string) =>
  authGet<SquareBingoCard>(squareBingoCardPath(id), token);

// The card against the game's FINAL box score. A read: writes nothing, and after a
// box-score correction it gives the corrected answer. Before the final it answers
// status 'unresolvable', unresolvable 'not-final'.
export const getSquareBingoResolution = (token: string, id: string) =>
  authGet<SquareBingoResolved>(`${squareBingoCardPath(id)}/resolution`, token);

// LIVE SQUARE BINGO (API live-bingo/live-card.ts LiveCardView): during a Sidearm game, which
// squares the school's live stats have lit, progress on counts, and where the game is. DISPLAY
// ONLY -- never a result: the card is graded from the final box score as before. While the API's
// SQUARE_BINGO_LIVE_ENABLED is off the answer is { enabled: false } and the page is unchanged.
// An NFL card has the same view from its own reader (live-bingo/nfl/nfl-live-view.ts, SQUARE_BINGO_NFL_LIVE_ENABLED),
// with sport 'football': period is the quarter, 5 in overtime. An NHL card too (live-bingo/nhl/nhl-live-view.ts,
// SQUARE_BINGO_NHL_LIVE_ENABLED), sport 'hockey': period 4 is overtime, 5 the shootout.
export type SquareBingoLiveStatus = 'waiting' | 'live' | 'halftime' | 'intermission' | 'paused' | 'game-over';
export interface SquareBingoLiveCell {
  index: number;
  lit: boolean;                                   // two accepted reads agree it has happened
  waitsFor: 'final' | 'four-corners' | null;      // can still change until the final / shown by Four Corners
  current?: number; target?: number; unit?: string; leader?: string;
  canDrop?: true;                                 // NFL yards: a loss can take them back, and the light with them
}
export interface SquareBingoLiveOn {
  enabled: true;
  sport?: 'football' | 'hockey';
  stall?: 'frozen' | 'silent' | null;             // NFL and NHL, why it is paused: the feed's clock and score stopped, or no answer
  status: SquareBingoLiveStatus;
  label: 'Live, not final';
  lastUpdateAt: string | null;
  lastReadAt: string | null;
  period: number | null; clockS: number | null;
  score: { home: number; away: number } | null;
  cells: SquareBingoLiveCell[];
  fiveInARow: boolean;
  message: string | null;
}
export type SquareBingoLive = SquareBingoLiveOn | { enabled: false };
export const getSquareBingoLive = (token: string, id: string) =>
  authGet<SquareBingoLive>(`${squareBingoCardPath(id)}/live`, token);

// ---- Rendering helpers -----------------------------------------------------

export const SQUARE_BINGO_FREE_INDEX = 12;

// The pattern sets this app has been written for. APPEND a version here only once
// its keys are labelled below and the screen has been checked against its masks.
export const SQUARE_BINGO_PATTERN_VERSIONS = ['2026-12-06.1', '2026-12-08.1'] as const;

// Display names only. Not masks: those come with each card.
export const SQUARE_BINGO_PATTERN_LABELS: Readonly<Record<string, string>> = {
  straight_line: 'Straight Line',
  four_corners: 'Four Corners',
  letter_x: 'Letter X',
  foxx_trail: 'Foxx Trail',
};

// True only when this app knows the card's pattern set AND has a name for every
// pattern in it. False is rendered as a sentence, never as a fallback.
export function squareBingoPatternsKnown(card: Pick<SquareBingoCard, 'patternsVersion' | 'patternMasks'>): boolean {
  if (!(SQUARE_BINGO_PATTERN_VERSIONS as readonly string[]).includes(card.patternsVersion)) return false;
  return Object.keys(card.patternMasks).every((k) => k in SQUARE_BINGO_PATTERN_LABELS);
}

// A completed line in words ("Main Diagonal", "Row 3"), read from the line's own mask:
// the masks come with the card, so this names a shape and never tests a fill.
export function squareBingoLineName(mask: number): string {
  const cells = Array.from({ length: 25 }, (_, c) => c).filter((c) => mask & (1 << c));
  const all = (pred: (row: number, col: number) => boolean) =>
    cells.length === 5 && cells.every((c) => pred(Math.floor(c / 5), c % 5));
  if (all((r, c) => r === c)) return 'Main Diagonal';
  if (all((r, c) => r + c === 4)) return 'Other Diagonal';
  if (all((r) => r === Math.floor(cells[0] / 5))) return `Row ${Math.floor(cells[0] / 5) + 1}`;
  if (all((_, c) => c === cells[0] % 5)) return `Column ${(cells[0] % 5) + 1}`;
  return 'Line';
}

// What a settled card completed, named, each with the mask to draw. WHICH ones is the
// server's answer (resolution.lines, resolution.patterns); straight_line is spelled out as
// the lines themselves. Only for a card whose set is known (squareBingoPatternsKnown).
export function squareBingoWins(
  card: Pick<SquareBingoCard, 'patternMasks'>,
  resolution: Pick<SquareBingoResolution, 'lines' | 'patterns'>,
): { key: string; name: string; mask: number }[] {
  const lineMasks = card.patternMasks.straight_line ?? [];
  const lines = resolution.lines
    .filter((i) => lineMasks[i] !== undefined)
    .map((i) => ({ key: `line-${i}`, name: squareBingoLineName(lineMasks[i]), mask: lineMasks[i] }));
  const shapes = Object.entries(card.patternMasks)
    .filter(([key]) => key !== 'straight_line' && resolution.patterns[key] === true)
    .map(([key, masks]) => ({ key, name: SQUARE_BINGO_PATTERN_LABELS[key], mask: masks[0] }));
  return [...lines, ...shapes];
}

// Why a square could not be judged. A reason this page does not know yet reads as a plain
// sentence: the code is for us, and a fan never sees it.
export function squareBingoVoidLabel(reason: string): string {
  switch (reason) {
    case 'players-unpublished':
      return 'A team’s player stats were never published, so no player square can be judged.';
    case 'score-only-team-row':
      return 'The box score carries a team’s score but not its totals.';
    case 'periods-incomplete':
      return 'The half-by-half scores are incomplete.';
    case 'minutes-unreconciled':
      return 'A team’s player minutes don’t add up, so minutes can’t be trusted.';
    case 'halftime-only':
      return 'This corner is decided at halftime, and it wasn’t decided.';
    case 'not-checked':
      return 'This corner couldn’t be checked at halftime.';
    case 'stat-missing':
      return 'The box score didn’t include the stat this square needs.';
    case 'quarters-missing':
      return 'Waiting on the score by quarter.';
    case 'periods-missing':
      return 'Waiting on the score by period.';
    case 'not-in-box-score':
      return 'This square needs play-by-play, which this game’s box score doesn’t have.';
    default:
      return 'This square could not be judged.';
  }
}

// Why a FINAL game's card has not settled yet.
export function squareBingoUnresolvableLabel(reason: string): string {
  switch (reason) {
    case 'not-final':
      return 'The game isn’t final yet.';
    case 'no-box-score':
      return 'The box score hasn’t arrived yet.';
    case 'league-not-supported':
      return 'This league has no box-score settlement.';
    case 'team-row-missing':
      return 'A team’s line is missing from the box score.';
    case 'final-score-missing':
      return 'The final score hasn’t been recorded.';
    case 'team-row-disagrees-with-final':
      return 'The box score disagrees with the final score; the card waits for a correction.';
    case 'periods-missing':
      return 'The score by period hasn’t arrived yet.';
    case 'periods-disagree-with-final':
      return 'The period scores disagree with the final score; the card waits for a correction.';
    default:
      return 'The card hasn’t been settled yet.';
  }
}

// ============================================================================
// THE FAN'S OWN INVENTORY — GET /me/items. Every badge, pennant and trophy the
// caller owns, from every game, in one read.
//
// Mirrors sharp-foxx-api/src/modules/me/me.service.ts.
//
// IT REPLACED THREE PER-GAME READS, and the bug that justified it was never
// that three calls are slow. A shelf ASSEMBLED PER GAME shows only the games
// somebody remembered to wire in, and it shows the gap as an ordinary empty row:
// Caller of the Week was minted into user_items and then reachable by no read on
// the platform, so a fan was notified of a title and, once the week turned,
// could find no trace of it anywhere in the product. The Call was the first game
// to prove the shape; game #4 would have proved it again. This read is
// unfiltered, so a new game's items appear the day it starts minting, whether or
// not anyone has touched this file.
//
// NO NAMES AND NO ART ON THE WIRE, unchanged from the reads it replaces — what
// a fan EARNED must not change with a redesign. The copy lives below, keyed off
// `key`, and an unknown key still renders a medallion rather than nothing.
//
// NOT THE PENNANT BOOK'S REPLACEMENT. /arena/trail still reads
// GET /arena/trail/pennants, because the book renders each pennant's earn-time
// snapshot as a card and wants the Trail's items alone. This read is the SHELF:
// counts and medallions across every game.
// ============================================================================

// The three games that mint today. Same three names NotificationGame uses, but a
// different contract: this one is DERIVED server-side from the item's type and
// key shape (arena-items.service.ts's gameForItem), not stored on the row and
// not a coalesce hint.
export type ItemGame = 'oracle' | 'trail' | 'call';

// 'unclassified' IS A REAL FILTER VALUE, not a client-side idea: it selects the
// rows gameForItem() could not place, which is how an orphaned key gets found by
// whoever goes looking for it instead of only by a fan scrolling their shelf.
export type ItemGameFilter = ItemGame | 'unclassified';

export interface MyItem {
  key: string;
  // 'badge' | 'pennant' | 'trophy' today, and left open deliberately: user_items
  // is generic ("a future cosmetic, title, or consumable lands here"), so a
  // renderer should treat an unrecognised type as a thing to SHOW, not to drop.
  type: string;
  // NULL MEANS A KEY SHIPPED WITHOUT ITS MAPPING. Render it in an unclassified
  // group; do NOT bucket it into a plausible default. An item shown in the wrong
  // group is indistinguishable on screen from one shown correctly — which is the
  // exact class of bug this read exists to kill. null is visible; a guess isn't.
  game: ItemGame | null;
  earnedAt: string;
  // The snapshot captured at earn time. DISPLAY ONLY, by contract — nothing here
  // or on the backend branches on it.
  metadata: Record<string, unknown> | null;
}

export interface MyItems {
  items: MyItem[];
  // KEYED BY ITEM TYPE, NOT BY GAME: { badge: 3, pennant: 12, trophy: 1 }.
  // Counted off the returned rows, so a narrowed read's totals describe what
  // came back rather than the whole shelf. A type the fan owns none of is
  // ABSENT, not zero — read it as `totals.pennant ?? 0`.
  totals: Record<string, number>;
}

// Not paginated, and that's a sizing judgement rather than an omission: an
// inventory is bounded by what the games mint (a few career badges, one pennant
// per town, a trophy per leg), and a shelf is read whole anyway.
export const getMyItems = (token: string, game?: ItemGameFilter) =>
  authGet<MyItems>(`/me/items${game ? `?game=${game}` : ''}`, token);

// ---- Inventory display helpers ---------------------------------------------

// A Caller of the Week key is SCOPED TO THE CALL it was won on
// (`call_caller_of_the_week_<callEventId>`), because user_items is
// UNIQUE (user_id, item_type, item_key) and a bare key would let a fan win the
// title exactly once ever and silently no-op every week after. So this is a
// PREFIX test and must never become an equality one.
const CALLER_OF_THE_WEEK_PREFIX = 'call_caller_of_the_week_';

// One medallion's copy, for an item from any game.
//
// FOR MEDALLION-SHAPED ITEMS — badges, and anything of a type this build doesn't
// know. Pennants ride as a single count (a fan mid-season holds dozens) and
// trophies have their own two-line block; see trailTrophyMeta.
//
// THE ORACLE'S KEYS DEFER TO oracleBadgeMeta rather than being restated here.
// The Oracle screen renders the same badges off its own day read, and one copy
// table means the two surfaces cannot drift. The Call's title is named HERE
// because this shelf is the only surface that outlives its card.
export function itemMeta(item: MyItem): {
  icon: string;
  name: string;
  hint: string;
} {
  if (item.key.startsWith(CALLER_OF_THE_WEEK_PREFIX)) {
    const m = item.metadata ?? {};
    const week = typeof m.weekStart === 'string' ? callWeekLabel(m.weekStart) : null;
    // A tie awards everyone tied and nothing breaks it further, so the snapshot
    // records how many it was shared with. Honouring it here is the difference
    // between a true hint and a quiet overclaim.
    const shared = typeof m.sharedWith === 'number' && m.sharedWith > 0
      ? ` · shared with ${m.sharedWith === 1 ? '1 other' : `${m.sharedWith} others`}`
      : '';
    return {
      icon: '🎙️',
      name: 'Caller of the Week',
      hint: `${week ?? "The Correspondent's Call"} — closest on the tiebreaker${shared}`,
    };
  }
  if (item.game === 'oracle') return oracleBadgeMeta(item.key);
  // Everything else — an unclassified key, or a type minted by a game newer than
  // this build. A generic medallion, because a fan who EARNED something must
  // always see it, and the key de-underscored is the most honest name available
  // without guessing.
  return {
    icon: '🎖️',
    name: item.key.replace(/_/g, ' '),
    hint: item.game ? 'Arena badge' : 'Collected — this build has no name for it yet',
  };
}

// ============================================================================
// NOTIFICATIONS — the bell, the tray, and the preferences screen.
//
// Mirrors sharp-foxx-api/src/modules/notifications/notification-reads.service.ts.
// These shapes were taken from the WIRE (a live read against the running API),
// not from the spec prose, and they differ from it in three ways worth knowing:
//
//   * the list envelope is { items, unread, limit } -- `unread` is the SEGMENTED
//     block, not a single `unreadCount`, and it rides along on every list read,
//   * an item carries `reference: { type, id } | null` -- nested, not two flat
//     referenceType/referenceId fields,
//   * an item carries `read` (a boolean) and `sentOnEt` (the platform's ET day).
//     Both are taken rather than derived: `read` spares every call site a
//     comparison of two nullable timestamps, and `sentOnEt` is the ONLY correct
//     key to group a tray by -- see the note on it below.
//
// `priority` is deliberately not on the wire. The tray is chronological.
// ============================================================================

export type NotificationAudience = 'fan' | 'correspondent';

// The coalesce unit on the backend; here it is only a grouping/label hint.
// null = not scoped to one Arena game.
export type NotificationGame = 'oracle' | 'trail' | 'call' | null;

export interface NotificationItem {
  id: string;
  type: string;
  audience: NotificationAudience;
  title: string;
  body: string;
  // A PATH, never an absolute URL (the backend puts a CHECK on it). Resolve it
  // against this origin and route straight to it -- nothing rewrites a deep
  // link in flight any more. See docs/notification-deep-links.md for the six
  // shapes the backend emits and the route file each one lands on.
  deepLink: string;
  // The row this is about. Not used for routing (deepLink already points at the
  // one-tap action); carried because it is the only stable handle on the
  // subject if a later surface wants one.
  reference: { type: string; id: string } | null;
  read: boolean;
  seenAt: string | null;
  readAt: string | null;
  // The instant. What a timestamp renders from, and what `before` is taken from.
  createdAt: string;
  // The ET CALENDAR DAY this notification belongs to, as YYYY-MM-DD, decided by
  // the platform rather than by the viewer's clock. A tray that grouped by the
  // viewer's timezone applied to createdAt would put a 9pm ET result under
  // "tomorrow" for anyone east of the Atlantic and under "today" for everyone
  // else -- two users disagreeing about which day the same event happened on.
  sentOnEt: string;
}

// Never blended. `total` is the badge; the split is what lets one bell show a
// rep's work queue without a second icon.
export interface NotificationUnread {
  total: number;
  fan: number;
  correspondent: number;
}

export interface NotificationList {
  items: NotificationItem[];
  // NOT derived from `items`: the page is the last 30 and the badge is about
  // everything, so a tray of 30 read rows can still honestly say 46 are unread.
  // It also stays WHOLE on a filtered read -- ?audience=correspondent narrows
  // the items and leaves both counts alone.
  unread: NotificationUnread;
  // The server's fixed page size, stated rather than inferred so the tray never
  // has to guess whether it is looking at a truncated list.
  limit: number;
  // Older rows exist past this page: ask again with beforeId = the last item's id.
  hasMore: boolean;
}

export interface MarkAllReadResult {
  marked: number;
  // Echoed so the client can prove which render its clear applied to.
  before: string;
  unread: NotificationUnread;
}

export interface NotificationPreference {
  type: string;
  label: string;
  description: string;
  audience: NotificationAudience;
  game: NotificationGame;
  enabled: boolean;
  // False once the user has actually expressed an opinion. Lets the screen show
  // "on" without claiming the user chose it.
  isDefault: boolean;
}

export interface NotificationPreferences {
  items: NotificationPreference[];
}

// The tray. `audience` narrows to one side of the fan/correspondent split;
// omitted means everything, which is the default a client cannot forget its way
// out of. `unreadOnly` exists on the endpoint and is unused here -- the tray
// shows read rows too, because "what happened while I was away" includes the
// things you have already seen.
export function getNotifications(
  token: string,
  // beforeId: the next page of OLDER rows, after the row with this id (the last one held).
  opts: { audience?: NotificationAudience; unreadOnly?: boolean; beforeId?: string } = {},
): Promise<NotificationList> {
  const qs = new URLSearchParams();
  if (opts.audience) qs.set('audience', opts.audience);
  if (opts.unreadOnly) qs.set('unreadOnly', 'true');
  if (opts.beforeId) qs.set('beforeId', opts.beforeId);
  const q = qs.toString();
  return authGet<NotificationList>(`/notifications${q ? `?${q}` : ''}`, token);
}

// Just the badge. A separate endpoint from the list on purpose: the bell renders
// on every screen and most of them never open the tray, so making them fetch 30
// rows to render a number would be the wrong trade.
export const getNotificationUnread = (token: string) =>
  authGet<NotificationUnread>('/notifications/unread-count', token);

// Tapping one. IDEMPOTENT -- a second call returns the row unchanged rather than
// 409ing, so a retry after a dropped response is free. Returns the updated row.
export const markNotificationRead = (token: string, id: string) =>
  authPost<NotificationItem>(
    `/notifications/${encodeURIComponent(id)}/read`,
    token,
    {},
  );

// Clear everything the client actually RENDERED. `before` is required by the
// server and must be the createdAt of the newest row on screen -- see the call
// site in notifications-context.tsx for why "now" would be wrong.
export const markAllNotificationsRead = (token: string, before: string) =>
  authPost<MarkAllReadResult>('/notifications/read-all', token, { before });

// The full resolved type list with defaults applied -- never the sparse saved
// rows, so the settings screen never has to know the type set. Correspondent
// types are absent for a caller with no rep row, which is why the screen renders
// whatever it is given and never asks "am I a rep".
export const getNotificationPreferences = (token: string) =>
  authGet<NotificationPreferences>('/notifications/preferences', token);

// Save the toggles that moved. Echoes the WHOLE resolved list back, so the
// screen re-renders from the response and cannot drift from the server's view.
export const updateNotificationPreferences = (
  token: string,
  preferences: Array<{ type: string; enabled: boolean }>,
) =>
  authPatch<NotificationPreferences>('/notifications/preferences', token, {
    preferences,
  });

// ----------------------------------------------------------------------------
// DEEP LINKS ARE ROUTED AS THEY ARRIVE. There is deliberately no resolver here.
//
// There WAS one -- resolveDeepLink(), which rewrote the correspondent's two
// Call paths because the backend built them with the id before the verb
// (/arena/call/<id>/grade) while this client serves the verb before the id.
// The backend now emits the correct form and the rewrite is gone with it.
//
// Nothing replaces it, and that is the point. A client-side rewrite table is a
// second, silent definition of a contract that already has an owner: the
// moment it exists, a wrong path from the backend stops being visible as a 404
// and starts being invisible as a repair. The contract lives in
// sharp-foxx-api/src/modules/notifications/deep-links.ts, and the seven shapes
// it emits are checked against this app's route files in
// docs/notification-deep-links.md. If a link 404s, the fix is in that file,
// not here.
//
// THE SEVENTH IS /profile, and it is worth knowing why it exists: a deep link
// can be perfectly resolvable and still wrong. call_caller_of_week pointed at
// /arena/call, which resolves every time and shows the title only while that
// card is current — so the link rotted on a schedule rather than 404ing. It now
// points at /profile, whose badge shelf reads GET /me/items and keeps the badge
// forever. A notification about a permanent thing goes to the surface that
// keeps it; a this-week result goes to this week's card.
// ----------------------------------------------------------------------------

// ============================================================================
// BUREAU CLASH — /arena/clash. The one Arena game with NO PLAY IN IT.
//
// Every credit earned in every other Arena game scores here, for whichever
// bureau the fan was in AT THE MOMENT OF THE EARN. So this client reads a status
// board; there is no pick call, no entry call, and the only POST is the one that
// picks a city.
//
// THE CASING IS MIXED AND IT IS MIRRORED AS-IS. `sides[]` comes back camelCase
// (`bureauId`, `crestPrimary`); the `bureau` object on the unpaired/no_week
// branches comes back snake_case (`bureau_id`, `crest_primary`, `switch_used`).
// Same service, two shapes, because the bureau object is a row projection and
// the sides are built in TypeScript. Normalising one would be a second, silent
// definition of a contract that already has an owner — the same rule the Trail's
// `name`/`townName` split is kept under.
//
// SO IS THE STRING/NUMBER SPLIT: `clashPoints`, `score` and a contributor's
// `points` are STRINGS (bigint and numeric out of pg, per the money rule in
// CLAUDE.md — no math on them here), while `contribution.points` and `cap` are
// plain numbers. Verified on the wire, not assumed; the meter is the one place
// that divides, and it divides the two numbers.
// ============================================================================

// A bureau as the join board reads it. `members` is a live count, so a city a
// fan is deciding between shows how full it already is.
export interface ClashBureau {
  id: string;
  code: string;
  name: string;
  city: string;
  state_code: string | null;
  crest_primary: string | null;
  crest_secondary: string | null;
  members: number;
}

// The caller's membership. `switch_used` is the whole join flow's hinge: false
// means one free change remains this season, true means the other five cities
// are inert until next season.
export interface ClashMembership {
  bureau_id: string;
  code: string;
  name: string;
  city: string;
  crest_primary: string | null;
  crest_secondary: string | null;
  season: string;
  joined_at: string;
  switch_used: boolean;
}

export interface ClashWeek {
  id: string;
  season: string;
  weekNo: number;
  startsAt: string;
  endsAt: string;
  status: string;
}

// One bureau on this week's board. `score` is the week's TOTAL Clash Points to 2dp and
// is THE NUMBER THAT DECIDES THE WEEK — see the sub-label rule in the board.
export interface ClashSide {
  bureauId: string;
  code: string;
  name: string;
  crestPrimary: string | null;
  isMine: boolean;
  clashPoints: string;
  actives: number;
  score: string;
}

export interface ClashContribution {
  points: number;
  cap: number;
  capped: boolean;
}

export interface ClashContributor {
  badges?: string[];   // drawn by badges.tsx
  userId: string;
  displayName: string;
  points: string;
}

// FIVE STATES, and the two the brief didn't name are real: `unpaired` (your
// bureau isn't on this week's board — no sides, no engine room, but your
// contribution still counts) and `free_for_all` (an under-populated tier plays
// one N-way board instead of a pairing, so the tug is not a tug).
//
// A BYE IS A FLAG, NOT A STATE. `isBye` rides inside `paired` and still carries
// sides.
export type ClashTug =
  | { state: 'unaffiliated'; week: ClashWeek | null; bureaus: ClashBureau[] }
  | { state: 'no_week'; week: null; bureau: ClashMembership }
  | {
      state: 'unpaired';
      week: ClashWeek;
      bureau: ClashMembership;
      contribution: ClashContribution;
    }
  | {
      state: 'paired' | 'free_for_all';
      week: ClashWeek;
      matchupId: string;
      tier: string;
      isRivalry: boolean;
      isBye: boolean;
      sides: ClashSide[];
      contribution: ClashContribution;
      engineRoom: ClashContributor[];
      // RENDERED VERBATIM. Shipped by the server precisely so a client that only
      // wanted the numbers cannot drop it — see docs/design/clash-copy-note.md.
      engineRoomCaption: string;
    };

export interface ClashStanding {
  bureau_id: string;
  code: string;
  name: string;
  wins: number;
  losses: number;
  weeks: number;
  avg_score: string | null;
}

// The two auto-posts. `kind` is what separates an announcement from a banner:
// a 'result' post is the loudest thing this game says all week.
export interface ClashPost {
  id: string;
  kind: 'matchup' | 'result' | string;
  headline: string;
  body: string;
  pinned: boolean;
  created_at: string;
}

export type ClashPosts =
  | { state: 'unaffiliated'; items: [] }
  | { state: 'ok'; bureau: ClashMembership; items: ClashPost[] };

export interface ClashJoinResult {
  bureauId: string;
  code: string;
  // True when this call SPENT the season's one change. False on a first join
  // and false on a no-op.
  switched: boolean;
  // Re-joining the bureau you are already in. Costs nothing — a double-tapped
  // button must not cost a fan their one move of the season.
  noop: boolean;
}

export const getClashTug = (token: string) =>
  authGet<ClashTug>('/arena/clash/tug', token);

export const getClashPosts = (token: string) =>
  authGet<ClashPosts>('/arena/clash/posts', token);

export const getClashStandings = (token: string) =>
  authGet<{ season: string; items: ClashStanding[] }>(
    '/arena/clash/standings',
    token,
  );

export const getClashBureaus = (token: string) =>
  authGet<{ items: ClashBureau[] }>('/arena/clash/bureaus', token);

// GET /arena/clash/me — WITH ITS OWN EMPTY-BODY BRANCH, which is why it cannot
// go through authGet.
//
// An unaffiliated caller gets HTTP **200 with Content-Length: 0** — not a 404,
// so `authGetOrNull` doesn't save it either, and `res.json()` throws
// "Unexpected end of JSON input" on it. Verified on the wire.
//
// USED BY ONE SURFACE: the switch board. The tug embeds the membership on its
// no_week and unpaired branches, but the PAIRED and FREE_FOR_ALL branches do
// not — they carry sides, not a bureau row — so `switch_used` is simply not
// available to a fan looking at a live board. That flag decides whether the
// other five cities are live or inert, so the switch board reads it here rather
// than guessing.
export async function getClashMe(token: string): Promise<ClashMembership | null> {
  const res = await fetch(`${BASE}/arena/clash/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw await toAuthError(res);
  const body = await res.text();
  if (body.trim() === '') return null;
  return JSON.parse(body) as ClashMembership;
}

export async function joinBureau(
  token: string,
  code: string,
): Promise<ClashJoinResult> {
  const res = await fetch(`${BASE}/arena/clash/join`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ code }),
  });
  if (!res.ok) throw await toAuthError(res);
  return res.json();
}

// "Resolves in 2d" / "Resolves in 4h 12m" / "Resolving now". A separate verb
// from oracleLockCountdown's on purpose: nothing LOCKS here. A fan has nothing
// to get in before the buzzer, and a countdown that says "Locks in" would invent
// an urgency this game does not have and cannot honour.
export function clashResolveCountdown(
  endsAt: string,
  now: number = Date.now(),
): string {
  const ms = new Date(endsAt).getTime() - now;
  if (Number.isNaN(ms)) return '';
  if (ms <= 0) return 'Resolving now';
  const mins = Math.floor(ms / 60000);
  if (mins < 60) return `Resolves in ${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Resolves in ${hrs}h ${mins % 60}m`;
  return `Resolves in ${Math.round(hrs / 24)}d`;
}

// The fan's own side, found BY FLAG AND NEVER BY INDEX. `sides[]` comes back in
// no guaranteed order — the server's query carries no ORDER BY, and on the wire
// the opponent came first — so sides[0] is a coin flip, not "you".
export function myClashSide(sides: ClashSide[]): ClashSide | null {
  return sides.find((s) => s.isMine) ?? null;
}

export function otherClashSides(sides: ClashSide[]): ClashSide[] {
  return sides.filter((s) => !s.isMine);
}

// The tug's split, as a percentage of the bar for the fan's own side.
//
// BUILT OFF `score`, AND STILL WORTH SAYING WHY NOW THAT score == clashPoints.
// This comment used to argue that the bar had to be drawn from the average
// because a smaller bureau out-earning a bigger one per head was winning and a
// bar drawn from raw totals would show it losing. Since 2026-08-14 the score IS
// the total, so the two draw the same bar — but the rule stands and is the
// reason this reads `score` rather than `clashPoints`: `score` is whatever
// decides the week, and the day a tier handicap or any other rule makes it
// differ from the raw total again, this bar follows the rule instead of
// silently going on drawing the input.
//
// 50 when neither side has scored — an honest dead heat, not a fake lead.
export function clashSplitPct(mine: ClashSide, theirs: ClashSide): number {
  const a = Number(mine.score);
  const b = Number(theirs.score);
  const total = a + b;
  if (!Number.isFinite(total) || total <= 0) return 50;
  return Math.round((a / total) * 1000) / 10;
}

// ===========================================================================
// THE SCOUT BOOK — /scout
//
// THE SUBJECTS OF THIS GAME ARE REAL NAMED PEOPLE, most of them nineteen, who
// agreed to be scored by strangers. That is not a tone note; it is the reason
// several shapes below are typed narrowly and several obvious display fields
// are deliberately not surfaced. Read the comments before widening anything.
//
// ROUTE NAMES, VERIFIED ON THE WIRE 2026-08-13 — three of them are not what the
// spec's prose calls them, and the wrong ones 404 rather than failing loudly at
// a type boundary:
//
//   GET    /scout/cards?season=…      NOT /scout/market. season REQUIRED (400).
//   GET    /scout/cards/:id           includes retired + called-up cards.
//   GET    /scout/book                the five slots.
//   POST   /scout/book/slots          NOT /scout/book/draft (404).
//   DELETE /scout/book/slots/:cardId  NOT POST /scout/book/drop (404).
//   GET    /scout/recap               NOT /scout/weeks/recap (404).
//   GET    /scout/leaderboard         NOT /scout/weeks/leaderboard (404).
//   GET    /scout/prospects/:id/history
// ===========================================================================

// The four eligible tiers, and the entire reason the market is empty today: the
// backend's CHECK constraint admits only these, every athlete on the platform
// is at a D-I school, and D-I is excluded on purpose.
export type ScoutTier = 'juco' | 'naia' | 'ncaa_d2' | 'ncaa_d3';

export type ScoutCardStatus = 'active' | 'retired' | 'called_up';

// WHY A CARD CLOSED. Never rendered raw — see scoutRetiredLine(), which is the
// only place these become English.
export type ScoutRetiredReason = 'consent_revoked' | 'editorial' | 'season_end';

// THE FIVE STAT KINDS, and note the third: baseball and softball are ONE kind
// on the backend. The spec's mockup shows a "Baseball" chip alone, which would
// misdescribe the filter and erase the softball players it also returns.
//
// THE CLIENT OWNS THIS LIST because the server does not validate it:
// `?statKind=lacrosse` answers 200 with an empty array rather than a 400, so a
// typo here is indistinguishable from "nobody is eligible" — which on this
// screen is a false statement about a compliance rule, not a cosmetic bug.
export const SCOUT_STAT_KINDS = [
  { id: 'football', label: 'Football' },
  { id: 'basketball', label: 'Basketball' },
  { id: 'baseball_softball', label: 'Baseball / Softball' },
  { id: 'volleyball', label: 'Volleyball' },
  { id: 'soccer', label: 'Soccer' },
] as const;

// GET /scout/cards — a market row.
//
// NOTE WHAT THIS CARRIES AND THE DETAIL DOES NOT, and vice versa: the two reads
// are NOT the same object. This one has `heldBy`, `teamName` and the avatar; it
// has no `status`, because the market query filters to active. The detail has
// `status`/`retiredReason`/`calledUpAt` and no `heldBy`. Anything needing both
// needs both calls.
export interface ScoutMarketCard {
  id: string;
  athleteId: string;
  firstName: string;
  lastName: string;
  position: string | null;
  scoutingNote: string;
  statKind: string;
  tier: ScoutTier;
  school: string | null;
  teamName: string;
  avatarMediaId: string | null;
  avatarUrl: string | null;
  scoutedBy: string | null;
  // ---------------------------------------------------------------------
  // HOW MANY FANS HOLD THIS PERSON. TYPED, AND DELIBERATELY NOT RENDERED.
  //
  // A live count of strangers holding a teenager is a pressure display with no
  // upside to them. It is on the wire, the spec's mockup chips it ("214
  // scouts"), and it is the single easiest number on this payload to drop into
  // a card — which is exactly why the refusal is written down here rather than
  // left as an omission somebody tidies up later.
  //
  // It is also absent from the DETAIL payload, so the spec's detail-screen chip
  // cannot be built even if we wanted it. Leave both alone.
  // ---------------------------------------------------------------------
  heldBy: number;
  createdAt: string;
}

export interface ScoutMarket {
  cards: ScoutMarketCard[];
  poolCap: number;
}

// GET /scout/cards/:id — INCLUDES RETIRED AND CALLED-UP CARDS, on purpose. A
// holder whose prospect withdrew still reaches the card, marked closed, with
// the points they earned intact; hiding it would make a fan's own history
// vanish and would make withdrawal read as erasure.
export interface ScoutCardDetail {
  id: string;
  athleteId: string;
  firstName: string;
  lastName: string;
  position: string | null;
  scoutingNote: string;
  statKind: string;
  tier: ScoutTier;
  school: string | null;
  status: ScoutCardStatus;
  retiredReason: ScoutRetiredReason | null;
  calledUpAt: string | null;
  avatarUrl: string | null;
  scoutedBy: string | null;
  createdAt: string;
}

// A filled slot in the fan's book. `status` rides along, so a card that retired
// while held renders as closed IN THE BOOK rather than only on its own page.
export interface ScoutSlot {
  slotId: string;
  prospectCardId: string;
  draftedWeekNo: number;
  firstName: string;
  lastName: string;
  position: string | null;
  scoutingNote: string;
  statKind: string;
  school: string | null;
  status: ScoutCardStatus;
  calledUpAt: string | null;
  weeksHeld: number;
  loyal: boolean;
  // REPORTED, NEVER APPLIED — the Sunday scorer multiplies. 1 or 1.2.
  multiplier: number;
  }

// GET /scout/book — TWO GENUINELY DIFFERENT SHAPES, discriminated on `season`.
//
// The no-season branch does not merely null its fields, it OMITS them:
// `swapWindow`, `swapAvailable`, `slotsUsed` and `loyalty` are absent, so
// `book.loyalty.weeks` throws rather than reading undefined. Same class of
// null-branch trap as the Oracle's and the Trail's. Narrow before you read.
export type ScoutBook =
  | {
      season: null;
      week: null;
      swapWindowOpen: false;
      slots: [];
      slotsTotal: number;
      message: string;
    }
  | {
      season: string;
      week: number;
      swapWindowOpen: boolean;
      swapWindow: { opensAt: string; closesAt: string };
      swapAvailable: number;
      slots: ScoutSlot[];
      slotsUsed: number;
      slotsTotal: number;
      loyalty: { weeks: number; multiplier: number };
    };

export interface ScoutWeekRef {
  id: string;
  weekNo: number;
  season: string;
  status?: string;
}

// The four bonus events. `bonuses` on a reveal slot is an array of these type
// STRINGS — not name/value pairs. The point values live in `arena_rewards` and
// no fan-readable route returns them, which is why nothing here renders a
// number next to a bonus name.
export type ScoutBonusType =
  | 'team_win'
  | 'feature'
  | 'conference_honor'
  | 'called_up';

export interface ScoutRevealSlot {
  prospectCardId: string;
  name: string;
  position: string | null;
  school: string | null;
  statKind: string;
  weeksHeld: number;
  loyal: boolean;
  // -------------------------------------------------------------------
  // THE THREE ZERO-STATES, AND THE REASON THEY ARE SEPARATE FIELDS.
  //
  // A prospect can score zero three ways, and they are not the same event:
  //   counted    — they played and the week scored what it scored.
  //   didNotPlay — they did not play. Nothing happened. Not a bad week.
  //   missing    — WE HAVE NOT FILED THE LINE YET. Our failure, not theirs.
  //
  // The backend separates them deliberately. Collapsing them to "0" on screen
  // throws away the only thing that makes a zero fair to the athlete, and in
  // the `missing` case reports our own unfinished work as their flat week.
  // scoutLinesLine() below is the one place these become English; do not
  // reduce them to a total anywhere else.
  // -------------------------------------------------------------------
  lines: { counted: number; didNotPlay: number; missing: number };
  // Centi-points, like every other money-shaped integer in this app. Divide at
  // the render boundary and nowhere else.
  perfCenti: number;
  perfAfterLoyaltyCenti: number;
  bonusCenti: number;
  bonuses: ScoutBonusType[];
  totalCenti: number;
  calledUp: boolean;
  retired: boolean;
}

// The scored reveal.
export interface ScoutRecapScored {
  scored: true;
  week: ScoutWeekRef;
  slots: ScoutRevealSlot[];
  totalCenti: number;
  total: number;
  pointsPaid: number;
  scoringVersion: string;
  rank: number | null;
  previousRank: number | null;
  // NEGATIVE MEANS CLIMBED (450 → 12 is −438). Null in week one.
  rankMovement: number | null;
  // THE HONESTY FLAG. The per-slot breakdown attributes stored numbers; `total`
  // is the stored number the ledger actually paid. If they disagree, the reveal
  // would be narrating a week nobody was paid, and the screen says so instead.
  reconciles: boolean;
  breakdownCenti: number;
}

// The three ways there is nothing to reveal: no week scored yet, the week isn't
// scored yet, no book this season, or a book that wasn't scored. All carry a
// server-written `reason`, and it is a real answer rather than an error.
export interface ScoutRecapPending {
  scored: boolean;
  reason: string;
  week: ScoutWeekRef | null;
  slots?: [];
}

export type ScoutRecap = ScoutRecapScored | ScoutRecapPending;

// `scored: true` ALONE IS NOT ENOUGH — two of the empty branches also set it
// (no book this season; book not scored this week) and carry `slots: []` with
// no totals at all. The presence of a numeric total is what separates a reveal
// from an explanation.
export function isScoutRecapScored(r: ScoutRecap): r is ScoutRecapScored {
  return (
    r.scored === true &&
    typeof (r as ScoutRecapScored).total === 'number' &&
    Array.isArray((r as ScoutRecapScored).slots)
  );
}

export interface ScoutHistoryWeek {
  weekNo: number;
  perfCenti: number;
  bonusCenti: number;
  linesCounted: number;
  linesDnp: number;
  linesMissing: number;
  scoringVersion: string;
}

export interface ScoutHistory {
  prospectCardId: string;
  weeks: ScoutHistoryWeek[];
}

export interface ScoutStanding {
  rank: number;
  bookId: string;
  scout: string | null;
  seasonCenti: number;
  seasonTotal: number;
  weeksScored: number;
  pointsPaid: number;
  isYou: boolean;
}

export interface ScoutLeaderboard {
  season: string;
  standings: ScoutStanding[];
  leader: ScoutStanding | null;
}

export interface ScoutDraftResult {
  slot: unknown;
  slotsUsed: number;
  slotsTotal: number;
}

export interface ScoutDropResult {
  dropped: true;
  // WHICH KIND OF SWAP PAID FOR THIS. A fan handed a bonus swap because their
  // prospect withdrew should see that that is what was spent.
  swapReason: string;
  slotsUsed: number;
  slotsTotal: number;
}

// ---- Reads ----

export const getScoutBook = (token: string) =>
  authGet<ScoutBook>('/scout/book', token);

// THE ONE READ THAT NEEDS A SEASON THE CLIENT CANNOT DISCOVER. `season` is
// required (400 without) and unvalidated (any string answers 200 with an empty
// list), and no endpoint names the current season while no week is live — so
// every caller must source it from a live `ScoutBook` and MUST NOT invent one.
// A guessed season returns a response byte-identical to "nobody is eligible
// yet", which is the one sentence this game's empty state must never say
// falsely. Backend ask is out; until it lands, callers gate on book.season.
export const getScoutMarket = (token: string, season: string, statKind?: string) =>
  authGet<ScoutMarket>(
    `/scout/cards?season=${encodeURIComponent(season)}` +
      (statKind ? `&statKind=${encodeURIComponent(statKind)}` : ''),
    token,
  );

export const getScoutCard = (token: string, cardId: string) =>
  authGet<ScoutCardDetail>(`/scout/cards/${cardId}`, token);

export const getScoutHistory = (token: string, cardId: string) =>
  authGet<ScoutHistory>(`/scout/prospects/${cardId}/history`, token);

export const getScoutRecap = (token: string, weekId?: string) =>
  authGet<ScoutRecap>(
    `/scout/recap${weekId ? `?weekId=${encodeURIComponent(weekId)}` : ''}`,
    token,
  );

export const getScoutLeaderboard = (token: string, season: string) =>
  authGet<ScoutLeaderboard>(
    `/scout/leaderboard?season=${encodeURIComponent(season)}`,
    token,
  );

// ---- Writes. BOTH ARE AGE-GATED (403 AGE_ATTESTATION_REQUIRED) — wrap them in
// useAgeGate().runGated() at the call site, exactly as the other four games do.

// Filling an OPEN slot is free and is not a swap: it removes nobody, so it is
// neither rationed nor confined to the Mon–Wed window.
export const draftProspect = (token: string, prospectCardId: string) =>
  authPost<ScoutDraftResult>('/scout/book/slots', token, { prospectCardId });

// Dropping SPENDS the weekly swap and is Mon–Wed only. The scarce act.
export const dropProspect = (token: string, prospectCardId: string) =>
  authDeleteJson<ScoutDropResult>(`/scout/book/slots/${prospectCardId}`, token);

// ---- Presentation helpers. These exist so the compliance-shaped decisions are
// made once, in one file, rather than re-argued in each component.

export function scoutStatKindLabel(id: string): string {
  return SCOUT_STAT_KINDS.find((k) => k.id === id)?.label ?? id;
}

export function scoutTierLabel(tier: ScoutTier): string {
  switch (tier) {
    case 'juco':
      return 'JUCO';
    case 'naia':
      return 'NAIA';
    case 'ncaa_d2':
      return 'NCAA D-II';
    case 'ncaa_d3':
      return 'NCAA D-III';
    default:
      return tier;
  }
}

// HOW A CLOSED CARD SAYS WHY, and the wording is the whole point.
//
// `consent_revoked` never becomes "revoked" or "withdrew" — both put an action
// on the athlete and invite the reader to wonder about it. The athlete is no
// longer taking part; that is all a fan is owed and all we will say. `editorial`
// is OURS and is named as ours, so it cannot be read as something they did.
export function scoutRetiredLine(reason: ScoutRetiredReason | null): string {
  switch (reason) {
    case 'consent_revoked':
      return 'This athlete is no longer taking part.';
    case 'season_end':
      return 'The season closed.';
    case 'editorial':
      return 'Closed by the newsroom.';
    default:
      return 'This card is closed.';
  }
}

// THE FOUR BONUSES IN ENGLISH — with no point values, because none are
// available to a fan-facing read: the numbers live in `arena_rewards` and are
// admin-tunable, so a hardcoded "+500" here would diverge the first time
// somebody tunes one. The ladder's job is to show that every route moves
// upward, and it does that without the arithmetic.
export function scoutBonusLabel(type: ScoutBonusType | string): string {
  switch (type) {
    case 'team_win':
      return 'Team win';
    case 'feature':
      return 'Featured in a SharpFoxx story';
    case 'conference_honor':
      return 'Conference weekly honour';
    case 'called_up':
      return 'Called up';
    default:
      return type;
  }
}

// THE THREE ZERO-STATES, IN ENGLISH. Called wherever a week's points are shown,
// including — especially — when they are zero.
//
// `missing` is listed FIRST when present and is phrased as our outstanding work,
// because it is: the line has not been filed. A fan reading "0" next to a
// prospect who in fact played deserves to know the zero is ours.
export function scoutLinesLine(lines: ScoutRevealSlot['lines']): string {
  const parts: string[] = [];
  if (lines.missing > 0) {
    parts.push(
      lines.missing === 1
        ? '1 line still being filed'
        : `${lines.missing} lines still being filed`,
    );
  }
  if (lines.counted > 0) {
    parts.push(lines.counted === 1 ? 'Played 1' : `Played ${lines.counted}`);
  }
  if (lines.didNotPlay > 0) {
    parts.push('Did not play this week');
  }
  if (parts.length === 0) return 'No games this week';
  return parts.join(' · ');
}

// Centi-points → a whole number for display. Half-up, matching the backend's
// roundHalfUp so the client and the ledger never differ by a point.
export function scoutPoints(centi: number): number {
  return Math.floor(centi / 100 + 0.5);
}

// "#450 → #12". Null-safe in both directions: week one has no previous rank and
// an unscored book has no rank at all.
export function scoutRankMove(
  rank: number | null,
  previousRank: number | null,
): string | null {
  if (rank == null) return null;
  if (previousRank == null) return `#${rank}`;
  if (previousRank === rank) return `#${rank}`;
  return `#${previousRank} → #${rank}`;
}

// ============================================================================
// JOIN — the QR landing page, /g/[code] (sharp-foxx-api src/modules/join).
//
// A printed QR carries a 6-character code that resolves to ONE GAME and ONE
// SCHOOL. getJoinLanding is called while the page renders ON THE SERVER, so it
// takes no token and touches no browser API.
//
// The result is a union, not a throw: "no such code", "withdrawn" and "could not
// reach the API" are three different things to tell a fan in a gym, and folding
// them into one error page would hide which one happened.
// ============================================================================
// cardWindow on the API (square-bingo.service.ts) -- the same rule card issue
// refuses on, so the page never offers a card the POST would refuse.
// The API's cardWindow (square-bingo.service.ts): pre-tip 'open', or 'halftime-open'
// from the halftime box until the second half starts; 'closed' after that.
export type JoinCardWindow = 'open' | 'halftime-open' | 'waiting-for-half' | 'closed' | 'unavailable' | 'start-time-tba' | 'not-scheduled';

export interface JoinLanding {
  code: string;
  school: { id: string; name: string };
  event: {
    id: string;
    scheduledAt: string;
    startTimeTba: boolean;
    status: EventListItem['status'];
    home: { name: string; color: string | null };
    away: { name: string; color: string | null };
    homeScore: number | null;
    awayScore: number | null;
  };
  cards: { window: JoinCardWindow };
  gameLabel?: GameLabel;
  day?: true;               // a sign for the day's two games: `event` is the one on now or next
  ageGate: AgeAttestationTerms;
  // The terms version the fan accepts and the page that holds the text
  // (sharp-foxx-api src/common/terms.ts). A draft until counsel supplies it.
  terms: { version: string; path: string };
  tracked?: true;   // tracked links are on: count this scan (track-beacon.tsx)
  invites?: true;   // members can invite friends (FOUNDING_FANS_ENABLED)
}

export type JoinLandingResult =
  | { kind: 'ok'; landing: JoinLanding }
  | { kind: 'not-found' }
  | { kind: 'withdrawn' }
  // JOIN_ENABLED is off on this API (503 JOIN_DISABLED): not open yet. Distinct from
  // "can't reach us" -- the API answered, and said exactly this.
  | { kind: 'disabled' }
  | { kind: 'unreachable'; status: number | null };

export async function getJoinLanding(code: string): Promise<JoinLandingResult> {
  let res: Response;
  try {
    // no-store: the window (open / tipped) and the score change by the minute.
    res = await fetch(`${BASE}/join/codes/${encodeURIComponent(code)}`, { cache: 'no-store' });
  } catch {
    return { kind: 'unreachable', status: null };
  }
  if (res.status === 404) return { kind: 'not-found' };
  if (res.status === 410) return { kind: 'withdrawn' };
  if (res.status === 503) {
    const body = await res.json().catch(() => null);
    if ((body as { code?: string } | null)?.code === 'JOIN_DISABLED') return { kind: 'disabled' };
  }
  if (!res.ok) return { kind: 'unreachable', status: res.status };
  return { kind: 'ok', landing: (await res.json()) as JoinLanding };
}

// ---- POST /join/start: the door (step 3) ----
//
// A NEW email comes back signed in (a 12-hour token: card first). An EXISTING
// email comes back needsCode with NO token -- the code sent to that address is the
// only way in (sharp-foxx-api join.service.ts: "an existing email never receives a
// token without the code").
export interface JoinStartInput {
  joinCode: string;
  email: string;
  ageGate: AgeGateAnswer;
  termsAccepted: true;
  termsVersion: string;
  marketingConsent: boolean;
  deviceId?: string;
  sourceCode?: string;
  inviteCode?: string;
}
export type JoinStartResult =
  | (LoginResponse & { status: 'joined'; needsCode: false; emailVerified: false; eventId: string; codeSent: boolean })
  | { status: 'code-sent'; needsCode: true; eventId: string; codeSent: boolean };

// The terms changed between render and submit: the page re-reads them.
export class TermsStaleError extends Error {
  constructor(message: string) { super(message); this.name = 'TermsStaleError'; }
}

// 429 from the code sender: which limit, and when to try again.
export class CodeRateLimitedError extends Error {
  reason: 'cooldown' | 'email-window' | 'device';
  retryAfterSeconds: number;
  constructor(body: { reason: CodeRateLimitedError['reason']; retryAfterSeconds: number; message?: string }) {
    super(body.message ?? 'Please wait a moment and try again.');
    this.name = 'CodeRateLimitedError';
    this.reason = body.reason;
    this.retryAfterSeconds = body.retryAfterSeconds;
  }
}
// 400 from verify: wrong (with tries left), expired, locked, or no active code.
export class CodeInvalidError extends Error {
  reason: 'wrong' | 'expired' | 'locked' | 'no-code';
  attemptsLeft: number;
  constructor(body: { reason: CodeInvalidError['reason']; attemptsLeft?: number; message?: string }) {
    super(body.message ?? 'That code didn’t work.');
    this.name = 'CodeInvalidError';
    this.reason = body.reason;
    this.attemptsLeft = body.attemptsLeft ?? 0;
  }
}

async function joinPost<T>(path: string, input: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (res.ok) return res.json();
  if (res.status === 400 || res.status === 429) {
    const body = await res.json().catch(() => null);
    const code = (body as { code?: string } | null)?.code;
    if (code === AGE_GATE_ERROR_CODE && body.attestation) throw new AgeAttestationRequiredError(body.attestation, messageFrom(body, 'Please confirm again.'));
    if (code === 'TERMS_VERSION_STALE') throw new TermsStaleError(messageFrom(body, 'The terms have changed.'));
    if (code === 'CODE_RATE_LIMITED') throw new CodeRateLimitedError(body);
    if (code === 'CODE_INVALID') throw new CodeInvalidError(body);
    throw new Error(`${res.status} ${messageFrom(body, res.statusText)}`);
  }
  throw await toError(res);
}

// POST /join/verify: the 6-digit code. Right -> signed in (12 hours) as the account
// that address belongs to. The ONLY way an existing address gets a token.
export type JoinVerifyResult = LoginResponse & { emailVerified: true };
export const verifyJoin = (email: string, code: string) => joinPost<JoinVerifyResult>('/join/verify', { email, code });

// POST /join/resend: a new code (the old one stops working), within the limits.
export const resendJoinCode = (email: string, joinCode: string, deviceId?: string) =>
  joinPost<{ codeSent: boolean }>('/join/resend', { email, joinCode, deviceId });

export async function startJoin(input: JoinStartInput): Promise<JoinStartResult> {
  return joinPost<JoinStartResult>('/join/start', input);
}

// ---- The confirm-your-email reminder (step 5), for a SIGNED-IN fan ----
// (Read through getEventWithVerification; there is no separate reminder poll.)
//
// About the caller's OWN address: the API takes it from the account, never from
// the request. showReminder is the API's rule (unverified, and the halftime cutoff
// -- Cy decides -- not known to have passed); the page renders it, never re-derives
// it. After the cutoff the answer is false and the page shows NOTHING.
export interface MyVerification {
  emailVerified: boolean;
  maskedEmail: string;
  cutoff: { rule: 'halftime'; state: 'before' | 'passed' | 'unknown' | 'no-game' };
  showReminder: boolean;
}
export const sendMyCode = (token: string, deviceId?: string) =>
  authPost<{ codeSent: boolean; alreadyVerified: boolean }>('/join/me/code', token, { deviceId });
export const verifyMyCode = (token: string, code: string) =>
  authPost<{ emailVerified: true }>('/join/me/verify', token, { code });

// ---- The printable QR sign (staff) ----
//
// GET /join/codes/:code/artwork. svg is print-ready (sized in mm, black on white,
// the human-readable URL printed under the code) and built by the API, which escapes
// every name in it. 403 when the caller may not print this game's codes; 410 for a
// revoked code (a dead code is never printed); 503 when the API has no FRONTEND_URL.
export interface JoinArtwork {
  code: string; url: string; displayUrl: string; school: string; matchup: string; when: string;
  filename: string; svg: string;
}
export const getJoinArtwork = (token: string, code: string) =>
  authGet<JoinArtwork>(`/join/codes/${encodeURIComponent(code)}/artwork`, token);

// ---------------------------------------------------------------------------
// SQUARE BINGO "JUST HAPPENED" FEED -- GET /arena/square-bingo/feed (public, no
// token). The latest recorded outcome per card where it is a win, non-demo games,
// within ?hours=. Anonymous by construction on the server: no display name, user
// id or card id is in the payload, so none can leak here.
//
// THREE STATES, KEPT APART:
//   'missing'  the endpoint answered 404. Expected until the API that serves it is
//              deployed (it is not in production before 2026-12-18). Means "no
//              activity", not a failure: the caller renders nothing.
//   'items'    the list (possibly empty).
//   thrown     anything else -- a 5xx, a network failure, a malformed body. The
//              caller still renders nothing, but logs it: a broken feed must not
//              look the same as a quiet night to whoever is debugging it.
export interface BingoFeedItem {
  eventId: string;
  home: string;
  away: string;
  patterns: string[];
  lines: number;
  recordedAt: string;
  corrected: boolean;
  text: string;
}
export type BingoFeedResult = { kind: 'missing' } | { kind: 'items'; items: BingoFeedItem[] };

export async function getBingoFeed(hours = 24): Promise<BingoFeedResult> {
  const res = await fetch(`${BASE}/arena/square-bingo/feed?hours=${hours}`);
  if (res.status === 404) return { kind: 'missing' };
  if (!res.ok) throw await toError(res);
  const body: unknown = await res.json();
  const items = (body as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) throw new Error('square bingo feed: response has no items array');
  return { kind: 'items', items: items as BingoFeedItem[] };
}

// PUBLIC SCHOOL LOOKUP -- GET /school-lookup?q= (public, no token), for the home
// page's "Find your school" box. One item per school (never a team row with no
// school), its basketball teams, and each team's next game with whether it offers
// a Square Bingo card right now (the API's cardWindow, so the button never 409s).
// NOT DEPLOYED YET: the spec is with the API owner. THE SAME THREE STATES AS THE
// FEED ABOVE: 'missing' on 404 (the box stays hidden), 'items', or thrown. A 429
// comes back as 'limited' so the box can say so plainly.
export interface SchoolLookupGame {
  eventId: string;
  scheduledAt: string;
  startTimeTba: boolean;
  status: 'scheduled' | 'live';
  home: string;
  away: string;
  neutralSite: boolean;
  bingo: 'open' | 'halftime-open' | null;
}
export interface SchoolLookupTeam {
  teamId: string;
  gender: 'mens' | 'womens';
  nextGame: SchoolLookupGame | null;
  listed?: true;            // a women's team whose games we do list
}
export interface SchoolLookupItem {
  id: string;
  name: string;
  city: string | null;
  stateCode: string | null;
  teams: SchoolLookupTeam[];
}
export type SchoolLookupResult =
  | { kind: 'missing' }
  | { kind: 'limited' }
  | { kind: 'items'; items: SchoolLookupItem[] };

// WHAT IS OPEN TODAY -- GET /arena/open-today (public, no token). One yes/no per game -- can a fan act on it
// right now -- plus the id of the contest to send Pick'em and Score Squares straight to
// (squares: the open board that closes soonest). No counts, no fan data. 'missing' on
// 404, so the home and Play pages hide what they would have shown. A body without all
// five flags the pages read is an error, never a guess. trail is still sent by the API
// for older builds of this page and is not read any more.
export interface OpenToday {
  pickem: boolean;
  oracle: boolean;
  squares: boolean;
  predictions: boolean;
  bingo: boolean;            // number-draw Bingo, shown to fans as Nightly Draw
  pickemContestId: string | null;
  squaresContestId: string | null;
  // Each game's state, times and prices (open-today.service.ts, 2026-12-28). null from
  // an API without them, or when they don't parse: the cards then show only open games,
  // with no times or prices, never a guess.
  games: OpenTodayGames | null;
  squareBingo: { winPoints: number; dailyPaidCards: number } | null;
  // A new fan's starting points (the wallet's default balance, API 2026-12-30). null when unknown.
  newFanPoints?: number | null;
  // Bureau Clash's live week (API 2026-12-30), null between weeks: Play shows Clash in "Play now" while set.
  clashWeek?: { weekNo: number; endsAt: string } | null;
  // Call Your Shot (API 2026-12-31): null while CALL_YOUR_SHOT_ENABLED is off, and every sign of the game goes with it.
  callYourShot?: ShotPromo | null;
  // Weekly Survivor (API 2026-12-31): null while SURVIVOR_WEEKLY_ENABLED is off, and every sign of it goes with it.
  survivor?: SurvivorPromo | null;
  // The Playoff Bracket Challenge (2027-01-01): ONLY while a bracket takes picks. Absent otherwise.
  playoffBracket?: PlayoffBracketPromo | null;
  // The Founding Fan Challenge (API 2027-01-01): null while its switch is off, or nothing is on or coming.
  challenge?: ChallengePromo | null;
}
// 'hidden' is a fault (the game exists but can't work right now): show nothing for it.
// nextOpensAt is null when the code doesn't know: say "Check back soon".
export type OpenGameState = 'open' | 'closed' | 'hidden';
export interface OpenGameTimes { state: OpenGameState; closesAt: string | null; nextOpensAt: string | null }
export interface OpenTodayGames {
  predictions: OpenGameTimes & { stake: { min: number; max: number } | null };
  squares: OpenGameTimes & { squareCost: number; finalPayout: number | null; game: { away: string; home: string; scheduledAt: string } | null;
    openBoards?: number;   // boards open now (2026-12-29); `game` is the one closing soonest
    anyGame?: boolean };   // 2026-12-30: any game today or tomorrow takes a square, not only `game`
  // places, linePoints, blackoutPoints, winPoints (API 2026-12-30): the real points each pays.
  pickem: OpenGameTimes & { gameCount: number | null; places?: { first: number; second: number; third: number } | null };
  bingo: OpenGameTimes & { extraCardCost: number | null; linePoints?: number | null; blackoutPoints?: number | null };
  oracle: OpenGameTimes & { winPoints?: number | null };
}
export type OpenTodayResult = { kind: 'missing' } | { kind: 'ok'; open: OpenToday };

const OPEN_TODAY_FLAGS = ['pickem', 'oracle', 'squares', 'predictions', 'bingo'] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// An id only counts beside its flag: a contest id on a game that is not open is dropped.
function openTodayId(flag: boolean, v: unknown): string | null {
  return flag && typeof v === 'string' && UUID_RE.test(v) ? v : null;
}

const isState = (v: unknown): v is OpenGameState => v === 'open' || v === 'closed' || v === 'hidden';
const isIsoOrNull = (v: unknown) => v === null || (typeof v === 'string' && !Number.isNaN(Date.parse(v)));
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numOrNull = (v: unknown): number | null => (isNum(v) ? v : null);
function gameTimes(v: unknown): OpenGameTimes | null {
  const g = v as Record<string, unknown> | null;
  if (!g || !isState(g.state) || !isIsoOrNull(g.closesAt ?? null) || !isIsoOrNull(g.nextOpensAt ?? null)) return null;
  return { state: g.state, closesAt: (g.closesAt as string | null) ?? null, nextOpensAt: (g.nextOpensAt as string | null) ?? null };
}
function parseOpenTodayGames(v: unknown): OpenTodayGames | null {
  const g = v as Record<string, Record<string, unknown>> | null;
  if (!g) return null;
  const [p, sq, pk, b, o] = (['predictions', 'squares', 'pickem', 'bingo', 'oracle'] as const).map((k) => gameTimes(g[k]));
  if (!p || !sq || !pk || !b || !o) return null;
  const stake = g.predictions.stake as { min?: unknown; max?: unknown } | null;
  const game = g.squares.game as { away?: unknown; home?: unknown; scheduledAt?: unknown } | null;
  if (!isNum(g.squares.squareCost)) return null;
  return {
    predictions: { ...p, stake: stake && isNum(stake.min) && isNum(stake.max) ? { min: stake.min, max: stake.max } : null },
    squares: { ...sq, squareCost: g.squares.squareCost, finalPayout: numOrNull(g.squares.finalPayout),
      game: game && typeof game.away === 'string' && typeof game.home === 'string' && typeof game.scheduledAt === 'string'
        ? { away: game.away, home: game.home, scheduledAt: game.scheduledAt } : null,
      openBoards: numOrNull(g.squares.openBoards) ?? undefined,
      anyGame: g.squares.anyGame === true },
    pickem: { ...pk, gameCount: numOrNull(g.pickem.gameCount), places: (() => {
      const pl = g.pickem.places as { first?: unknown; second?: unknown; third?: unknown } | null;
      return pl && isNum(pl.first) && isNum(pl.second) && isNum(pl.third) ? { first: pl.first, second: pl.second, third: pl.third } : null;
    })() },
    bingo: { ...b, extraCardCost: numOrNull(g.bingo.extraCardCost), linePoints: numOrNull(g.bingo.linePoints), blackoutPoints: numOrNull(g.bingo.blackoutPoints) },
    oracle: { ...o, winPoints: numOrNull(g.oracle.winPoints) },
  };
}

// fresh: past the browser's one-minute copy, when asking again.
export async function getOpenToday(fresh = false): Promise<OpenTodayResult> {
  const res = await fetch(`${BASE}/arena/open-today`, fresh ? { cache: 'no-store' } : undefined);
  if (res.status === 404) return { kind: 'missing' };
  if (!res.ok) throw await toError(res);
  const b = (await res.json()) as Record<string, unknown> | null;
  if (!b || OPEN_TODAY_FLAGS.some((k) => typeof b[k] !== 'boolean')) {
    throw new Error('open today: unexpected response');
  }
  const flag = (k: (typeof OPEN_TODAY_FLAGS)[number]) => b[k] as boolean;
  return {
    kind: 'ok',
    open: {
      pickem: flag('pickem'), oracle: flag('oracle'), squares: flag('squares'),
      predictions: flag('predictions'), bingo: flag('bingo'),
      pickemContestId: openTodayId(flag('pickem'), b.pickemContestId),
      squaresContestId: openTodayId(flag('squares'), b.squaresContestId),
      games: parseOpenTodayGames(b.games),
      newFanPoints: numOrNull(b.newFanPoints),
      clashWeek: (() => {
        const c = b.clashWeek as { weekNo?: unknown; endsAt?: unknown } | null;
        return c && isNum(c.weekNo) && typeof c.endsAt === 'string' && !Number.isNaN(Date.parse(c.endsAt)) ? { weekNo: c.weekNo, endsAt: c.endsAt } : null;
      })(),
      callYourShot: (() => {
        const c = b.callYourShot as ShotPromo | null | undefined;
        if (!c || !isNum(c.aDay) || !isNum(c.open) || !Array.isArray(c.shots)) return null;
        return { aDay: c.aDay, open: c.open, pending: c.pending === true, shots: c.shots.filter((x) => x && isNum(x.number) && isNum(x.points) && isNum(x.hits) && !Number.isNaN(Date.parse(x.at)) && Array.isArray(x.values) && x.values.length > 0 && x.values.every(isNum) && typeof x.words === 'string') };
      })(),
      survivor: (() => {
        const s = b.survivor as SurvivorPromo | null | undefined;
        if (!s || !['open', 'playing', 'between'].includes(s.state) || !isNum(s.points) || !isIsoOrNull(s.entryClosesAt ?? null)) return null;
        const n = s.nextStart;
        return { state: s.state, points: s.points, week: numOrNull(s.week), stillIn: numOrNull(s.stillIn), entryClosesAt: s.entryClosesAt ?? null,
          nextStart: n && /^\d{4}-\d\d-\d\d$/.test(n.date) ? { date: n.date, sure: n.sure === true } : null };
      })(),
      playoffBracket: (() => {
        const p = b.playoffBracket as PlayoffBracketPromo | null | undefined;
        const a = p?.awards as Partial<NflBracketAwards> | undefined; const amount = (v: unknown) => (isNum(v) ? v : 0);
        if (!p || typeof p.contestId !== 'string' || (p.kind !== 'main' && p.kind !== 'second') || typeof p.title !== 'string'
          || !isNum(p.entries) || !isNum(p.games) || !isIsoOrNull(p.closesAt ?? null)) return null;
        return { contestId: p.contestId, kind: p.kind, title: p.title, closesAt: p.closesAt ?? null, entries: p.entries, games: p.games,
          awards: { places: (Array.isArray(a?.places) ? a.places : []).filter(isNum), topPercent: amount(a?.topPercent), topPoints: amount(a?.topPoints), bestPoints: amount(a?.bestPoints), payScore: a?.payScore === true } };
      })(),
      challenge: (() => {
        const c = b.challenge as ChallengePromo | null | undefined;
        return c && (c.state === 'before' || c.state === 'on') && typeof c.startsOn === 'string' && typeof c.endsOn === 'string' ? { state: c.state, startsOn: c.startsOn, endsOn: c.endsOn, week: numOrNull(c.week) } : null;
      })(),
      squareBingo: (() => {
        const sb = b.squareBingo as { winPoints?: unknown; dailyPaidCards?: unknown } | null;
        return sb && isNum(sb.winPoints) && isNum(sb.dailyPaidCards) ? { winPoints: sb.winPoints, dailyPaidCards: sb.dailyPaidCards } : null;
      })(),
    },
  };
}

// ---- GET /arena/today/mine (2026-12-29) -- THE SIGNED-IN FAN'S CHECKLIST FOR TODAY ----
// today-checklist.service.ts in the API. The token's own fan only: the route takes no
// user id. One bar per game the API did not hide, in the Play page's order. `counts`
// says whether the game is in "N of M played": only games open to the fan today are,
// so a broken or never-opened game cannot stop them finishing. "Today" is the ET day.
export type ChecklistKey = 'squareBingo' | 'callYourShot' | 'predictions' | 'squares' | 'pickem' | 'bingo' | 'oracle' | 'survivor' | 'playoffBracket';
export interface ChecklistGame {
  key: ChecklistKey;
  status: 'played' | 'open' | 'closed';
  // closed only, and only when the API knows it.
  nextOpensAt: string | null;
  counts: boolean;
  // played only (2026-12-30): the fan's own card / pick (eventId) or board / contest (contestId).
  eventId?: string | null;
  contestId?: string | null;
  // callYourShot only: shots left today.
  left?: number;
}
export interface TodayChecklist { date: string; games: ChecklistGame[]; played: number; total: number }
export const getTodayChecklist = (token: string) => authGet<TodayChecklist>('/arena/today/mine', token);

// ---- GET /events/:id/play (2026-12-29) -- WHAT CAN BE PLAYED ON ONE GAME RIGHT NOW ----
// event-play.service.ts in the API. PUBLIC: signed out, `mine` is null. Signed in,
// `mine` is the caller's own card, Who Wins? pick and squares on this game.
export interface EventPlay {
  eventId: string;
  started: boolean;
  bingo: { window: 'open' | 'halftime-open'; league: SquareBingoLeague } | null;
  // 'halftime' while the first half is on and a second-half card will open at the break; null
  // otherwise, including a Sidearm-only game, which never gets one.
  bingoLater?: 'halftime' | null;
  whoWins: { questionId: string; options: { key: string; label: string }[]; stake: number; closesAt: string | null } | null;
  squares: { contestId: string; squareCost: number | null; finalPayout: number | null; closesAt: string } | null;
  // No board yet, but taking the first square starts one (SQUARES_ANY_GAME_ENABLED).
  squaresStart?: boolean;
  // Not open yet but will be (game day for Who Wins?, the day before for a squares board).
  whoWinsOpensAt?: string | null;
  squaresOpensAt?: string | null;
  mine: { bingoCard: boolean; pick: { questionId?: string; pickKey: string; label: string; stake: number } | null; squares: number; squaresContestId?: string | null } | null;
}
export const getEventPlay = (token: string | null, eventId: string) =>
  authGet<EventPlay>(`/events/${encodeURIComponent(eventId)}/play`, token);

export async function lookupSchools(q: string, signal?: AbortSignal): Promise<SchoolLookupResult> {
  const res = await fetch(`${BASE}/school-lookup?q=${encodeURIComponent(q)}&limit=8`, { signal });
  if (res.status === 404) return { kind: 'missing' };
  if (res.status === 429) return { kind: 'limited' };
  if (!res.ok) throw await toError(res);
  const body: unknown = await res.json();
  const items = (body as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) throw new Error('school lookup: response has no items array');
  return { kind: 'items', items: items as SchoolLookupItem[] };
}

// ============================================================================
// THE STATS SECTION (2026-12-30) -- GET /stats/* in the API (stats-hub.service.ts), behind
// STATS_HUB_ENABLED. Every read is public; Your Stats, player follows and saved
// comparisons need a token. Every figure carries the games it is over.
// ============================================================================
export interface StatsStatDef { key: string; label: string; short: string; plain: string }
export interface StatsSportSummary {
  slug: string; label: string; shortLabel: string; season: string | null; players: number; teams: number;
  tabs: { standings: boolean; leaders: boolean; scores: boolean; teams: boolean; players: boolean; compare: boolean; hotCold: boolean; finder: boolean; rating?: boolean; injuries?: boolean };
  stats: StatsStatDef[];
  // 'football' (NFL, NFL_STATS_ENABLED): the page draws the football tabs. Absent: basketball.
  // 'hockey' (NHL, NHL_STATS_ENABLED): the hockey tabs.
  family?: 'basketball' | 'football' | 'hockey';
  seasonTypes?: NflSeasonType[];   // NFL: 'postseason' once a playoff game is stored
}
// Advanced stats (ADVANCED_STATS_ENABLED): names and one plain line each. null while off.
export type StatsAdvancedKey = 'pace' | 'offensiveRating' | 'defensiveRating' | 'netRating' | 'effectiveFgPct' | 'trueShootingPct' | 'usagePct' | 'reboundPct' | 'turnoverPct';
export interface StatsAdvancedDef { key: StatsAdvancedKey; label: string; short: string; plain: string; for: ('player' | 'team')[]; better: 'higher' | 'lower' }
export interface StatsPlayerAdvanced { games: number; usagePct: number | null; reboundPct: number | null; turnoverPct: number | null; trueShootingPct: number | null; effectiveFgPct: number | null }
export interface StatsTeamAdvanced {
  games: number; paceGames: number; paceBasisMinutes: number;
  pace: number | null; offensiveRating: number | null; defensiveRating: number | null; netRating: number | null;
  effectiveFgPct: number | null; trueShootingPct: number | null; reboundPct: number | null; turnoverPct: number | null;
}
export interface StatsHub { enabled: boolean; sports: StatsSportSummary[]; advanced?: StatsAdvancedDef[] | null; puzzle?: boolean }
export interface StatsSplit { made: number; attempted: number; pct: number | null }
export interface StatsLine {
  games: number;
  perGame: { points: number | null; rebounds: number | null; assists: number | null; steals: number | null; blocks: number | null; threes: number | null; turnovers: number | null; minutes: number | null };
  totals: { points: number; rebounds: number; assists: number; steals: number; blocks: number; threes: number; turnovers: number };
  shooting: { fg: StatsSplit; threes: StatsSplit; ft: StatsSplit; trueShootingPct: number | null; effectiveFgPct: number | null };
  minutesGames: number;
}
export interface StatsRef { id: string; name: string }
// A team's own colors, 6-digit hex without '#'; null when we hold none.
export interface StatsTeamColors { primary: string | null; secondary: string | null }
export type StatsSite = 'home' | 'away' | 'neutral';
export interface StatsPlayerBrief { id: string; name: string; position: string | null; team: (StatsRef & { colors?: StatsTeamColors }) | null }
export interface StatsLeaderBoard { key: string; label: string; unit: 'per game' | '%'; rule: string; plain?: string | null; rows: { player: StatsPlayerBrief; games: number; value: number }[] }
export interface StatsLeaders { season: string | null; minGames: number; boards: StatsLeaderBoard[] }
export interface StatsHotColdRow {
  player: StatsPlayerBrief; seasonGames: number; change: number;
  season: { points: number | null; rebounds: number | null; assists: number | null; fgPct: number | null; minutes: number | null };
  last5: { points: number | null; rebounds: number | null; assists: number | null; fgPct: number | null; minutes: number | null };
}
export interface StatsHotCold { season: string | null; rule: string; eligible: number; hot: StatsHotColdRow[]; cold: StatsHotColdRow[] }
export interface StatsMatchupSide { id: string | null; name: string; record: { wins: number; losses: number; games: number } | null; last10: { wins: number; losses: number; games: number } | null; pointsFor: number | null; pointsAgainst: number | null }
export interface StatsMatchups { day: string; season: string | null; rule: string; games: { eventId: string; scheduledAt: string; startTimeTba: boolean; status: string; home: StatsMatchupSide; away: StatsMatchupSide; combinedWinPct: number | null }[] }
export interface StatsLastNight { day: string; rule: string; games: { eventId: string; margin: number; home: StatsRef & { id: string | null; score: number }; away: StatsRef & { id: string | null; score: number }; topScorer: { id: string; name: string; points: number; rebounds: number; assists: number } | null }[] }
export interface StatsSpotlight {
  day: string; lastNight: boolean; eventId: string;
  player: { id: string; name: string; position: string | null };
  team: StatsRef & { colors: StatsTeamColors };
  opponent: string; site: StatsSite; result: string;
  line: { points: number; rebounds: number; assists: number; steals: number; blocks: number; threes: number; fgm: number; fga: number; minutes: number | null };
  rule: string;
}
export interface StatsOverview {
  sport: { slug: string; label: string };
  spotlight?: StatsSpotlight | null;
  leaders: StatsLeaders; hot: StatsHotColdRow[]; cold: StatsHotColdRow[]; hotColdRule: string;
  matchups: StatsMatchups; lastNight: StatsLastNight;
}
export interface StatsPlayerRow extends StatsPlayerBrief { conference: StatsRef | null; season: StatsLine; advanced?: StatsPlayerAdvanced | null }
export interface StatsPlayers { season: string | null; total: number; offset: number; rows: StatsPlayerRow[]; filters: { teams: StatsRef[]; conferences: StatsRef[]; mostGames: number } }
export interface StatsWL { wins: number; losses: number }
export interface StatsTeamRow {
  id: string; name: string; conference: StatsRef | null; colors?: StatsTeamColors;
  record: StatsWL & { games: number }; home: StatsWL; away: StatsWL; neutral: StatsWL; last10: StatsWL & { games: number };
  scoring: { games: number; pointsFor: number | null; pointsAgainst: number | null; margin: number | null };
  box: { games: number; fg: StatsSplit; threes: StatsSplit; ft: StatsSplit; reboundsPerGame: number | null; offensiveReboundsPerGame: number | null; turnoversPerGame: number | null; opponentFg: StatsSplit; opponentReboundsPerGame: number | null; opponentTurnoversPerGame: number | null };
  advanced?: StatsTeamAdvanced | null;
}
// seasonRecord: the provider's W-L, what fan pages show as the record (2026-12-30 follow-up);
// `record` on a row is the finals we hold, which the per-game figures are over.
export interface StatsTeams { season: string | null; recordsAsOf: string | null; teams: (StatsTeamRow & { seasonRecord: StatsWL | null })[] }
export interface StatsFinderRow {
  eventId: string; date: string; player: StatsRef; team: StatsRef; opponent: string; site: 'home' | 'away' | 'neutral'; result: string | null;
  line: { points: number; rebounds: number; assists: number; steals: number; blocks: number; threes: number; minutes: number | null };
}
export interface StatsFinder { label: string; season: string | null; total: number; offset: number; rows: StatsFinderRow[] }
export interface StatsPlayerSide {
  player: StatsPlayerBrief; sport: { slug: string; label: string }; season: string | null; colors?: StatsTeamColors;
  advanced?: StatsPlayerAdvanced | null;
  splits: { season: StatsLine; last5: StatsLine; last10: StatsLine; home: StatsLine; away: StatsLine; neutral: StatsLine };
}
export interface StatsComparePlayers { a: StatsPlayerSide; b: StatsPlayerSide; crossLeague: boolean; crossLeagueNote: string | null }
export interface StatsTeamSide { team: StatsRef; sport: { slug: string; label: string }; season: string | null; facts: StatsTeamRow | null; seasonRecord?: StatsWL | null }
export interface StatsCompareTeams {
  a: StatsTeamSide; b: StatsTeamSide; crossLeague: boolean; crossLeagueNote: string | null; meetingsNote: string;
  meetings: { eventId: string; date: string; site: 'neutral' | 'a-home' | 'b-home'; aScore: number; bScore: number; winner: 'a' | 'b' | null; seasonType: string }[];
}
export interface StatsNextGame { eventId: string; scheduledAt: string; startTimeTba: boolean; status: string; home: boolean; site?: StatsSite; opponent: string }
export interface StatsMine {
  players: { id: string; name: string; sport: { slug: string; label: string } | null; team: StatsRef | null;
    season: { games: number; points: number | null; rebounds: number | null; assists: number | null } | null;
    lastGame: { eventId: string; date: string; opponent: string; site?: StatsSite; points: number; rebounds: number; assists: number; minutes: number | null } | null;
    tonight: StatsNextGame | null; form: 'hot' | 'cold' | 'steady' | null; formChange: number | null;
    // An NFL player (NFL_STATS_ENABLED): season main numbers and the last game's line.
    football?: { sport: { slug: string; label: string }; team: NflTeamBrief | null; games: number; main: { label: string; numbers: NflNumber[] } | null;
      lastGame: { eventId: string | null; date: string; weekLabel: string; opponent: string; home: boolean; result: string; line: string } | null; injury: string | null } | null;
    // An NHL player (NHL_STATS_ENABLED, 2026-12-30): the same, from the hockey box scores.
    hockey?: { sport: { slug: string; label: string }; team: NhlTeamBrief | null; games: number; main: { label: string; numbers: NflNumber[] } | null;
      lastGame: { eventId: string | null; date: string; dateLabel: string; opponent: string; home: boolean; result: string; line: string } | null; injury: string | null } | null }[];
  teams: { id: string; name: string; lastGame: { eventId: string; date: string; opponent: string; site?: StatsSite; result: string } | null; tonight: StatsNextGame | null }[];
  comparisons: { id: string; kind: 'players' | 'teams'; sport?: string | null; a: StatsRef; b: StatsRef; savedAt: string }[];
  formRule: string;
}

const qs = (o: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};
const sp = (slug: string) => encodeURIComponent(slug);
export const getStatsHub = () => authGet<StatsHub>('/stats/hub', null);
export const getStatsOverview = (sport: string) => authGet<StatsOverview>(`/stats/${sp(sport)}`, null);
export const getStatsLeaders = (sport: string) => authGet<StatsLeaders>(`/stats/${sp(sport)}/leaders`, null);
export const getStatsHotCold = (sport: string) => authGet<StatsHotCold>(`/stats/${sp(sport)}/hot-cold`, null);
export const getStatsMatchups = (sport: string) => authGet<StatsMatchups>(`/stats/${sp(sport)}/matchups`, null);
export const getStatsTeams = (sport: string) => authGet<StatsTeams>(`/stats/${sp(sport)}/teams`, null);
export const getStatsPlayers = (sport: string, f: { team?: string; conference?: string; minGames?: number; sort?: string; dir?: 'asc' | 'desc'; q?: string; limit?: number; offset?: number }) =>
  authGet<StatsPlayers>(`/stats/${sp(sport)}/players${qs(f)}`, null);
export const getStatsFinder = (sport: string, f: { stat: string; min?: number; season?: 'current' | 'all'; limit?: number; offset?: number }) =>
  authGet<StatsFinder>(`/stats/${sp(sport)}/finder${qs(f)}`, null);
export interface StatsPlayerAdvancedView { sport: { slug: string; label: string }; season: string | null; games: number; advanced: StatsPlayerAdvanced | null; defs: StatsAdvancedDef[] }
export const getStatsPlayerAdvanced = (id: string) => authGet<StatsPlayerAdvancedView>(`/stats/players/${encodeURIComponent(id)}/advanced`, null);
export interface StatsRatingRow { rank: number; id: string; name: string; colors: StatsTeamColors; conference: StatsRef | null; rating: number; games: number; record: StatsWL & { games: number }; seasonRecord: StatsWL | null;
  // Why the record (the provider's) and games rated (ours) differ, or null when they agree (2026-12-31).
  recordNote: string | null }
export interface StatsRating { season: string | null; homeEdge: number | null; games: number; method: { plain: string; detail: string; tested: string }; teams: StatsRatingRow[] }
export const getStatsRating = (sport: string) => authGet<StatsRating>(`/stats/${encodeURIComponent(sport)}/rating`, null);
export interface StatsStandingsProRow {
  team: { id: string | null; name: string; colors: StatsTeamColors }; conference: string | null; division: string | null;
  wins: number; losses: number; pct: number | null; gamesBack: number | null;
  conferenceRecord: StatsWL | null; home: StatsWL | null; away: StatsWL | null; last10: StatsWL | null; streak: string | null; rank: number | null;
}
// College standings (2026-12-30 follow-up): the provider's season records, overall and in
// conference; null when the provider has none for the team.
export interface StatsStandingsCollegeRow {
  team: { id: string; name: string; colors: StatsTeamColors }; conference: StatsRef | null;
  record: StatsWL | null; conferenceRecord: StatsWL | null;
}
export type StatsStandings =
  | { sport: string; season: string | null; source: 'provider'; fetchedAt?: string; note: string; groups: { name: string; rows: StatsStandingsProRow[] }[] }
  | { sport: string; season: string | null; source: 'ours'; fetchedAt: string | null; note: string; teams: number; withRecord: number; groups: { id: string | null; name: string; rows: StatsStandingsCollegeRow[] }[] }
  | { sport: string; season: string | null; source: 'none'; note: string; groups: [] };
export const getStatsStandings = (sport: string) => authGet<StatsStandings>(`/stats/${encodeURIComponent(sport)}/standings`, null);
export type StatsStoryKind = 'recap' | 'performance' | 'upset' | 'streak' | 'injury' | 'line-move';
export interface StatsStory {
  id: string; kind: StatsStoryKind; sport: { slug: string; label: string }; at: string;
  headline: string; body: string; links: { label: string; href: string }[];
  teamIds: string[]; playerIds: string[]; eventId: string | null; source: string;
  streak?: 'won' | 'lost';
}
export interface StatsNews { stories: StatsStory[]; rule: string }
export const getStatsNews = (f: { sport?: string; team?: string; player?: string; limit?: number }) => authGet<StatsNews>(`/stats/news${qs(f)}`, null);
export interface StatsPuzzleClue { n: number; label: string; text: string }
export type StatsPuzzleToday =
  | { day: string; number: number; available: true; maxGuesses: number; clues: StatsPuzzleClue[]; rule: string; sport?: 'nba' | 'nfl' | 'nhl' }
  | { day: string; number: number; available: false; note: string };
export interface StatsPuzzleResult {
  day: string; number: number; solved: boolean; guessesUsed: number; over: boolean;
  results: { playerId: string; correct: boolean }[]; clues: StatsPuzzleClue[];
  answer: { id: string; name: string; team: StatsRef | null; position: string | null } | null; share: string | null;
}
export const getStatsPuzzleToday = () => authGet<StatsPuzzleToday>('/stats/puzzle/today', null);

// ---- NFL (2026-12-30, NFL_STATS_ENABLED and STATS_HUB_ENABLED) -----------------------------
// Season totals from the game box scores (regular season); records from the provider's
// standings; injuries with the time of the last update (none shown once it is 12 hours old).
export type NflSeasonType = 'regular' | 'postseason';
export interface NflTeamBrief { id: string; name: string; colors: StatsTeamColors }
export interface NflPlayerBrief { id: string; name: string; position: string | null; team: NflTeamBrief | null }
export interface NflCol { key: string; label: string; short: string; plain?: string; digits?: number }
export interface NflBoard { key: string; label: string; group: string; digits: number; plain: string | null; rule: string; rows: { player: NflPlayerBrief; games: number; value: number }[] }
export interface NflLeaders { season: string | null; seasonType?: NflSeasonType; note: string; boards: NflBoard[] }
export interface NflOverview { sport: { slug: string; label: string }; family: 'football'; leaders: NflLeaders }
export interface NflPlayers {
  season: string | null; seasonType?: NflSeasonType; group: string; groups: { key: string; label: string }[]; columns: NflCol[]; sort: string; dir: 'asc' | 'desc';
  qualifiedOnly: boolean; qualifyRule: string | null; total: number; offset: number;
  rows: { player: NflPlayerBrief; games: number; values: Record<string, number | null> }[]; teams: NflTeamBrief[];
}
export interface NflTeams {
  season: string | null; seasonType?: NflSeasonType; columns: NflCol[]; recordsAsOf: string | null; recordsNote?: string;
  rows: { team: NflTeamBrief; games: number; record: { wins: number; losses: number; ties: number } | null; possessionPerGame: number | null; values: Record<string, number | null> }[];
}
export interface NflStandingRow {
  team: NflTeamBrief | null; wins: number; losses: number; ties: number; pct: number | null; pointsFor: number; pointsAgainst: number; diff: number;
  home: string; away: string; division: string; conference: string; streak: string | null; divisionRank: number | null; clinched: string | null;
}
export interface NflStandings { season: string | null; asOf: string | null; note: string; conferences: { name: string; divisions: { name: string; rows: NflStandingRow[] }[] }[] }
export interface NflInjuryRow {
  player: NflPlayerBrief; status: string; bodyPart: string | null; practice: string | null; rosterStatus: string | null;
  injuredSince: string | null; statusSince: string | null;
}
export interface NflInjuries { available: boolean; updatedAt: string | null; note: string; teams: { team: NflTeamBrief | null; players: NflInjuryRow[] }[] }
export interface NflPlayerView {
  player: NflPlayerBrief; season: string | null; games: number; note: string;
  groups: { key: string; label: string; columns: NflCol[]; values: Record<string, number | null> }[];
  log: {
    seasonType: NflSeasonType; week: number; weekLabel: string; day: string; home: boolean; opponent: NflTeamBrief | null; eventId: string | null; result: 'W' | 'L' | 'T'; score: string; played: boolean; started: boolean;
    line: Record<string, number | null>;
  }[];
  injury: (NflInjuryRow & { updatedAt: string }) | null;
  main: { group: string; label: string; numbers: NflNumber[] } | null;
  postseason: { games: number; groups: { key: string; label: string; columns: NflCol[]; values: Record<string, number | null> }[] } | null;
}
export interface NflNumber { key: string; short: string; label: string; digits: number; value: number | null }
export interface NflResult { seasonType: NflSeasonType; week: number; weekLabel: string; day: string; home: boolean; opponent: NflTeamBrief | null; eventId: string | null; result: 'W' | 'L' | 'T'; score: string }
export interface NflTeamView {
  team: NflTeamBrief; season: string;
  record: { wins: number; losses: number; ties: number } | null;
  standing: { conference: string; division: string; divisionRank: number | null; pointsFor: number; pointsAgainst: number; streak: string | null; clinched: string | null } | null;
  recordNote: string; playoffRecord: { wins: number; losses: number } | null;
  last5: NflResult[]; results: { regular: NflResult[]; postseason: NflResult[] };
  upcoming: { eventId: string; scheduledAt: string; startTimeTba: boolean; status: string; home: boolean; neutral: boolean; opponent: NflTeamBrief | null }[];
  perGame: { games: number; columns: NflCol[]; values: Record<string, number | null> } | null;
  leaders: { key: string; label: string; digits: number; value: number; games: number; player: NflPlayerBrief }[];
  injuries: { available: boolean; updatedAt: string | null; note: string; players: NflInjuryRow[] };
  note: string;
}
export interface NflComparePlayersView {
  season: string | null; seasonType: NflSeasonType; open: string | null; lowerIsBetter: string[]; note: string;
  groups: { key: string; label: string; columns: NflCol[]; both: boolean }[];
  a: NflCompareSide; b: NflCompareSide;
}
export interface NflCompareSide { player: NflPlayerBrief; games: number; has: string[]; main: string | null; values: Record<string, Record<string, number | null>> }
export interface NflCompareTeamsView {
  season: string | null; seasonType: NflSeasonType; columns: NflCol[]; lowerIsBetter: string[]; note: string;
  a: NflTeams['rows'][number]; b: NflTeams['rows'][number];
}
export const getNflOverview = () => authGet<NflOverview>('/stats/nfl', null);
export const getNflLeaders = (seasonType?: NflSeasonType) => authGet<NflLeaders>(`/stats/nfl/leaders${qs({ seasonType })}`, null);
export const getNflPlayers = (f: { seasonType?: NflSeasonType; group?: string; team?: string; q?: string; sort?: string; dir?: 'asc' | 'desc'; qualified?: 'true' | 'false'; offset?: number; limit?: number }) =>
  authGet<NflPlayers>(`/stats/nfl/players${qs(f)}`, null);
export const getNflPlayer = (id: string) => authGet<NflPlayerView>(`/stats/nfl/players/${encodeURIComponent(id)}`, null);
export const getNflTeams = (seasonType?: NflSeasonType) => authGet<NflTeams>(`/stats/nfl/teams${qs({ seasonType })}`, null);
export const getNflTeam = (id: string) => authGet<NflTeamView>(`/stats/nfl/teams/${encodeURIComponent(id)}`, null);
export const getNflComparePlayers = (a: string, b: string, seasonType?: NflSeasonType) => authGet<NflComparePlayersView>(`/stats/nfl/compare/players${qs({ a, b, seasonType })}`, null);
export const getNflCompareTeams = (a: string, b: string, seasonType?: NflSeasonType) => authGet<NflCompareTeamsView>(`/stats/nfl/compare/teams${qs({ a, b, seasonType })}`, null);
export const getNflStandings = () => authGet<NflStandings>('/stats/nfl/standings', null);
export const getNflInjuries = (team?: string) => authGet<NflInjuries>(`/stats/nfl/injuries${qs({ team })}`, null);

// ---- NHL (NHL_STATS_ENABLED, nhl-stats.service.ts) ----------------------------------------
// The same Stats pages as the NFL, for hockey: skaters and goalies, W-L-OTL records with
// points. Mirrors the API's shapes.
export type NhlSeasonType = 'regular' | 'postseason';
export type NhlTeamBrief = NflTeamBrief;
export type NhlPlayerBrief = NflPlayerBrief;
// `time`: seconds, shown m:ss. `lowFirst`: lower is better (goals-against average).
export interface NhlCol extends NflCol { time?: boolean; lowFirst?: boolean }
export interface NhlBoard extends Omit<NflBoard, 'rows'> { rows: { player: NhlPlayerBrief; games: number; value: number }[] }
export interface NhlLeaders { season: string | null; seasonType?: NhlSeasonType; note: string; boards: NhlBoard[] }
export interface NhlOverview { sport: { slug: string; label: string }; family: 'hockey'; leaders: NhlLeaders }
export interface NhlPlayers {
  season: string | null; seasonType?: NhlSeasonType; group: string; groups: { key: string; label: string }[]; columns: NhlCol[]; sort: string; dir: 'asc' | 'desc';
  qualifiedOnly: boolean; qualifyRule: string | null; total: number; offset: number;
  rows: { player: NhlPlayerBrief; games: number; values: Record<string, number | null> }[]; teams: NhlTeamBrief[];
}
export interface NhlRecord { wins: number; losses: number; otLosses: number; points: number | null }
export interface NhlTeams {
  season: string | null; seasonType?: NhlSeasonType; columns: NhlCol[]; recordsAsOf: string | null; recordsNote?: string;
  rows: { team: NhlTeamBrief; games: number; record: NhlRecord | null; values: Record<string, number | null> }[];
}
export interface NhlStandingRow {
  team: NhlTeamBrief | null; games: number; wins: number; losses: number; otLosses: number; points: number; pointsPct: number | null;
  goalsFor: number; goalsAgainst: number; diff: number; last10: string; streak: string | null; division: string; conference: string;
  divisionRank: number | null; clinched: string | null;
}
export interface NhlStandings { season: string | null; asOf: string | null; note: string; conferences: { name: string; divisions: { name: string; rows: NhlStandingRow[] }[] }[] }
export type NhlInjuries = NflInjuries;
export type NhlResultCode = 'W' | 'L' | 'OTL';
export interface NhlPlayerView {
  player: NhlPlayerBrief; season: string | null; kind: 'skater' | 'goalie'; games: number; note: string;
  groups: { key: string; label: string; columns: NhlCol[]; values: Record<string, number | null>; games: number }[];
  log: { seasonType: NhlSeasonType; day: string; home: boolean; opponent: NhlTeamBrief | null; eventId: string | null; result: NhlResultCode; score: string; played: boolean; line: Record<string, number | string | null> }[];
  injury: (NflInjuryRow & { updatedAt: string }) | null;
  main: { group: string; label: string; numbers: NflNumber[] } | null;
  postseason: { games: number; groups: { key: string; label: string; columns: NhlCol[]; values: Record<string, number | null>; games: number }[] } | null;
}
export interface NhlResult { seasonType: NhlSeasonType; day: string; home: boolean; opponent: NhlTeamBrief | null; eventId: string | null; result: NhlResultCode; score: string }
export interface NhlTeamView {
  team: NhlTeamBrief; season: string;
  record: NhlRecord | null;
  standing: { conference: string; division: string; divisionRank: number | null; goalsFor: number; goalsAgainst: number; last10: string; streak: string | null; clinched: string | null } | null;
  recordNote: string; playoffRecord: { wins: number; losses: number } | null;
  last5: NhlResult[]; results: { regular: NhlResult[]; postseason: NhlResult[] };
  upcoming: NflTeamView['upcoming'];
  perGame: { games: number; columns: NhlCol[]; values: Record<string, number | null> } | null;
  leaders: { key: string; label: string; digits: number; value: number; games: number; player: NhlPlayerBrief }[];
  injuries: NflTeamView['injuries'];
  note: string;
}
export const getNhlOverview = () => authGet<NhlOverview>('/stats/nhl', null);
export const getNhlLeaders = (seasonType?: NhlSeasonType) => authGet<NhlLeaders>(`/stats/nhl/leaders${qs({ seasonType })}`, null);
export const getNhlPlayers = (f: { seasonType?: NhlSeasonType; group?: string; team?: string; q?: string; sort?: string; dir?: 'asc' | 'desc'; qualified?: 'true' | 'false'; offset?: number; limit?: number }) =>
  authGet<NhlPlayers>(`/stats/nhl/players${qs(f)}`, null);
export const getNhlPlayer = (id: string) => authGet<NhlPlayerView>(`/stats/nhl/players/${encodeURIComponent(id)}`, null);
export const getNhlTeams = (seasonType?: NhlSeasonType) => authGet<NhlTeams>(`/stats/nhl/teams${qs({ seasonType })}`, null);
export const getNhlTeam = (id: string) => authGet<NhlTeamView>(`/stats/nhl/teams/${encodeURIComponent(id)}`, null);
// NHL Compare (2026-12-30): skaters and goalies by group, teams by record, points and per game.
export interface NhlComparePlayersView {
  season: string | null; seasonType: NhlSeasonType; open: string | null; lowerIsBetter: string[]; note: string;
  groups: { key: string; label: string; columns: NhlCol[]; both: boolean }[];
  a: NhlCompareSide; b: NhlCompareSide;
}
export interface NhlCompareSide { player: NhlPlayerBrief; games: number; has: string[]; main: string | null; values: Record<string, Record<string, number | null>> }
export interface NhlCompareTeamsView {
  season: string | null; seasonType: NhlSeasonType; columns: NhlCol[]; lowerIsBetter: string[]; note: string;
  a: NhlTeams['rows'][number]; b: NhlTeams['rows'][number];
}
export const getNhlComparePlayers = (a: string, b: string, seasonType?: NhlSeasonType) => authGet<NhlComparePlayersView>(`/stats/nhl/compare/players${qs({ a, b, seasonType })}`, null);
export const getNhlCompareTeams = (a: string, b: string, seasonType?: NhlSeasonType) => authGet<NhlCompareTeamsView>(`/stats/nhl/compare/teams${qs({ a, b, seasonType })}`, null);
export const getNhlStandings = () => authGet<NhlStandings>('/stats/nhl/standings', null);
export const getNhlInjuries = (team?: string) => authGet<NhlInjuries>(`/stats/nhl/injuries${qs({ team })}`, null);
// Public: no account needed, so no Authorization header (a logged-out fan plays too). A GET:
// checking guesses stores nothing.
export async function postStatsPuzzleGuess(day: string, guesses: string[]): Promise<StatsPuzzleResult> {
  const res = await fetch(`${BASE}/stats/puzzle/guess${qs({ day, guesses: guesses.join(',') })}`);
  if (!res.ok) throw await toError(res);
  return res.json();
}
export const getComparePlayers = (a: string, b: string) => authGet<StatsComparePlayers>(`/stats/compare/players${qs({ a, b })}`, null);
export const getCompareTeams = (a: string, b: string) => authGet<StatsCompareTeams>(`/stats/compare/teams${qs({ a, b })}`, null);
export interface StatsTeamSummary extends StatsTeamSide {
  colors: StatsTeamColors;
  // The provider's season record (the real one); null with the reason when it has none.
  seasonRecord?: { display: string; wins: number; losses: number; asOf: string } | null;
  seasonRecordNote?: string | null;
  last5: { eventId: string; date: string; opponent: string; site: StatsSite; result: 'W' | 'L' | 'T'; score: string }[];
  topPlayers: (StatsPlayerBrief & { games: number; points: number | null; rebounds: number | null; assists: number | null })[];
  topRule: string;
}
export const getStatsTeam = (id: string) => authGet<StatsTeamSummary>(`/stats/teams/${encodeURIComponent(id)}`, null);
export const getStatsMine = (token: string) => authGet<StatsMine>('/stats/mine', token);
export const getPlayerFollow = (token: string, id: string) => authGet<{ following: boolean }>(`/stats/follows/players/${encodeURIComponent(id)}`, token);
export const followPlayer = (token: string, id: string) => authPost<{ following: boolean }>(`/stats/follows/players/${encodeURIComponent(id)}`, token, {});
export const unfollowPlayer = (token: string, id: string) => authDeleteJson<{ following: boolean }>(`/stats/follows/players/${encodeURIComponent(id)}`, token);
export const saveComparison = (token: string, kind: 'players' | 'teams', a: string, b: string) => authPost<{ id: string; saved: true }>('/stats/comparisons', token, { kind, a, b });
export const deleteComparison = (token: string, id: string) => authDeleteJson<{ deleted: true }>(`/stats/comparisons/${encodeURIComponent(id)}`, token);

// ---- SHARE STUDIO (2026-12-30), behind SHARE_STUDIO_ENABLED ---------------------------
// sharp-foxx-api share-studio.service.ts. The numbers in a snapshot are display strings made
// by the server from stored stats or the fan's own settled results; never typed here.
export interface ShareBragCell { text: string; free: boolean; hit: boolean; push: boolean; inLine: boolean }
export type ShareKind = 'player' | 'compare_players' | 'compare_teams' | 'top5' | 'starting5' | 'leaderboard' | 'brag_bingo' | 'brag_picks' | 'brag_puzzle';
export interface ShareColors { primary: string | null; secondary: string | null }
export interface ShareSide { id: string; name: string; sub: string; colors: ShareColors }
export interface ShareStat { label: string; value: string }
export interface ShareSnapshot {
  kind: ShareKind;
  sport: { slug: string; label: string } | null;
  season: string | null;
  colors: ShareColors;
  headline: string;
  player?: ShareSide & { games: number; big: ShareStat[]; more: ShareStat[] };
  compare?: { a: ShareSide; b: ShareSide; rows: { label: string; a: string; b: string; better: 'a' | 'b' | null }[]; note: string | null; votable: true };
  list?: { statLabel: string; rows: { rank: number; id: string; name: string; sub: string; value: string; colors: ShareColors }[]; note: string };
  five?: { players: { id: string; name: string; sub: string; line: string; colors: ShareColors }[]; combined: ShareStat[]; note: string };
  // brag_bingo: the fan's own 25 squares as settled (hit, push, free; inLine = in a winning line).
  brag?: { big: string; bigLabel: string; lines: string[]; marks?: ('right' | 'wrong')[]; card?: ShareBragCell[] };
  link: string | null;
}
export interface ShareVotes { a: number; b: number; mine: 'a' | 'b' | null }
export interface ShareCreation {
  code: string; kind: ShareKind; title: string; snapshot: ShareSnapshot; statsAsOf: string | null; createdAt: string;
  by: string; mine: boolean; votes: ShareVotes | null;
  ownId: string | null;               // the fan's own creation only: for Delete
}
export type ShareSpec =
  | { kind: 'player'; playerId: string }
  | { kind: 'compare_players'; a: string; b: string }
  | { kind: 'compare_teams'; a: string; b: string }
  | { kind: 'top5'; stat: string; playerIds: string[] }
  | { kind: 'starting5'; playerIds: string[] }
  | { kind: 'leaderboard'; sport: string; weights: Record<'points' | 'rebounds' | 'assists' | 'steals' | 'blocks' | 'threes' | 'turnovers', number>; minGames?: number }
  | { kind: 'brag_bingo'; cardId: string }
  | { kind: 'brag_picks'; date: string }
  | { kind: 'brag_puzzle'; day: string; guesses: string[] };
export interface ShareMineItem {
  id: string; code: string; kind: ShareKind; title: string; statsAsOf: string | null; createdAt: string; takenDown: boolean;
  counts: { shares: number; opens: number; signups: number; votes: number };
}
export interface ShareBragOptions {
  bingo: { cardId: string; day: string; points: number; game: string }[];
  picks: { date: string; right: number; total: number }[];
  puzzle: { day: string } | null;
}
export interface ShareAdminReport {
  id: string; code: string; kind: string; title: string; by: string; createdAt: string; takenDownAt: string | null; takedownReason: string | null;
  reports: number; openReports: number; reasons: string[]; lastReport: string;
}
export interface ShareAdminSummary {
  byKind: { kind: string; made: number; shares: number; opens: number; signups: number }[];
  top: { code: string; title: string; kind: string; opens: number; signups: number }[];
}
export const getShareStatus = () => authGet<{ enabled: boolean }>('/share/status', null);
// One creation. `ev` and `d` (a device id) count an open or a share, once per device per day.
export const getShareCreation = (code: string, token: string | null, track?: { ev: 'open' | 'share' | 'copy' | 'save'; d: string }) =>
  authGet<ShareCreation>(`/share/c/${encodeURIComponent(code)}${track ? qs(track) : ''}`, token);
export const previewShare = (token: string, title: string, spec: ShareSpec) =>
  authPost<{ title: string; titleProblem: string | null; snapshot: ShareSnapshot; statsAsOf: string | null }>('/share/preview', token, { title, spec });
export const createShare = (token: string, title: string, spec: ShareSpec) => authPost<{ id: string; code: string; url: string }>('/share/creations', token, { title, spec });
export const getMyShares = (token: string) => authGet<{ creations: ShareMineItem[] }>('/share/mine', token);
export const deleteShare = (token: string, id: string) => authDeleteJson<{ deleted: true }>(`/share/creations/${id}`, token);
export const voteShare = (token: string, code: string, side: 'a' | 'b') => authPost<ShareVotes>(`/share/c/${encodeURIComponent(code)}/vote`, token, { side });
export const reportShare = (token: string, code: string, reason: 'offensive' | 'wrong' | 'spam' | 'other', note?: string) =>
  authPost<{ reported: true }>(`/share/c/${encodeURIComponent(code)}/report`, token, note ? { reason, note } : { reason });
export const joinedFromShare = (token: string, code: string) => authPost<{ credited: boolean }>(`/share/c/${encodeURIComponent(code)}/joined`, token, {});
export const getShareBragOptions = (token: string) => authGet<ShareBragOptions>('/share/brag-options', token);
export const getShareAdminReports = (token: string) => authGet<{ items: ShareAdminReport[] }>('/share/admin/reports', token);
export const getShareAdminSummary = (token: string) => authGet<ShareAdminSummary>('/share/admin/summary', token);
export const takeDownShare = (token: string, id: string, reason: string) => authPost<{ takenDown: true }>(`/share/admin/creations/${id}/takedown`, token, { reason });
export const restoreShare = (token: string, id: string) => authPost<{ restored: true }>(`/share/admin/creations/${id}/restore`, token, {});
export const dismissShareReports = (token: string, id: string) => authPost<{ dismissed: true }>(`/share/admin/creations/${id}/dismiss`, token, {});

// ---- Call Your Shot (API 2026-12-31, behind CALL_YOUR_SHOT_ENABLED) -------------------
// Mirrors call-your-shot.service.ts. Every route is a 404 while the switch is off. The board
// and the dial are public; calling a shot needs a signed-in fan and is AGE-GATED (wrap it in
// useAgeGate().runGated()). College shots are a TEAM's: `who` is then the team's id.
export type ShotSport = 'nba' | 'nfl' | 'nhl' | 'cbb';
export interface ShotTeam { id: string; name: string; colors: { primary: string | null; secondary: string | null } }
export interface ShotName { id: string; name: string; position: string | null; injury: string | null; teamId: string; stat: string; average: number; weight: number }
export interface ShotBoard {
  sports: { key: ShotSport; label: string; who: string; games: number }[];
  sport: ShotSport | null;
  aDay: number;
  one: boolean;   // only the game asked for
  games: { eventId: string; at: string; day: string; home: ShotTeam; away: ShotTeam; who: ShotName[] }[];
}
// One place the dial stops. points is null where the number can't be called (it happens too often).
export interface ShotStop { x: number; hits: number; points: number | null; chance: number }
export interface ShotDial {
  event: { id: string; at: string; day: string; open: boolean; home: ShotTeam; away: ShotTeam };
  sport: ShotSport;
  who: { id: string; name: string; position: string | null; injury: string | null; team: ShotTeam; kind: 'player' | 'team' };
  stats: { key: string; label: string }[];
  stat: { key: string; label: string; verb: string; noun: string; one: string; step: number };
  average: number;
  games: { day: string; opponent: string; home: boolean; value: number }[]; // oldest first
  stops: ShotStop[];
  start: number;
  formula: { perShot: number; borrowed: number; asOf: string };
  // Real averages behind the price: what teams get against this opponent, the average team, his
  // own, and his at home or on the road (null: too few games).
  why: { tilt: number; allows: number | null; leagueAllows: number; average: number; here: { average: number; games: number; home: boolean } | null };
}
export interface MyShot {
  id: string; eventId: string; who: string; name: string; stat: string; words: string; points: number;
  games: number; hits: number; at: string; opponent: string; home: boolean; open: boolean;
  code: string; state: ShotState; value: number | null; paid: number | null; noWays: number;
  number?: number; noun?: string; one?: string; phase?: ShotPhase; unofficial?: number | null;
  today?: boolean;   // called today (Eastern), whenever the game is
}
export type ShotState = 'open' | 'hit' | 'miss' | 'void';
// Where it stands (API shot-phase.ts). 'checking': final, the official box score not settled yet; `unofficial` is then his
// total from the unfinished one, when we hold it. Absent from an older API: read through phaseOf (shot/shot-words.ts).
export type ShotPhase = 'before' | 'on' | 'checking' | 'off' | 'done';
export interface ShotRecord { called: number; hits: number; misses: number; noWays: number; noWayWins: number; longest: { code: string; words: string; points: number } | null }
export interface HeadToHead { them: string; a: number; b: number }   // a: the viewer's wins
// One called shot by its link (shot-page.service.ts). Display names only.
export interface ShotPage {
  code: string; by: string; own: boolean; sport: ShotSport; eventId: string; who: string; name: string; kind: 'player' | 'team'; stat: string; number: number; words: string; noun: string; one: string;
  team: { name: string; colors: { primary: string | null; secondary: string | null } }; opponent: string; home: boolean; at: string; open: boolean; live: boolean; phase?: ShotPhase; unofficial?: number | null;
  games: number; hits: number; values: number[]; points: number; state: ShotState; value: number | null; voidReason: string | null; corrected: { value: number | null } | null;
  noWay: { points: number; count: number; names: string[]; mine: { state: 'open' | 'won' | 'lost' | 'void'; points: number } | null; left: number | null };
  record: ShotRecord; headToHead: HeadToHead[];
}
// The shot home shows: one for each of the next start times today, soonest first (call-your-shot.service.ts `featured`).
export interface FeaturedShot {
  eventId: string; at: string; who: string; name: string; kind: 'player' | 'team'; team: ShotTeam; opponent: string; home: boolean;
  stat: string; number: number; words: string; noun: string; one: string; values: number[]; hits: number; points: number;
}
// pending: the API is still working the shot out (just restarted): ask again (home/home-page.tsx).
export interface ShotPromo { aDay: number; open: number; shots: FeaturedShot[]; pending?: boolean }
// The day's public board (shot-page.service.ts `today`): only lists with three fans or more.
export interface TodayShot {
  code: string; by: string; badges?: string[]; name: string; words: string; opponent: string; home: boolean; at: string; points: number; state: ShotState; value: number | null; phase?: ShotPhase; unofficial?: number | null; noWays: number;
  colors: { primary: string | null; secondary: string | null };
}
export interface ShotsToday { day: string; lists: { key: 'called' | 'hits' | 'doubted'; rows: TodayShot[] }[] }
export const getShotsToday = () => authGet<ShotsToday>('/shots/today', null);
// moreAt: the next midnight Eastern, when the day's shots come back. Absent from an older API.
export interface MyShots { aDay: number; left: number; moreAt?: string; shots: MyShot[] }
export const getShotBoard = (sport?: string, event?: string) => authGet<ShotBoard>(`/shots/board${event ? qs({ event }) : sport ? qs({ sport }) : ''}`, null);
export const getShotOpen = () => authGet<{ events: string[] }>('/shots/open', null);
export const getShotNext = (who: string) => authGet<{ event: { id: string; at: string } | null }>(`/shots/next${qs({ who })}`, null);
export const getShotPage = (code: string, token: string | null) => authGet<ShotPage>(`/shots/c/${encodeURIComponent(code)}`, token);
export const sayNoWay = (token: string, code: string) => authPost<ShotPage>(`/shots/c/${encodeURIComponent(code)}/no-way`, token, {});
export const getShotRecord = (token: string) => authGet<ShotRecord & { rivals: HeadToHead[] }>('/shots/record', token);
export const getShotDial = (event: string, who: string, stat?: string) => authGet<ShotDial>(`/shots/dial${qs(stat ? { event, who, stat } : { event, who })}`, null);
export const getMyShots = (token: string) => authGet<MyShots>('/shots/mine', token);
export const callShot = (token: string, shot: { eventId: string; who: string; stat: string; number: number; points: number }) => authPost<MyShots>('/shots', token, shot);

// ---- Tracked links (API 2027-01-01, behind TRACKING_ENABLED) ---------------------------
// Mirrors tracking.service.ts. Off: every route is a 404, except a visit and "seen", which
// answer and count nothing.
export const TRACKING_TYPES = ['founder', 'rep', 'school', 'sponsor', 'campaign', 'game', 'party', 'invite'] as const;
export type TrackingType = (typeof TRACKING_TYPES)[number];
// Runs on the web server, for /t/<code>. null: no such code, switched off, or the API is down.
export async function resolveTrackedCode(code: string): Promise<{ code: string; path: string; counts: boolean; invite?: true } | null> {
  try {
    const res = await fetch(`${BASE}/track/codes/${encodeURIComponent(code)}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}
export async function sendVisit(code: string, device: string): Promise<void> {
  await fetch(`${BASE}/track/visit`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, device }) });
}
export const markSeen = (token: string) => authPost<{ done: boolean }>('/track/seen', token, {});
export interface TrackingCounts {
  visits: number | null; signups: number; played: number;
  // Came back within 7 (30) days, out of the members whose 7 (30) days are over.
  back7: number; of7: number; back30: number; of30: number;
}
export interface TrackedLink { code: string; path: string; url: string | null }
export interface TrackingCodeRow extends TrackedLink, TrackingCounts { name: string; type: TrackingType; landingPath: string; createdAt: string; off: boolean }
export interface TrackingReport {
  members: number; goals: { goal: number; left: number }[]; total: TrackingCounts; unknown: TrackingCounts;
  byButton?: (TrackingCounts & { button: string })[];      // home page buttons that led to a sign-up
  byType: (TrackingCounts & { type: TrackingType; codes: number })[]; byCode: TrackingCodeRow[]; codes: number;
}
export interface TrackingArtwork { code: string; url: string; displayUrl: string; filename: string; svg: string }
export const getTrackingReport = (token: string, type?: TrackingType) => authGet<TrackingReport>(`/track/admin/report${type ? `?type=${type}` : ''}`, token);
export const createTrackingCode = (token: string, input: { name: string; type: TrackingType; landingPath: string }) => authPost<TrackedLink>('/track/admin/codes', token, input);
export const turnOffTrackingCode = (token: string, code: string) => authPost<{ off: true }>(`/track/admin/codes/${code}/off`, token, {});
export const getTrackingArtwork = (token: string, code: string) => authGet<TrackingArtwork>(`/track/admin/codes/${encodeURIComponent(code)}/artwork`, token);

// ============================================================================
// THE NEW HOME PAGE (API home.service.ts, behind NEW_HOME_ENABLED) and its two forms
// (site-messages.service.ts). Read by our server (home/new/read.ts), not by the browser.
// ============================================================================
export interface HomeGame { id: string; away: string; home: string; neutral: boolean; scheduledAt: string; startTimeTba: boolean }
export interface HomeScore extends HomeGame { status: 'scheduled' | 'live' | 'final'; awayScore: number | null; homeScore: number | null }
export interface HomeData {
  enabled: true; signup: boolean; party: boolean; partyFirst: boolean; members: number | null;
  bingo: { game: (HomeGame & { league: string; day: 'today' | 'tomorrow' | 'later' }) | null; sample: { cells: { text: string; lit: boolean }[]; away: number } };
  scores: HomeScore[];
}
export const API_BASE = BASE;

export type WorkRole = 'correspondent' | 'sales' | 'school' | 'video' | 'tech' | 'other';
interface MessageGuard { device?: string; website: string; tookMs: number }
export type SiteMessageInput = MessageGuard & ({ kind: 'feedback'; name: string; likes: string; changes: string } | { kind: 'work'; name: string; email: string; state: string; role: WorkRole | '' });
// A 400 throws ApplyValidationError with a message per field, like the apply form.
export async function sendSiteMessage(input: SiteMessageInput): Promise<void> {
  const res = await fetch(`${BASE}/site-messages`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  if (res.ok) return;
  if (res.status === 400) {
    const body = await res.clone().json().catch(() => null);
    if (body && (body.fieldErrors || body.formErrors)) throw new ApplyValidationError(body.fieldErrors ?? {}, body.formErrors ?? []);
  }
  throw await toError(res);
}
export interface SiteMessage {
  id: string; kind: 'feedback' | 'work'; name: string | null; email: string | null; state: string | null; role: WorkRole | null;
  likes: string | null; changes: string | null; createdAt: string; read: boolean;
}
export const getSiteMessages = (token: string, q: { kind?: string; suspect?: boolean; before?: string }) =>
  authGet<{ items: SiteMessage[]; more: boolean; unread: number; suspect: number }>(`/site-messages${qs({ kind: q.kind, suspect: q.suspect ? 'true' : undefined, before: q.before })}`, token);
export const markSiteMessage = (token: string, id: string, read: boolean) => authPost<{ read: boolean }>(`/site-messages/${id}/read`, token, { read });

// ---- Badges, and invite a friend (API 2027-01-01, behind FOUNDING_FANS_ENABLED) ---------
// Mirrors badges.module.ts and founding.service.ts. `friends` is a number, never who.
export const getMyBadges = (token: string) => authGet<{ badges: string[] }>('/me/badges', token).then((r) => r.badges);
export interface MyInvite { path: string; url: string | null; qr: { size: number; path: string } | null; friends: number }
// null while it is off (404).
export const getMyInvite = (token: string): Promise<MyInvite | null> =>
  authGet<{ invite: MyInvite | null }>('/founding/me', token).then((r) => r.invite, (e) => { if (String((e as Error)?.message).startsWith('404')) return null; throw e; });

// ---- The Founding Fan Challenge (API challenge.service.ts, behind FOUNDING_FAN_CHALLENGE_ENABLED; off: 404) ----
export interface ChallengePromo { state: 'before' | 'on'; startsOn: string; endsOn: string; week: number | null }
export interface ChallengeRun { id: string; startsOn: string; endsOn: string; state: 'before' | 'on' | 'checking' | 'final'; week: number | null; refreshedAt: string | null }
export type ChallengeGameKey = 'bingo' | 'pickem' | 'oracle' | 'shot';
export type ChallengeMark = 'staff' | 'founder' | 'household' | 'player' | 'coach' | 'second_account' | 'not_us_resident';
export interface ChallengeTodayGame {
  game: ChallengeGameKey; status: 'played' | 'open' | 'later' | 'closed' | 'full'; opensAt: string | null;
  counted: boolean; play: number; win: 'pending' | 'won' | 'lost' | 'off' | 'none' | null; worth: number | null; won: number;
  eventId: string | null; contestId: string | null; percent: number | null; right: number | null;
}
export interface ChallengeWeek {
  n: number; startsOn: string; endsOn: string; points: number; daysPlayed: number; counted: boolean;
  days: { date: string; points: number; counted: boolean; waiting: number }[];      // only days played
}
export interface ChallengeMine {
  score: number; wins: number; daysPlayed: number; place: number | null; level: number; canWin: boolean; whyNot: ChallengeMark | 'test' | null;
  hasBadge: boolean; badgeWeeks: number;
  today: { date: string; limit: number; points: number; counts: boolean; games: ChallengeTodayGame[] } | null;
  weeks: ChallengeWeek[];
}
export interface ChallengeView { run: ChallengeRun | null; next: ChallengeRun | null; me: ChallengeMine | null }
export interface ChallengeRow { name: string; score: number; wins: number; daysPlayed: number; place: number; me: boolean; badges?: string[] }
export interface ChallengeStandings { run: ChallengeRun | null; next: ChallengeRun | null; rows: ChallengeRow[]; more: boolean; me: ChallengeRow | null }
export interface ChallengeAccount { id: string; name: string; email: string; joined: string; score: number | null; why: ChallengeMark | 'test' | null; place: number | null }
export interface ChallengeAdmin {
  today: string; run: ChallengeRun | null; runs: ChallengeRun[];
  top: { id: string; name: string; email: string; joined: string; score: number; wins: number; daysPlayed: number; reachedAt: string | null; place: number; flagged: boolean }[];
  marked: { id: string; name: string; email: string; reason: ChallengeMark; by: string | null; at: string; score: number | null }[];
  flags: { devices: number; lastSeen: string; reviewed: boolean; accounts: ChallengeAccount[] }[];
  job: { enabled: boolean; reason: string; lastFinishedAt: string | null; lastError: string | null };
}
export const getChallenge = (token: string | null) => authGet<ChallengeView>('/challenge', token);
export const getChallengeStandings = (token: string | null) => authGet<ChallengeStandings>('/challenge/standings', token);
export const sendChallengeDevice = (token: string, deviceId: string) => authPost<{ ok: true }>('/challenge/device', token, { deviceId });
export const getChallengeAdmin = (token: string) => authGet<ChallengeAdmin>('/challenge/admin', token);
export const addChallengeRun = (token: string, startsOn: string) => authPost<{ id: string }>('/challenge/admin/runs', token, { startsOn });
export const removeChallengeRun = (token: string, id: string) => authDelete(`/challenge/admin/runs/${id}`, token);
export const markChallengeAccount = (token: string, input: { email: string; reason: ChallengeMark } | { userId: string; reason: ChallengeMark }) => authPost<{ name: string }>('/challenge/admin/marks', token, input);
export const unmarkChallengeAccount = (token: string, userId: string) => authDelete(`/challenge/admin/marks/${userId}`, token);
export const reviewChallengeFlag = (token: string, userIds: string[]) => authPost<{ devices: number }>('/challenge/admin/flags/reviewed', token, { userIds });
