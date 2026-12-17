'use client';

// ============================================================================
// /arena/call — THE CORRESPONDENT'S CALL. The third address in the Arena, and
// the only weekly one: one covered local game, a five-question card filed by
// Thursday, answers locked at kickoff, graded from the stands.
//
// ONE READ, AND IT IS THE WHOLE SURFACE. The Oracle page makes three reads and
// the Trail four, because both have history, boards and (for the Trail) a map to
// hang beside the game. This game HAS no other fan routes: no leaderboard, no
// history, and no answer distribution — the last of those is a deliberate
// refusal rather than a gap (see the api.ts header). So there is nothing here to
// fail independently of the card, and no section that could self-hide. One
// gating read, one error box.
//
// ----------------------------------------------------------------------------
// NO POLLING — the one place this surface diverges from its two siblings, and it
// is a divergence with a reason rather than an omission.
//
//   Both daily games poll at 30s BECAUSE THE SPLIT MOVES: the crowd picking is
//   the only live thing on those cards and it is the thing worth watching. This
//   card publishes no split and never will pre-lock. The only figure that moves
//   while it is open is the pot's entrant count, over a window measured in DAYS.
//
//   And there is a cost the daily games do not have: a poll landing mid-answer
//   would replace `current` under a draft that lives only in React state, with
//   no partial save anywhere to recover it from. Re-reading every 30 seconds to
//   watch a number tick up, at the risk of the fan's unsent work, is a bad trade.
//
//   So: one read on mount, myEntry folded from the submit response, and ONE
//   re-read at the moment the countdown crosses the lock — without it the card
//   would sit there with a live submit button over a game that has started.
// ----------------------------------------------------------------------------
//
// NO EARN TOAST, for the same reason the Oracle and the Trail fire none: every
// point this game pays — participation, per-correct, the Golden Whistle, the pot
// — is paid at GRADING, in a transaction this client never observes. A toast at
// file time would promise money nobody has decided yet. Nothing here calls
// applyBalance.
//
// NO STREAK CHIP ANYWHERE. `streaks` is null on this endpoint by design (a
// weekly game cannot use the daily gap arithmetic without burning a fan's
// freezes every Monday), so there is no rail, no chip, and no placeholder.
// ============================================================================

import { BackLink } from '../../back-link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { loginHrefHere } from '../../safe-next';
import { useAuth } from '../../auth-context';
import { useAgeGate } from '../../age-gate';
import { AccessDenied } from '../../nav';
import { HowToPlay, Pays, PaysList } from '../how-to-play';
import { canAccess } from '../../roles';
import { CallSheet, PotBlock } from './answer-sheet';
import {
  entryRefusal,
  getCallCurrent,
  submitCallEntry,
  CallCurrent,
  CallEntryInput,
  CallEntryResult,
  CoveringThisGameError,
  callPhase,} from '../../api';
import { fanError } from '../../fan-error';

