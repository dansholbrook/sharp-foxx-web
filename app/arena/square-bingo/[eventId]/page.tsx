'use client';

// ============================================================================
// /arena/square-bingo/[eventId] — SQUARE BINGO, one fan's card for one game.
//
// NOT /arena/bingo. That route is Sports Bingo, 75-ball number bingo, a
// different game; this one's squares are sentences about a single game, settled
// from its box score. The route mirrors the API's /arena/square-bingo/... and
// keys on the event because a card is one per fan per game. The ways in are
// the link block on the game page (games/[id]) and the fan's own list, ../page.tsx.
//
// NOT INSIDE my-games/[eventId]. That page is the field rep's workspace, gated
// to field_rep (AccessDenied / TrainingGate for anyone else); a fan can never
// reach it.
//
// ----------------------------------------------------------------------------
// THE STATES come from the EVENT's status (getEvent), never from the resolution:
//
//   no card, pre-tip   "Get my card" — the ONLY write on this page.
//   no card, live      cards open again at HALFTIME (dealt only from squares still in
//                      play) until the second half starts. The button shows ONLY while
//                      the issuer's window is halftime-open (GET /events/:id/play);
//                      before the break the page says when it opens, and a game with
//                      no second-half card (Sidearm-only: no live feed) says so.
//   no card, final     closed. No button.
//   pre-tip            neutral grid, the patterns, "settles after the final".
//   live               the full live layout with LIVE TRACKING NOT BUILT stated
//                      in a band and every cell's progress slot drawn empty and
//                      hatched. No invented values. The event is polled at the
//                      platform's flat 30s ONLY so the page moves to final on its
//                      own — nothing about the card is read while live.
//   final              hit / miss / push / void from the resolution; completed
//                      lines outlined; pattern chips.
//   final, unsettled   "waiting on the box score" and the server's reason. The
//                      resolution is NOT polled: it is fetched on arrival and on
//                      "Check again", a fan's explicit ask.
//   postponed/canceled the card is held, nothing settles.
//
// THE ISSUE BUTTON AND ANYTHING NEAR-MISS-LIKE NEVER SHARE A STATE. The button
// exists only pre-tip; any progress or "one away" (none built yet) belongs to
// live. Same separation number bingo's rule 2 enforces, on its own condition.
// ============================================================================

import { BackLink } from '../../../back-link';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { loginHrefHere } from '../../../safe-next';
import { useAuth } from '../../../auth-context';
import { AgeGateDeclinedError, useAgeGate } from '../../../age-gate';
import { VerifyReminder } from './verify-reminder';
import { AccessDenied } from '../../../nav';
import { canAccess } from '../../../roles';
import {
  etDateTime,
  eventStatusLabel,
  getEventWithVerification,
  getEventPlay,
  getGames,
  getMySquareBingoCard,
  getSquareBingoPoints,
  getSquareBingoResolution,
  getSquareBingoLive,
  squareBingoPatternsKnown,
  squareBingoPoints,
  squareBingoWins,
  squareBingoFourCorners,
  hasKickedOff,
  issueSquareBingoCard,
  squareBingoUnresolvableLabel,
  startLabel,
  teamLabel,
  EventDetail,
  EventWithVerification,
  SquareBingoCard,
  SquareBingoLive,
  SquareBingoPoints,
  SquareBingoResolution,
} from '../../../api';
import { beforeCardLine, cardPointsLine } from '../../../square-bingo-points';
import { MakePictureButton } from '../../../s/share-studio-on';
import { DayGames, labelled, OtherCardOffer } from '../../../game-label';
import { cornerWords, fourCornersLine, liveBandText } from '../../../square-bingo-four-corners';
import { howToWinLine, liveSquares, resultsFinePrint } from '../../../square-bingo-how-to-win';
import { exactSummary, SquareCard, SquareCardPhase, SquareDetail, SquareList, SquarePatterns, SquareWins } from './square-card';
import { fanError } from '../../../fan-error';
import { liveBand } from '../../../square-bingo-live';
import { Dealt } from './dealt';
import { NextCard } from './next-card';
import { InviteOffer } from '../../../invite';
import { startWord } from '../../../start-words';

// The library version whose words say what they grade ("7 or fewer", "(a tie counts)").
// A card dealt under an earlier version keeps its old words ("fewer than 7") for good:
// a stored card carries its text. Versions are 'YYYY-MM-DD.n', so they compare as strings.
const REWORDED_FROM = '2026-12-13.1';
// NFL "Both teams score in the 4th": a card holding it says that overtime isn't the fourth quarter.
const FOURTH_QUARTER_SQUARE = 'NFL-056';

// The platform's flat live poll (the Oracle, the Trail, the contest boards).
const LIVE_POLL_MS = 30_000;

// The right end of the header row: the start time before tip, the score once final,
// the status word otherwise. Short on purpose -- it shares 366px with the title.
function headState(event: EventDetail): string {
  if (event.status === 'scheduled')
    return startLabel(event.scheduledAt, event.startTimeTba, (iso) => etDateTime(iso, { zone: true }));
  if (event.status === 'final' && event.awayScore !== null && event.homeScore !== null)
    return `Final ${event.awayScore}–${event.homeScore}`;
  return eventStatusLabel(event.status);
}

function phaseOf(event: EventDetail, resolution: SquareBingoResolution | null): SquareCardPhase {
  if (event.status === 'postponed' || event.status === 'canceled') return 'off';
  if (event.status === 'final') return resolution && resolution.status !== 'unresolvable' ? 'final' : 'pending';
  if (event.status === 'live' || hasKickedOff(event.scheduledAt)) return 'live';
  return 'pretip';
}

export default function SquareBingoPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ eventId: string }>();
  const eventId = params.eventId;
  const { token, user } = useAuth();
  const { runGated } = useAgeGate();
  const allowed = canAccess(user?.roles ?? [], pathname);

  const [event, setEvent] = useState<EventWithVerification | null>(null);
  const [card, setCard] = useState<SquareBingoCard | null>(null);
  const [resolution, setResolution] = useState<SquareBingoResolution | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [issuing, setIssuing] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  // Points for "Get my card", read only while the fan holds no card. null = nothing to
  // say (an API from before points answers 404, which reads as null).
  const [beforePoints, setBeforePoints] = useState<SquareBingoPoints | null>(null);
  // True only when the card was dealt in THIS visit: shows "Your card is in." and the
  // Who Wins? pick (dealt.tsx) until "See my card". A fan coming back sees the full card.
  const [justDealt, setJustDealt] = useState(false);
  // ONE TAP, ONE CARD (2026-12-29): a "Get my card" button anywhere links here with ?deal=1
  // (play-links.ts bingoCardHref), through sign-up when signed out. Arriving with no card
  // before tip-off, the card is dealt once, here, without a second tap. The ref holds it to
  // one attempt per visit; the server holds one card per fan per game.
  const autoDealt = useRef(false);

  const loadResolution = useCallback(
    async (c: SquareBingoCard) => {
      if (!token) return;
      const r = await getSquareBingoResolution(token, c.id);
      setResolution(r.resolution);
    },
    [token],
  );

  // First load: the event and the caller's card together; the resolution only
  // when there is a card AND the game is final.
  useEffect(() => {
    if (!token) {
      router.replace(loginHrefHere());
      return;
    }
    if (!allowed) return;
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const [ev, mine] = await Promise.all([getEventWithVerification(token, eventId), getMySquareBingoCard(token, eventId)]);
        if (cancelled) return;
        setEvent(ev);
        setCard(mine);
        if (!mine) {
          // Best-effort and not awaited: the page never waits on, or fails for, points.
          void getSquareBingoPoints(token, eventId).then((p) => { if (!cancelled) setBeforePoints(p); }, () => {});
        }
        if (mine && ev.status === 'final') {
          const r = await getSquareBingoResolution(token, mine.id);
          if (!cancelled) setResolution(r.resolution);
        }
        if (!cancelled) setError(null);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load this card');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, router, allowed, eventId]);

  // LIVE SQUARE BINGO (2026-12-30): while the game is on and the fan holds a card, the card's
  // live layer (GET .../cards/:id/live) on the same 30s beat. Display only. While the API's
  // switch is off it answers { enabled: false }, `live` stays null and the page draws exactly
  // what it drew before. A failed read keeps the last answer; the band's own "paused" covers a
  // feed that stopped. Fans read our table, never the feed: no request here reaches the school.
  const [liveRead, setLiveRead] = useState<SquareBingoLive | null>(null);
  const beforeTip = card !== null && event !== null && phaseOf(event, resolution) === 'pretip';
  const liveOn = card !== null && event !== null && phaseOf(event, resolution) === 'live';
  const cardId = card?.id ?? null;
  useEffect(() => {
    if (!liveOn || !token || !cardId) { setLiveRead(null); return; }
    let cancelled = false;
    const read = () => getSquareBingoLive(token, cardId).then((v) => { if (!cancelled) setLiveRead(v); }, () => {});
    void read();
    const timer = setInterval(read, LIVE_POLL_MS);
    return () => { cancelled = true; clearInterval(timer); };
  }, [liveOn, token, cardId]);
  // Before tip-off, once: will this card's squares light up during the game? Only for the words.
  const [tipRead, setTipRead] = useState<SquareBingoLive | null>(null);
  useEffect(() => {
    if (!beforeTip || !token || !cardId) return;
    let cancelled = false;
    getSquareBingoLive(token, cardId).then((v) => { if (!cancelled) setTipRead(v); }, () => {});
    return () => { cancelled = true; };
  }, [beforeTip, token, cardId]);

  // While the game is in play, re-read the EVENT so the page reaches final by
  // itself. Never the card, never the resolution.
  const inPlay = event !== null && (event.status === 'live' || (event.status === 'scheduled' && hasKickedOff(event.scheduledAt)));
  useEffect(() => {
    if (!inPlay || !token) return;
    const timer = setInterval(() => {
      void getEventWithVerification(token, eventId)
        .then(async (ev) => {
          setEvent(ev);
          if (ev.status === 'final' && card) {
            await loadResolution(card);
            // The card again, for its points decision, made when the final was recorded.
            const fresh = await getMySquareBingoCard(token, eventId);
            if (fresh) setCard(fresh);
          }
        })
        .catch(() => {
          // A missed poll is not an error state: the next tick tries again.
        });
    }, LIVE_POLL_MS);
    return () => clearInterval(timer);
  }, [inPlay, token, eventId, card, loadResolution]);

  // IN PLAY, NO CARD: whether a second-half card can be dealt NOW ('open'), will open at the
  // break ('halftime'), or is not coming ('none' -- a Sidearm-only game has no live feed, so it
  // never gets one). The issuer's own window (GET /events/:id/play), re-read on the live poll's
  // beat, so the button appears at halftime and only then. null = not read yet.
  const [halfCard, setHalfCard] = useState<'open' | 'halftime' | 'none' | null>(null);
  const waitingSquares = (resolution?.cells ?? []).filter((c) => !c.free && c.result === 'void' && (c.voidReason === 'quarters-missing' || c.voidReason === 'periods-missing')).length;
  const liveNoCard = !loading && event !== null && !card && phaseOf(event, resolution) === 'live';
  useEffect(() => {
    if (!liveNoCard) return;
    let cancelled = false;
    const read = () => getEventPlay(token, eventId).then((p) => {
      if (!cancelled) setHalfCard(p.bingo?.window === 'halftime-open' ? 'open' : p.bingoLater === 'halftime' ? 'halftime' : 'none');
    }, () => {});
    void read();
    const timer = setInterval(read, LIVE_POLL_MS);
    return () => { cancelled = true; clearInterval(timer); };
  }, [liveNoCard, token, eventId]);
  // A started hockey game says "puck drop" only where NHL cards are switched on; until then this
  // page reads as it always did.
  const [nhlCards, setNhlCards] = useState(false);
  const askNhl = liveNoCard && event?.sport === 'hockey';
  useEffect(() => {
    if (!askNhl) return;
    let live = true;
    getGames(token, { bingo: 'open', limit: 1 }).then((p) => { if (live) setNhlCards(p.applied?.bingoLeagues?.includes('nhl') ?? false); }, () => {});
    return () => { live = false; };
  }, [askNhl, token]);
  const ownStart = event?.sport === 'football' || (event?.sport === 'hockey' && nhlCards);

  async function onIssue() {
    if (!token || issuing) return;
    setIssuing(true);
    setIssueError(null);
    try {
      // AGE-GATED: an account that never attested is asked here, once, then the
      // issue is retried (runGated). Declining is a normal outcome, not an error.
      const out = await runGated(() => issueSquareBingoCard(token, eventId));
      setCard(out.card);
      setJustDealt(true);
    } catch (err) {
      if (err instanceof AgeGateDeclinedError) return;
      // 409 (first half / second half / TBA / live data unavailable) and 422 (not a
      // cbb or nba game, or no card can be dealt) carry the SERVER's sentence; it is
      // rendered as written.
      setIssueError(err instanceof Error ? err.message : 'Could not issue a card');
    } finally {
      setIssuing(false);
    }
  }

  useEffect(() => {
    if (loading || !event || card || !token || autoDealt.current) return;
    if (typeof window === 'undefined' || new URLSearchParams(window.location.search).get('deal') !== '1') return;
    autoDealt.current = true;
    // The ?deal=1 is spent: a refresh or a Back here must not read as a fresh tap.
    window.history.replaceState(null, '', window.location.pathname);
    if (event.status === 'scheduled' && !hasKickedOff(event.scheduledAt) && !event.startTimeTba) void onIssue();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, event, card, token]);

  async function onCheckAgain() {
    if (!card || checking) return;
    setChecking(true);
    try {
      await loadResolution(card);
      const fresh = token ? await getMySquareBingoCard(token, eventId) : null;
      if (fresh) setCard(fresh);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check the card');
    } finally {
      setChecking(false);
    }
  }

  if (!token) return null;
  if (!allowed) return <AccessDenied />;

  const home = event ? teamLabel(event.homeInstitution, event.homeTeam) || 'Home' : '';
  const away = event ? teamLabel(event.awayInstitution, event.awayTeam) || 'Away' : '';
  const phase = event ? phaseOf(event, resolution) : null;
  const points = card ? squareBingoPoints(card.points) : null;
  const pointsLine = cardPointsLine(points);
  const fourCorners = card ? squareBingoFourCorners(card.fourCorners) : null;
  const live = liveSquares(liveRead, fourCorners);
  const hasLive = live !== null || (phase === 'pretip' && liveSquares(tipRead, fourCorners) !== null);
  const fcLine = (phase ? howToWinLine(fourCorners, points, phase, hasLive) : null)
    ?? fourCornersLine(fourCorners, event ? { home, away } : undefined);
  const beforeLine = beforeCardLine(beforePoints);

  return (
    <main className="sqb-page">
      {/* ONE COMPACT HEADER (~70px) so the grid and the detail panel share one 390x738
          screen: back + title + game state on one 44px row, the matchup on one line
          below. The back link lives HERE, not in the site bar, which is at capacity at
          390px (site-header.tsx). The matchup truncates each team on its own so both
          stay partly visible. D1 sides arrive as short names ("Pittsburgh"); the
          truncation is for the rest, a TACTICAL answer to schools with no short name held
          (API docs/square-bingo/FINDINGS.md §21). Do not copy it as the pattern. */}
      <header className="sqb-head">
        <div className="sqb-head__row">
          <BackLink fallbackHref={`/games/${encodeURIComponent(eventId)}`} fallbackLabel="the game" className="sqb-head__back">←</BackLink>
          <h1 className="sqb-head__title">Bingo</h1>
          {event && <span className="sqb-head__state">{headState(event)}</span>}
        </div>
        {event && (
          <p className="sqb-head__matchup" aria-label={labelled(event.gameLabel, `${away} at ${home}`)}>
            {(card?.gameLabel ?? event.gameLabel) && <span className="gword">{(card?.gameLabel ?? event.gameLabel)!.word}</span>}
            <span className="sqb-head__team">{away}</span>
            <span className="sqb-head__at">at</span>
            <span className="sqb-head__team">{home}</span>
          </p>
        )}
      </header>

      {event && <DayGames label={event.gameLabel} here={event} hrefFor={(x) => `/arena/square-bingo/${encodeURIComponent(x)}`} />}
      {/* The women's game over (the final, or the school's live stats saying so): the other card, here. */}
      {event && <OtherCardOffer label={event.gameLabel} over={event.status === 'final' || live?.status === 'game-over'} signedIn />}

      {loading && <div className="card muted">Opening your card…</div>}
      {error && <div className="error">{fanError(error)}</div>}

      {!loading && !error && event && phase && !card && (
        <section className="sqb-issue">
          {phase === 'pretip' && !event.startTimeTba && issuing && (
            <p className="sqb-issue__lead" aria-live="polite">Dealing your card…</p>
          )}
          {phase === 'pretip' && !event.startTimeTba && !issuing && (
            <>
              <p className="sqb-issue__lead">
                Twenty-four squares about this game. Fill a line, the corners, an X or
                the Foxx Trail when the final box score comes in.
              </p>
              {beforeLine && <p className="sqb-issue__points">{beforeLine}</p>}
              <button type="button" className="sqb-issue__btn" onClick={onIssue} disabled={issuing}>
                {issuing ? 'Dealing…' : 'Get my card'}
              </button>
              {issueError && <p className="sqb-issue__error">{fanError(issueError)}</p>}
            </>
          )}
          {phase === 'pretip' && event.startTimeTba && (
            <p className="sqb-issue__lead">Cards open once this game’s start time is announced.</p>
          )}
          {/* In play: the halftime door. Whether it is open now is the SERVER's call
              (the halftime box, the second half, the feed), heard by attempting the
              one write; its sentence is shown as written. */}
          {phase === 'live' && (
            <>
              <p className="sqb-issue__lead sqb-issue__lead--plain">
                {ownStart ? `Bingo cards closed at ${startWord(event.sport)}.` : 'This game has started, so first-half cards are closed.'}
              </p>
              {halfCard === 'halftime' && (
                <p className="sqb-issue__points">
                  A second-half card opens at halftime and stays open until the second half starts.
                  Come back at the break. It holds only squares that are still in play.
                </p>
              )}
              {halfCard === 'none' && !ownStart && (
                <p className="sqb-issue__points">There’s no second-half card for this game.</p>
              )}
              {halfCard === 'open' && (
                <>
                  <p className="sqb-issue__points">
                    It’s halftime: a second-half card is open until the second half starts. It holds
                    only squares that are still in play.
                  </p>
                  {beforeLine && <p className="sqb-issue__points">{beforeLine}</p>}
                  <button type="button" className="sqb-issue__btn" onClick={onIssue} disabled={issuing}>
                    {issuing ? 'Dealing…' : 'Get my card'}
                  </button>
                  {issueError && <p className="sqb-issue__error">{fanError(issueError)}</p>}
                </>
              )}
              <NextCard token={token} eventId={eventId} />
            </>
          )}
          {phase !== 'pretip' && phase !== 'live' && (
            <>
              <p className="sqb-issue__lead sqb-issue__lead--plain">This game is over. Cards for it are closed.</p>
              <NextCard token={token} eventId={eventId} />
            </>
          )}
        </section>
      )}

      {!loading && !error && event && card && justDealt && (
        <Dealt token={token} eventId={eventId} away={away} home={home} sport={event.sport}
          scheduledAt={event.scheduledAt} startTimeTba={!!event.startTimeTba}
          onSeeCard={() => { setJustDealt(false); window.scrollTo(0, 0); }} />
      )}

      {!loading && !error && event && phase && card && !justDealt && (
        <>
          {/* Renders nothing unless the API says remind (unverified, before the half). */}
          <VerifyReminder token={token} verification={event.verification} halftime={event.sport === 'basketball'} />
          {phase === 'live' && !live && (
            <p className="sqb-band sqb-band--live">
              {liveBandText(fourCorners)}
            </p>
          )}
          {phase === 'live' && live && (() => {
            const b = liveBand(live, card.league);
            return (
              <div className={`sqb-band sqb-band--livefeed sqb-band--livefeed-${b.tone}`} role="status" aria-live="polite">
                <p className="sqb-livefeed__title">{b.title}</p>
                <p className="sqb-livefeed__text">{b.text}</p>
              </div>
            );
          })()}
          {phase === 'live' && live?.fiveInARow && (
            <p className="sqb-band sqb-band--fiveso" role="status">{live.message ?? 'Five in a row so far!'} Live, not final: the final box score decides.</p>
          )}
          {/* How a square counts, shown while the fan checks it against the scoreboard --
              before it settles, not after. A numeric square needs no note: its words say
              it ("7 or fewer"). The tie clause gets one line, and only on a card holding a
              tie square. A card dealt under the old wording (before 2026-12-13.1) gets its
              own note, because its words still say "fewer than" and fill on the number. */}
          {card.pushesFill && (phase === 'pretip' || phase === 'live' || phase === 'pending') && (
            <>
              {card.libraryVersion >= REWORDED_FROM && card.cells.some((c) => !c.free && c.exactFill === 'tie') && (
                <p className="sqb-band">Where a square says “(a tie counts)”, a tie fills it.</p>
              )}
              {card.libraryVersion < REWORDED_FROM && card.cells.some((c) => !c.free && c.exactFill !== null) && (
                <p className="sqb-band">
                  This card was dealt with our older wording. A square that says “more
                  than” or “fewer than” a number also fills on exactly that number, and a
                  square about one side leading or having more also fills on a tie.
                </p>
              )}
            </>
          )}
          {phase === 'pending' && (
            <div className="sqb-band sqb-band--pending">
              <p>
                Final — waiting on the box score.{' '}
                {resolution?.unresolvable ? squareBingoUnresolvableLabel(resolution.unresolvable) : ''}
              </p>
              <button type="button" className="link-btn" onClick={onCheckAgain} disabled={checking}>
                {checking ? 'Checking…' : 'Check again'}
              </button>
            </div>
          )}
          {phase === 'off' && (
            <p className="sqb-band">
              This game is {event.status === 'postponed' ? 'postponed' : 'canceled'}. Your
              card is held; nothing settles unless the game is played.
            </p>
          )}
          {/* The points decision, from the API's points block (square-bingo-points.ts).
              Shown whatever the phase: a paid card whose bingo was corrected away has
              no wins to show, and this line is what explains it. */}
          {pointsLine && (
            <p className={`sqb-band sqb-band--points${pointsLine.tone === 'won' ? ' sqb-band--points-won' : ''}`} role="status">
              {pointsLine.text}
            </p>
          )}
          {/* Share Studio (SHARE_STUDIO_ENABLED): a paid card can be a brag card. The API
              checks again that it is this fan's own winning card. */}
          {card && points?.state === 'paid' && (
            <MakePictureButton query={{ kind: 'brag_bingo', card: card.id }} label="Brag about it" />
          )}
          {/* HOW TO WIN (square-bingo-how-to-win.ts), then FOUR CORNERS AT HALFTIME
              (square-bingo-four-corners.ts): at the break each corner's result in words. Shown whatever the phase: a halftime
              decision stands at the final. */}
          {fcLine && fourCorners && (
            <div className={`sqb-band sqb-band--fc sqb-band--fc-${fcLine.tone}`} role="status">
              <p>{fcLine.text}</p>
              {fourCorners.status !== 'waiting' && fourCorners.status !== 'cannot-win' && (
                <ul className="sqb-fc__list">
                  {fourCorners.corners.map((c) => {
                    const cell = card.cells[c.index];
                    return (
                      <li key={c.index} className={`sqb-fc__item sqb-fc__item--${c.result ?? 'waiting'}${c.counted ? ' sqb-fc__item--counted' : ''}`}>
                        <span className="sqb-fc__name">{cell && !cell.free ? cell.short : c.squareId}</span>
                        <span className="sqb-fc__state">{cornerWords(c)}</span>
                        {c.result === 'unchecked' && c.whyNotChecked && <span className="sqb-fc__why">{c.whyNotChecked}</span>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
          {phase === 'final' && resolution && <SquareWins card={card} resolution={resolution} />}
          {(points?.state === 'paid' || (phase === 'final' && resolution && squareBingoPatternsKnown(card) && squareBingoWins(card, resolution).length > 0)) && (
            <InviteOffer token={token} after="bingo" />
          )}
          {phase === 'final' && resolution && (
            <p className="sqb-band sqb-band--final">
              {resolution.hits} hit · {resolution.misses} missed
              {exactSummary(card, resolution)}
              {resolution.voids - waitingSquares > 0 && ` · ${resolution.voids - waitingSquares} void`}
              {waitingSquares > 0 && ` · ${waitingSquares} waiting on the score by ${card.league === 'nhl' ? 'period' : 'quarter'}`}
            </p>
          )}

          <div className="sqb-card">
            <SquareCard card={card} resolution={resolution} phase={phase} selected={selected} onSelect={setSelected} live={live} />
            <SquareDetail card={card} resolution={resolution} phase={phase} selected={selected} live={live} teams={{ home, away }} />
          </div>

          {card.cells.some((c) => !c.free && c.squareId === FOURTH_QUARTER_SQUARE) && (
            <p className="sqb-fineprint">Overtime isn’t part of the fourth quarter. Every square that isn’t about a quarter counts it.</p>
          )}
          {card.league === 'nhl' && (
            <p className="sqb-fineprint">A shootout win counts as one goal for the winning team, and for no player. Overtime isn’t part of the third period. Every square that isn’t about a period counts it.</p>
          )}
          <SquarePatterns card={card} resolution={resolution} phase={phase} />
          <SquareList card={card} resolution={resolution} phase={phase} live={live} teams={{ home, away }} />

          <p className="sqb-fineprint">
            <Link href="/arena/square-bingo">All my bingo cards</Link>
          </p>
          <p className="sqb-fineprint">
            {points && points.state !== 'not_eligible'
              ? 'Free play. Winning cards earn points (no cash value). '
              : 'Free play · points only · no cash value. '}
            {resultsFinePrint(fourCorners, hasLive, live?.sport)} Tapping a square only shows it.
          </p>
        </>
      )}
    </main>
  );
}