export default function CallPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { token, user } = useAuth();
  const { runGated } = useAgeGate();
  const allowed = canAccess(user?.roles ?? [], pathname);

  const [current, setCurrent] = useState<CallCurrent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saved, setSaved] = useState<CallEntryResult | null>(null);

  // The countdown clock, ticked here rather than inside the card so this surface
  // runs ONE timer — the same timer that has to notice the lock.
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    if (!token) return;
    setCurrent(await getCallCurrent(token));
  }, [token]);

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
        const next = await getCallCurrent(token);
        if (!cancelled) {
          setCurrent(next);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Failed to reach the press box',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, router, allowed]);

  // ---- The clock, and the single re-read at the lock.
  //
  // Runs at 1s while the card is open, because the last minute before kickoff is
  // the one that matters and a minute-granularity clock would sit on "Locks in
  // 1m" for sixty seconds — the same reasoning the Oracle's card uses.
  //
  // The crossing fires ONCE, guarded by a ref rather than by state: a re-read
  // that lands slowly must not let a second tick queue a second one, and the
  // guard must survive the re-render the response causes.
  const call = current?.call ?? null;
  const locksAt = call?.locksAt ?? null;
  const ticking = call !== null && !call.locked && call.status === 'published';
  const crossed = useRef(false);
  useEffect(() => {
    crossed.current = false;
  }, [locksAt]);
  useEffect(() => {
    if (!ticking || !locksAt) return;
    const lockMs = new Date(locksAt).getTime();
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (!crossed.current && Number.isFinite(lockMs) && t >= lockMs) {
        crossed.current = true;
        // One re-read, so the card flips to its locked reading instead of
        // leaving a live "Lock in my card" button over a game in progress. A
        // failure here leaves what's on screen; the fan's next visit corrects it.
        void load().catch(() => {});
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [ticking, locksAt, load]);

  async function onSubmit(input: CallEntryInput) {
    if (!token || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      // Through the 18+ gate — see age-gate.tsx. An un-attested fan is prompted
      // and, on affirming, the whole card is filed for them on the retry.
      const result = await runGated(() => submitCallEntry(token, input));
      setSaved(result);
      // Fold the filed card in without a round trip — the response carries the
      // authoritative entry, and it is the only thing about the read that
      // changed. The pot's entrant count moved too if this was a FIRST card, so
      // nudge it locally rather than re-reading the whole surface for one
      // entrant's worth of purse. THE RATE COMES OFF THE WIRE and is never
      // written down here: it is snapshotted per card and has already moved once
      // (5 to 2), so a hardcoded figure would be a lie on every card published
      // either side of the change.
      //
      // TWO FIELDS MOVE, AND `projectedPoints` IS NOT ONE OF THEM. The write
      // path returns the FAN-SAFE entry shape (no outcome, no grading half), and
      // a submission can only land on an open card, so 'pending' is the only
      // outcome it could have. The purse this client renders is `points`, so
      // that is the one bumped; projectedPoints is a field this surface never
      // reads and therefore must not write, or the two would drift apart here
      // and nowhere else.
      setCurrent((prev) =>
        prev
          ? {
              ...prev,
              myEntry: { ...result.myEntry, outcome: 'pending' },
              call:
                prev.call && !result.replaced
                  ? {
                      ...prev.call,
                      pot: {
                        ...prev.call.pot,
                        entrants: prev.call.pot.entrants + 1,
                        points:
                          prev.call.pot.points + prev.call.pot.perEntrantPoints,
                      },
                    }
                  : prev.call,
            }
          : prev,
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not file your card';
      setSubmitError(message);
      // ----------------------------------------------------------------------
      // THE COVERING REFUSAL GETS NO RE-READ, AND THIS GUARD RUNS FIRST.
      //
      // It matters more here than on either daily game. `load()` replaces
      // `current` wholesale, and on THIS surface the fan's five answers live
      // only in React state with no partial save anywhere to recover them from
      // (the same reason this page doesn't poll — see the header). A correspondent
      // assigned to the game between the render and the tap would lose a filled-in
      // card to a reload that told them nothing the error slot isn't already
      // saying. They cannot file it either way; there is no reason to also take
      // their work.
      //
      // Guarded on the TYPE, never on the message. The covering error carries no
      // status prefix today, so a string test would pass by accident rather than
      // by intent — and would start reloading the moment that formatting changed.
      // ----------------------------------------------------------------------
      if (err instanceof CoveringThisGameError) return;
      // A 409 or 404 means the SCREEN IS STALE, not that the fan did something
      // wrong: kickoff passed between the render and the tap, or the card was
      // graded/voided under them. Re-read so the card catches up instead of
      // leaving a live submit button over a closed one.
      //
      // Their previous entry is untouched either way — the whole write is one
      // transaction, so a fan who tries to change their mind at kickoff keeps
      // the card they had.
      if (message.startsWith('409') || message.startsWith('404')) {
        void load().catch(() => {});
      }
    } finally {
      setSubmitting(false);
    }
  }

  // THE PHASE GATE, derived here because the LAYOUT depends on it -- see the
  // long note at the rail. `callPhase` is the shared pure helper from api.ts
  // (status + locked, three lines), not a second derivation of the same fact.
  const potBeside =
    current?.call != null &&
    (callPhase(current.call) === 'open' || callPhase(current.call) === 'locked');

  if (!token) return null;
  if (!allowed) return <AccessDenied />;

  return (
    <main className="feed-home call-page">
      {/* ---- THE CONTENT COLUMN. The page itself now runs the full width and
          THIS carries the measure, which is the whole point: the header row
          above is outside it, so the global nav gets the window rather than
          whatever cap this page's content happens to want. That coupling is
          RESOLVER_TICKETS.md W1 -- WHICH HAS SINCE LANDED IN FULL: the header
          is rendered once in app/layout.tsx now, outside every page's <main>
          (site-header.tsx), so no page's cap can reach the nav on any route.

          THE COLUMN STAYS, and its reason is now the second half of that
          sentence rather than the first. It arrived as the Arena's own interim
          answer to W1; what it does on its own merits is hold the cards to a
          readable measure on a wide screen, which is what `main`'s cap used to
          do for them. Deleting it would widen the cards, not the nav.

          The content geometry is unchanged -- these blocks are vertical stacks
          and a centred column is what they want. Nothing here makes the Arena
          stop looking like a column; that is W2. ---- */}
      <div className={`arena-col ${potBeside ? 'arena-col--call' : 'arena-col--sheet'}`}>

      <div className="page-head">
        <div>
          <h1 className="row-title page-head__title">The Correspondent&apos;s Call</h1>
          {/* Deliberately says "each week" rather than "this week", and BOTH
              halves of that are load-bearing now.

              The read hands back the most recently published Call, which can sit
              on EITHER side of the fan's own week — last week's graded card on a
              Monday, or a card published ahead of its week on the Sunday before.
              "This week" would be wrong in both directions.

              And "each week" is not merely the safe wording, it is the true one:
              the cadence is the proposition. One game a week, chosen by someone
              who was there. The standfirst describes the PROMISE, and the card's
              kicker below it is what names the particular week — which is why
              this line needs no dateline and must not grow one. */}
          <p className="page-rules">
            Each week one local game, and five questions only someone in the
            building can answer. Beat the room and the pot is yours to split.
          </p>
        </div>
        <div className="masthead-actions">
          <BackLink fallbackHref="/arena" fallbackLabel="the Arena" className="link-btn" />
        </div>
      </div>

      {loading && <div className="card muted">Raising the press box…</div>}
      {error && <div className="error">{fanError(error)}</div>}

      {!loading && !error && current && (
        <>
          {/* ============================================================
              THE POT SITS BESIDE THE QUESTIONS, AND ONLY SOMETIMES.

              The sheet is the decision; the purse is what a fan checks WHILE
              deciding, so it belongs in the rail rather than below a sheet you
              have to scroll past it to reach.

              !! THE RAIL IS CONDITIONAL, AND THAT IS NOT AN OVERSIGHT !!
              If you are here to tidy an inconsistent-looking layout into an
              unconditional two-column grid, read this first.

              THE RULE: the settled purse must never sit beside the fan's
              receipt. On a GRADED card the sheet becomes an answer key and a
              scorecard -- what you got right, what you were paid -- and putting
              the pot next to that turns "here is the purse" into a comment on
              the fan's own result. The gate this page now carries used to live
              inside CallSheet, on the line that rendered PotBlock; it moved WITH
              the block rather than being left behind, because the rule is about
              WHEN the pot may appear and moving WHERE it appears does not
              retire it.

              AND SEPARATELY: a rail rendered on a graded card would be EMPTY,
              which is its own bug even if the rule above did not exist. So the
              graded and voided cards collapse to one column -- the sheet at its
              own measure, no empty gutter beside it.

              The column widens only when there are two columns to hold: the
              sheet keeps the 760px it has today, and the wider `--call` class
              exists so the rail is added BESIDE it rather than taken out of it.
              ============================================================ */}
          {potBeside ? (
            <div className="fgrid">
              <div className="fmain">
                <CallSheet
                  weekStart={current.weekStart}
                  call={current.call}
                  myEntry={current.myEntry}
                  settlement={current.settlement}
                  payouts={current.payouts}
                  now={now}
                  onSubmit={onSubmit}
                  submitting={submitting}
                  submitError={submitError}
                  saved={saved}
                  covering={entryRefusal(current.entry, 'GET /arena/call/current')}
                />
              </div>

              <div className="frail">
                <PotBlock pot={current.call!.pot} open={callPhase(current.call!) === 'open'} />
              </div>
            </div>
          ) : (
            <CallSheet
              weekStart={current.weekStart}
              call={current.call}
              myEntry={current.myEntry}
              settlement={current.settlement}
              payouts={current.payouts}
              now={now}
              onSubmit={onSubmit}
              submitting={submitting}
              submitError={submitError}
              saved={saved}
              covering={entryRefusal(current.entry, 'GET /arena/call/current')}
            />
          )}

          <HowToPlay
            short={
              <>
                One local game a week, five questions, and a pot that grows with the
                number of people playing.
              </>
            }
          >
            <p>
              Each week one game gets a card of five questions, written by the
              correspondent who is actually at it. You answer all five before kickoff.
              Filing a card pays whatever happens next.
            </p>
            <PaysList>
              <Pays what="File a full card before kickoff" value="5" />
              <Pays what="Each answer you get right" value="20" />
              <Pays what="All five right &mdash; the Golden Whistle" value="100" />
            </PaysList>
            <p>
              On top of that there is a pot. It starts at 500 and grows with the size
              of the field up to 5,000, plus 2 credits for every card entered.
            </p>
            <p>
              How the pot splits depends on how many people played. Under 10 cards,
              the single top score takes it. 10 to 49, the top scores split it. 50 or
              more, it splits three ways by score &mdash; 50%, 30%, 20%. Bands nobody
              reaches fold back into the ones above. Everyone tied at a score splits
              that share evenly.
            </p>
            <p>
              If nobody gets a single answer right, the pot pays nothing that week and
              everyone keeps their 5.
            </p>
          </HowToPlay>

          <p className="call-fineprint">
            Points only · no cash value · never redeemable. The Call pays when
            the correspondent grades it, not when you file.
          </p>
        </>
      )}
      </div>
    </main>
  );
}
