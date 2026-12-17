'use client';

// ============================================================================
// /arena/call/compose/:callId — THE COMPOSE TOOL. Five questions, a tiebreaker,
// and a publish, in under five minutes on a phone on a Thursday night.
//
// The budget is a product requirement, and three decisions carry it:
//
//   1. THE TEMPLATE PICKER IS THE SERVER'S OWN LIST. `availableTemplates` comes
//      down already filtered to this game's sport, so nothing here can offer a
//      three-pointers question on a football card and nothing has to be kept in
//      sync with the backend's applicability rules.
//
//   2. PICKING A TEMPLATE FILLS ITS PARAMETERS IN. A slot that lands with an
//      empty required number costs a keyboard, and five of those is the budget.
//      Defaults are sport-aware starting points a correspondent EDITS — see
//      app/arena/call/templates.ts.
//
//   3. THE TIEBREAKER IS THREE CHIPS. It is the only free-text field in the
//      flow, and free text on a phone is where five minutes go.
//
// ONE SAVE, AND IT IS THE WHOLE CARD. PUT questions is a REPLACE: the backend
// deletes every question on the Call and re-inserts exactly what is sent. So the
// five slots live in React state and one button writes them. There is no
// per-slot save and there must never be one — a slot-shaped write against a
// whole-card endpoint deletes the other four.
//
// NO SEPARATE PREVIEW ROUND TRIP. The save response carries the server-rendered
// prompts, the generated options AND the publish checklist, so proofreading is a
// re-render rather than a request. GET preview is used once, for a session that
// arrives cold.
//
// ----------------------------------------------------------------------------
// A CARD LOADED COLD IS EDITABLE, and the slots REHYDRATE to make it so.
//
// preview() runs its questions through fanQuestionView PLUS `params` — what the
// correspondent actually typed. So a session that reopens a half-written card
// puts the real numbers back in the form rather than reading the prose and
// guessing at them, and slot 4 can be fixed without slots 1-3 being touched.
//
// THAT IS WHAT MAKES A WHOLE-CARD REPLACE SAFE HERE, and it is the only thing
// that does. The write DELETES every question and re-inserts what is sent, so
// the invariant this screen must hold is: every slot on screen holds what the
// server holds, until a human changes one. Rehydration establishes it at load;
// re-sending an untouched slot is then a no-op rather than a silent rewrite of
// a question that was already right.
//
// This is why there is no read-only branch and no "rewrite the card" reset. Both
// existed only because params did not come down, and both cost a correspondent
// the four questions they had already written.
// ----------------------------------------------------------------------------
// ============================================================================

import { BackLink } from '../../../../back-link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, usePathname } from 'next/navigation';
import { loginHrefHere } from '../../../../safe-next';
import { useAuth } from '../../../../auth-context';
import { AccessDenied } from '../../../../nav';
import { canAccess } from '../../../../roles';
import { CallStaffShell, NotYourCall, formatKickoff, relativeTo } from '../../staff';
import {
  CALL_TEMPLATE_FORMS,
  buildCallParams,
  duplicateFixedTemplateWarnings,
  numericTiebreakerWarning,
  tiebreakerSuggestions,
  validateCallParams,
  CallComposeContext,
} from '../../templates';
import {
  getCallPreview,
  saveCallQuestions,
  publishCall,
  callComposeErrorSlot,
  callStatusLabel,
  callWeekLabel,
  isCallForbidden,
  points,
  CallComposedQuestion,
  CallOption,
  CallPreview,
  CallPublishable,
  CallQuestionInput,
  CallTemplateChoice,
  CallTemplateId,
} from '../../../../api';

const SLOTS = 5;

// One slot as the composer is holding it. `templateId: null` is an empty slot,
// which is legal to save (fewer than five is a draft) and illegal to publish.
type Slot = {
  templateId: CallTemplateId | null;
  params: Record<string, unknown>;
};

const EMPTY_SLOTS: Slot[] = Array.from({ length: SLOTS }, () => ({
  templateId: null,
  params: {},
}));

// What the server last stored for a slot, keyed by index — the authoritative
// text. A slot whose current template+params still match this is SAVED and shows
// the server's prompt; one that differs is unsaved and shows the local preview.
type SavedSlot = {
  templateId: CallTemplateId;
  params: Record<string, unknown>;
  prompt: string;
  options: CallOption[];
};

// Comparing params by shape rather than by key order, which is what
// JSON.stringify would do to `{team, edges}` vs `{edges, team}`.
function sameParams(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  if (ka.length !== kb.length) return false;
  return ka.every((k, i) => kb[i] === k && JSON.stringify(a[k]) === JSON.stringify(b[k]));
}

// ---------------------------------------------------------------------------
// ONE SLOT.
//
// 56px targets throughout, matching the fan sheet — the same thumb is doing both
// jobs, and this one is being done standing up.
// ---------------------------------------------------------------------------
function SlotEditor({
  slot,
  index,
  templates,
  ctx,
  flagged,
  saved,
  busy,
  blockRef,
  onPick,
  onParams,
}: {
  slot: Slot;
  index: number;
  templates: CallTemplateChoice[];
  ctx: CallComposeContext;
  // This slot is the one the last 400 named.
  flagged: boolean;
  // The server's own rendering, when the slot is saved and unchanged since.
  saved: SavedSlot | null;
  busy: boolean;
  blockRef: (el: HTMLLIElement | null) => void;
  onPick: (templateId: CallTemplateId) => void;
  onParams: (params: Record<string, unknown>) => void;
}) {
  // The picker is open while nothing is chosen, and reopens on "Change".
  const [picking, setPicking] = useState(slot.templateId === null);
  // TRACKS THE SLOT IN BOTH DIRECTIONS, which matters now that a template can
  // arrive without anyone tapping this picker: a rehydrated slot is one whose
  // template came from the server, and nothing local would otherwise close the
  // picker sitting over its filled-in form. "Change" is unaffected — it opens
  // the picker without touching templateId, so this does not fire and stomp it.
  useEffect(() => {
    setPicking(slot.templateId === null);
  }, [slot.templateId]);

  const form = slot.templateId ? CALL_TEMPLATE_FORMS[slot.templateId] : null;
  const problem = slot.templateId ? validateCallParams(slot.templateId, slot.params) : null;
  // Saved and untouched -> show what the SERVER wrote. Otherwise the local
  // mirror, which is a preview and never a payload.
  const rendered =
    saved && slot.templateId === saved.templateId && sameParams(slot.params, saved.params)
      ? { prompt: saved.prompt, options: saved.options, fromServer: true }
      : form
        ? { ...form.preview(slot.params, ctx), fromServer: false }
        : null;

  function setNumber(key: string, raw: string) {
    // '' clears the key rather than writing NaN — validateCallParams then says
    // "required", which is the honest reading of an emptied field.
    const next = { ...slot.params };
    if (raw.trim() === '') delete next[key];
    else next[key] = Number(raw);
    onParams(next);
  }

  function setEdge(which: 0 | 1, raw: string) {
    const current = Array.isArray(slot.params.edges) ? [...slot.params.edges] : [];
    current[which] = raw.trim() === '' ? undefined : Number(raw);
    onParams({ ...slot.params, edges: current });
  }

  const edges = Array.isArray(slot.params.edges) ? slot.params.edges : [];

  return (
    <li ref={blockRef} className={`call-q compose-slot${flagged ? ' call-q--flagged' : ''}`}>
      <div className="call-q__head">
        <span className="call-q__slot">{index + 1}</span>
        <p className="call-q__prompt">
          {form ? form.id.replace(/_/g, ' ') : 'Choose a question'}
        </p>
        {form && !picking && (
          <button
            type="button"
            className="link-btn compose-slot__change"
            disabled={busy}
            onClick={() => setPicking(true)}
          >
            Change
          </button>
        )}
      </div>

      {picking && (
        <div className="compose-picker">
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`console-chip${slot.templateId === t.id ? ' console-chip--on' : ''}`}
              disabled={busy}
              onClick={() => {
                onPick(t.id);
                setPicking(false);
              }}
            >
              {/* The catalog prefix ("T3 - ") is bookkeeping, not copy. */}
              {t.label.replace(/^T\d+\s*-\s*/, '')}
              {t.pushPossible && (
                <span className="compose-push-flag" title="This one can push">
                  ·P
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {form && (
        <>
          <p className="compose-slot__hint">{form.hint}</p>

          {form.fields.length > 0 && (
            <div className="compose-params">
              {form.fields.map((field) => {
                if (field.kind === 'number') {
                  return (
                    <label key={field.key} className="compose-param">
                      <span className="compose-param__label">{field.label}</span>
                      <span className="compose-param__row">
                        <input
                          type="number"
                          inputMode="numeric"
                          step="1"
                          min={field.min}
                          max={field.max}
                          value={
                            typeof slot.params[field.key] === 'number'
                              ? String(slot.params[field.key])
                              : ''
                          }
                          disabled={busy}
                          onChange={(e) => setNumber(field.key, e.target.value)}
                          onFocus={(e) => e.target.select()}
                        />
                        <span className="compose-param__unit">{field.unit}</span>
                      </span>
                    </label>
                  );
                }
                if (field.kind === 'edges') {
                  return (
                    <div key={field.key} className="compose-param">
                      <span className="compose-param__label">
                        {field.label}{' '}
                        <span className="muted">
                          (three bands, from {field.floor})
                        </span>
                      </span>
                      <span className="compose-param__row">
                        <input
                          type="number"
                          inputMode="numeric"
                          step="1"
                          aria-label="First bucket edge"
                          value={typeof edges[0] === 'number' ? String(edges[0]) : ''}
                          disabled={busy}
                          onChange={(e) => setEdge(0, e.target.value)}
                          onFocus={(e) => e.target.select()}
                        />
                        <span className="compose-param__unit">and</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          step="1"
                          aria-label="Second bucket edge"
                          value={typeof edges[1] === 'number' ? String(edges[1]) : ''}
                          disabled={busy}
                          onChange={(e) => setEdge(1, e.target.value)}
                          onFocus={(e) => e.target.select()}
                        />
                      </span>
                    </div>
                  );
                }
                return (
                  <div key={field.key} className="compose-param">
                    <span className="compose-param__label">{field.label}</span>
                    <span className="compose-param__row">
                      {(['home', 'away'] as const).map((side) => (
                        <button
                          key={side}
                          type="button"
                          className={`console-chip${
                            slot.params.team === side ? ' console-chip--on' : ''
                          }`}
                          disabled={busy}
                          onClick={() => onParams({ ...slot.params, team: side })}
                        >
                          {side === 'home' ? ctx.homeTeam : ctx.awayTeam}
                        </button>
                      ))}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* WHAT THE FAN WILL READ. Server text once saved, the local mirror
              while typing — the distinction is drawn on screen rather than
              hidden, because one of them is authoritative and the other is a
              guess this client is making about the server's renderer. */}
          {rendered && (
            <div className="compose-preview">
              <span className="compose-preview__label">
                {rendered.fromServer ? 'Filed ✓' : 'Fans will read'}
              </span>
              <p className="compose-preview__prompt">{rendered.prompt}</p>
              <div className="compose-preview__opts">
                {rendered.options.map((o) => (
                  <span key={o.key} className="compose-preview__opt">
                    {o.label}
                  </span>
                ))}
              </div>
            </div>
          )}

          {problem && <p className="compose-slot__problem">{problem}</p>}
        </>
      )}
    </li>
  );
}

// ---------------------------------------------------------------------------
// THE PAGE
// ---------------------------------------------------------------------------
export default function CallComposePage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ callId: string }>();
  const callId = params.callId;
  const { token, user } = useAuth();
  const allowed = canAccess(user?.roles ?? [], pathname);

  const [card, setCard] = useState<CallPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // The 403 from assertCanCompose — a state, not a failure. See NotYourCall.
  const [forbidden, setForbidden] = useState<string | null>(null);

  const [slots, setSlots] = useState<Slot[]>(EMPTY_SLOTS);
  const [tiebreaker, setTiebreaker] = useState('');
  // Slots the server has stored, keyed by index — filled at LOAD from the
  // preview and refilled by every save. A slot present here and unchanged since
  // renders the server's own text rather than this client's mirror of it.
  const [savedSlots, setSavedSlots] = useState<Record<number, SavedSlot>>({});
  // How many questions the card arrived holding. Zero is a fresh card; anything
  // else is one being picked back up, and the difference is worth a sentence.
  const [filedCount, setFiledCount] = useState(0);

  const [publishable, setPublishable] = useState<CallPublishable | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [flagged, setFlagged] = useState<number | null>(null);
  const [published, setPublished] = useState(false);

  // One ref per slot, so a slot-named 400 can be scrolled to. An error at the
  // bottom of a five-slot scroll is an error nobody acts on — the same reason
  // the fan sheet keeps these.
  const slotRefs = useRef<Array<HTMLLIElement | null>>([]);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    // A minute is plenty: the only clock on this screen is "kickoff in 2 days".
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    setForbidden(null);
    try {
      const preview = await getCallPreview(token, callId);
      setCard(preview);
      setPublishable(preview.publishable);
      setTiebreaker(preview.tiebreaker?.prompt ?? '');

      // REHYDRATE. Every stored question goes back into ITS OWN slot — placed by
      // q.index rather than by array order, so a card written into slots 1, 2
      // and 4 comes back with the gap exactly where the correspondent left it
      // and a save re-sends those same indexes.
      //
      // Built fresh rather than mapped off EMPTY_SLOTS: that const is shared
      // module state and the slots below are held by reference.
      const rehydrated: Slot[] = Array.from({ length: SLOTS }, () => ({
        templateId: null,
        params: {},
      }));
      const filed: Record<number, SavedSlot> = {};
      for (const q of preview.questions) {
        // A card holding more questions than this form has slots is not a thing
        // the backend can produce (publish demands exactly five and save is
        // index-bounded). Skipped rather than written past the end of the array,
        // because the failure if it ever happens should be a missing slot and
        // not a corrupted one.
        if (q.index < 0 || q.index >= SLOTS) continue;
        rehydrated[q.index] = { templateId: q.templateId, params: q.params };
        // The server's own rendering of that slot, which is what makes it read
        // "Filed ✓" instead of showing this client's guess at the same text.
        filed[q.index] = {
          templateId: q.templateId,
          params: q.params,
          prompt: q.prompt,
          options: q.options,
        };
      }
      setSlots(rehydrated);
      setSavedSlots(filed);
      setFiledCount(preview.questions.length);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to open the card';
      if (isCallForbidden(message)) setForbidden(message.replace(/^403\s*/, ''));
      else setError(message);
    } finally {
      setLoading(false);
    }
  }, [token, callId]);

  useEffect(() => {
    if (!token) {
      router.replace(loginHrefHere());
      return;
    }
    if (!allowed) return;
    void load();
  }, [token, router, allowed, load]);

  // !! RAW NAMES ON PURPOSE. DO NOT SWAP IN homeInstitution HERE. !!
  // This context is interpolated into the question text by the templates
  // (`Who wins: ${ctx.awayTeam} or ${ctx.homeTeam}?`) and that text is SAVED as
  // call_questions.prompt, then graded against. It is a write, not a render --
  // every prompt already in the table carries the raw name, so relabelling here
  // would make one card's five questions disagree with each other and with the
  // ones stored before it. The card's matchup LINE is labelled server-side
  // instead; see CallEventInfo in api.ts. RESOLVER_TICKETS.md E8.
  const ctx: CallComposeContext | null = useMemo(() => {
    if (!card?.event.homeTeam || !card.event.awayTeam) return null;
    return {
      sport: card.event.sport,
      homeTeam: card.event.homeTeam,
      awayTeam: card.event.awayTeam,
    };
  }, [card]);

  function pickTemplate(index: number, templateId: CallTemplateId) {
    if (!card) return;
    setNotice(null);
    setFlagged(null);
    setSlots((prev) =>
      prev.map((s, i) =>
        i === index
          ? {
              templateId,
              // Defaults on pick — the whole point of the picker being one tap
              // rather than a tap plus a keyboard. A template CHANGE also drops
              // the old template's params, which matters: every schema is
              // .strict(), so a leftover key would be a 400.
              params: CALL_TEMPLATE_FORMS[templateId].defaults(card.event.sport),
            }
          : s,
      ),
    );
  }

  function setSlotParams(index: number, next: Record<string, unknown>) {
    setNotice(null);
    setSlots((prev) => prev.map((s, i) => (i === index ? { ...s, params: next } : s)));
  }

  // The slots that are actually filled in, as the wire wants them. Their INDEX
  // is their position on screen, so a gap stays a gap rather than shifting the
  // questions below it up.
  const filled = slots
    .map((s, index) => ({ s, index }))
    .filter(({ s }) => s.templateId !== null);

  const slotProblems = filled
    .map(({ s, index }) => ({
      index,
      problem: validateCallParams(s.templateId!, s.params),
    }))
    .filter((p) => p.problem !== null);

  const readyToPublish =
    filled.length === SLOTS && slotProblems.length === 0 && tiebreaker.trim().length > 0;

  // ---- THE ADVICE LIST. Two sources, one box, and NEITHER ONE GATES PUBLISH —
  // readyToPublish above does not mention this and must not learn to.
  //
  // OURS FIRST, because ours are about slots the composer is looking at right
  // now and update on every pick, while the server's describe the card as it was
  // last SAVED. Same box for both: a correspondent should not have to work out
  // which half of the stack noticed what in order to act on it.
  //
  // DEDUPED, because the two sources are allowed to overlap: nothing stops the
  // backend growing a warning that says what ours says, and the correspondent
  // should see one line rather than the same sentence twice under two authors.
  // It also keeps the list keyable by its own text.
  const numericPrompt = numericTiebreakerWarning(tiebreaker);
  const advice = [
    ...new Set([
      ...duplicateFixedTemplateWarnings(
        slots.map((s) => s.templateId),
        (id) => card?.availableTemplates.find((t) => t.id === id)?.label ?? id,
      ),
      // Read off the LIVE field rather than the saved prompt, like the check
      // above it: this one is worth catching before the save, not after. It
      // appears and disappears as the field is typed into, which is the correct
      // behaviour for advice about the field's current contents.
      //
      // Held in a const and wrapped in an array rather than spread straight from
      // the function: a bare `...(maybeString ?? [])` spreads a STRING INTO ITS
      // CHARACTERS, which typechecks perfectly and puts one letter per bullet on
      // screen.
      ...(numericPrompt ? [numericPrompt] : []),
      // ROLLOUT WINDOW ONLY — see the note at the render site and on
      // CallPublishable. Older pods send no `warnings` key at all.
      ...(publishable?.warnings ?? []),
    ]),
  ];

  function foldSaveResult(
    questions: CallComposedQuestion[],
    nextPublishable: CallPublishable,
  ) {
    const next: Record<number, SavedSlot> = {};
    for (const q of questions) {
      next[q.index] = {
        templateId: q.templateId,
        params: q.params,
        prompt: q.prompt,
        options: q.options,
      };
    }
    setSavedSlots(next);
    setPublishable(nextPublishable);
  }

  // The one write. Returns true so publish can chain off it without a second
  // button — see below.
  async function save(): Promise<boolean> {
    if (!token || busy) return false;
    setBusy(true);
    setSaveError(null);
    setNotice(null);
    setFlagged(null);
    try {
      const questions: CallQuestionInput[] = filled.map(({ s, index }) => ({
        index,
        templateId: s.templateId!,
        // Only the keys this template declares — .strict() on every schema.
        params: buildCallParams(s.templateId!, s.params),
      }));
      const result = await saveCallQuestions(token, callId, {
        questions,
        // undefined would leave the stored prompt alone; the composer's field is
        // the truth here, and an emptied field means "clear it".
        tiebreakerPrompt: tiebreaker.trim() === '' ? null : tiebreaker.trim(),
      });
      foldSaveResult(result.questions, result.publishable);
      setNotice(
        result.questions.length === SLOTS
          ? 'Card saved. Proofread the five below, then publish.'
          : `Saved ${result.questions.length} of ${SLOTS} questions. Finish the card to publish.`,
      );
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save the card';
      setSaveError(message);
      // The backend names the slot it choked on. Flag it and put it on screen —
      // both of this endpoint's slot-bearing errors are near-unreachable from
      // here (the picker is the server's own list, params are validated before
      // the PUT), so this is a backstop rather than a routine path.
      const slot = callComposeErrorSlot(message);
      if (slot !== null && slot >= 0 && slot < SLOTS) {
        setFlagged(slot);
        slotRefs.current[slot]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  // SAVE THEN PUBLISH, ONE TAP. Publishing off unsaved state is the mistake this
  // avoids: publish counts questions in its own transaction, so a composer who
  // filled the fifth slot and tapped Publish without saving would get "needs
  // exactly 5 questions (currently 4)" about a card they are looking at.
  //
  // A REHYDRATED CARD PUBLISHED UNTOUCHED still saves first, and that is fine
  // rather than wasteful: the replace re-inserts questions identical to the ones
  // it deleted. New row ids, same card — and nothing references a draft's
  // question ids, because no fan has answered one.
  async function saveAndPublish() {
    const ok = await save();
    if (!ok) return;
    setBusy(true);
    setSaveError(null);
    try {
      const result = await publishCall(token!, callId);
      setPublished(true);
      // Fold only the fields publishing MOVED. Not a spread of the whole
      // response: it carries the composer's question projection, and this state
      // holds the fan-exact one — merging them would put params-bearing rows
      // into a shape whose whole point is not having them.
      setCard((prev) =>
        prev
          ? {
              ...prev,
              status: result.status,
              publishesAt: result.publishesAt,
              locksAt: result.locksAt,
              pot: result.pot,
            }
          : prev,
      );
      setNotice(null);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to publish');
    } finally {
      setBusy(false);
    }
  }

  if (!token) return null;
  if (!allowed) return <AccessDenied />;

  const kickoff = card?.event.scheduledAt ?? null;
  const isAdminish = (user?.roles ?? []).some(
    (r) => r === 'admin' || r === 'regional_manager',
  );

  return (
    <CallStaffShell
      kicker={
        card
          ? `${callWeekLabel(card.weekStart)} · ${callStatusLabel(card.status)}`
          : "The Correspondent's Call"
      }
      title={card ? card.event.matchup : 'Compose the card'}
      standfirst={
        card ? (
          <>
            {card.event.venue ? `${card.event.venue} · ` : ''}
            {formatKickoff(kickoff)}
            {relativeTo(kickoff, now) ? ` · kickoff ${relativeTo(kickoff, now)}` : ''}
            {card.correspondent?.displayName
              ? ` · filed by ${card.correspondent.displayName}`
              : ''}
          </>
        ) : undefined
      }
      actions={
        // Editorial only: a field rep has no desk to go back to (they cannot
        // list Calls), so the link would be a 403 dressed as navigation.
        isAdminish ? (
          <BackLink fallbackHref="/arena/call/desk" fallbackLabel="Call desk" className="link-btn" />
        ) : undefined
      }
    >
      {loading && <div className="card muted">Opening the card…</div>}
      {error && <div className="error">{error}</div>}
      {forbidden && <NotYourCall detail={forbidden} />}

      {!loading && !forbidden && card && (
        <>
          {/* ================= COMPOSING IS OVER =================
              THREE ENDINGS, NOT ONE. This was a single catch-all on
              `status !== 'draft'`, which told a correspondent to "grade it from
              the stands once the game ends" on cards that were ALREADY graded and
              on cards voidCall had permanently closed. A settled card is not a
              live one, and a tool that says otherwise is telling a rep to go do
              work that no longer exists.

              THE LIVE BRANCH STAYS THE CATCH-ALL, deliberately: it excludes the
              two terminal states by name rather than listing the live ones, so a
              status added later lands on "the card is out of your hands" instead
              of rendering nothing at all. */}

          {/* ---- Live: composing is over, grading is next. ---- */}
          {(published ||
            (card.status !== 'draft' &&
              card.status !== 'graded' &&
              card.status !== 'voided')) && (
            <section className="card game compose-done">
              <span className="game-kicker">
                {published ? 'Published' : callStatusLabel(card.status)}
              </span>
              <h2>
                {published
                  ? 'The card is live.'
                  : 'This card has already been published.'}
              </h2>
              <p className="compose-done__note">
                Answers lock at kickoff — {formatKickoff(kickoff)}. Questions can
                no longer be rewritten: fans are answering these exact ones. Grade
                it from the stands once the game ends.
              </p>
              <div className="compose-done__links">
                <Link href={`/arena/call/grade/${callId}`} className="btn-inline">
                  Go to the grade sheet
                </Link>
                <Link href="/arena/call" className="link-btn">
                  See the fan card →
                </Link>
              </div>
            </section>
          )}

          {/* ---- Graded: the week is settled, and the only move left is a
                   correction. The grade sheet is still the right destination —
                   it opens in its regrade state — so the link stays and only the
                   prose changes. ---- */}
          {card.status === 'graded' && (
            <section className="card game compose-done">
              <span className="game-kicker">{callStatusLabel(card.status)}</span>
              <h2>This card has already been graded.</h2>
              <p className="compose-done__note">
                The week is settled: fans have their results and the card has
                finished paying. Questions cannot be rewritten — these are the
                ones that were answered and scored. If a verdict was wrong, fix it
                on the grade sheet: regrading pays the difference to whoever is
                owed more, and never takes points back.
              </p>
              <div className="compose-done__links">
                <Link href={`/arena/call/grade/${callId}`} className="btn-inline">
                  Go to the grade sheet
                </Link>
                <Link href="/arena/call" className="link-btn">
                  See the fan card →
                </Link>
              </div>
            </section>
          )}

          {/* ---- Voided: the week was washed and there is nothing left to do.
                   NO GRADE-SHEET LINK, and that is the point rather than an
                   omission: a voided card cannot be graded afterwards, so a
                   button pointing at the grade sheet would offer an action that
                   does not exist. "Nothing left to do" is said structurally, not
                   only in the prose. ---- */}
          {card.status === 'voided' && (
            <section className="card game compose-done">
              <span className="game-kicker">{callStatusLabel(card.status)}</span>
              <h2>This card was voided.</h2>
              <p className="compose-done__note">
                The week was washed: nothing was scored, and every entrant kept
                their participation points rather than playing for the pot.
                Questions cannot be rewritten, and a voided card cannot be graded
                afterwards — there is nothing left to do on this one.
              </p>
              <div className="compose-done__links">
                <Link href="/arena/call" className="link-btn">
                  See the fan card →
                </Link>
              </div>
            </section>
          )}

          {/* ---- The composer, only while it is still a draft. ---- */}
          {!published && card.status === 'draft' && (
            <>
              {/* Both team names are needed to RENDER a question; without them
                  the save 409s as a whole rather than per slot, so refuse up
                  front instead of after five slots of work. */}
              {!ctx ? (
                <div className="results-empty">
                  <p className="results-empty__title">This game needs both teams set</p>
                  <p className="results-empty__hint">
                    Questions are rendered from the team names — &ldquo;Who wins:
                    away or home?&rdquo; — so a game missing one has nothing to
                    render. Set both teams on the game, then come back.
                  </p>
                </div>
              ) : (
                <>
                  {/* ---- Picked back up, not started fresh. The slots below
                       already hold what the server holds — say so, because the
                       button underneath them rewrites the whole card and a
                       correspondent needs to know the four they didn't touch
                       are going back exactly as they were. ---- */}
                  {filedCount > 0 && (
                    <p className="compose-filed__note">
                      {filedCount} of {SLOTS} questions are already filed, and
                      they are loaded below with the numbers behind them. Edit any
                      slot you like — saving writes all five at once, so the ones
                      you leave alone go back unchanged.
                    </p>
                  )}

                  <ol className="call-qs">
                    {slots.map((slot, i) => (
                      <SlotEditor
                        key={i}
                        slot={slot}
                        index={i}
                        templates={card.availableTemplates}
                        ctx={ctx}
                        flagged={flagged === i}
                        saved={savedSlots[i] ?? null}
                        busy={busy}
                        blockRef={(el) => {
                          slotRefs.current[i] = el;
                        }}
                        onPick={(t) => pickTemplate(i, t)}
                        onParams={(p) => setSlotParams(i, p)}
                      />
                    ))}
                  </ol>

                  {/* ---- The tiebreaker: three chips, then the field. ---- */}
                  <div className="call-tb">
                    <span className="call-tb__label">Tiebreaker</span>
                    <div className="compose-tb__chips">
                      {tiebreakerSuggestions(card.event.sport).map((s) => (
                        <button
                          key={s}
                          type="button"
                          className={`console-chip${
                            tiebreaker === s ? ' console-chip--on' : ''
                          }`}
                          disabled={busy}
                          onClick={() => setTiebreaker(s)}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                    <input
                      className="call-tb__input"
                      value={tiebreaker}
                      placeholder="Or write your own…"
                      maxLength={200}
                      disabled={busy}
                      aria-label="Tiebreaker prompt"
                      onChange={(e) => setTiebreaker(e.target.value)}
                    />
                    {/* THE COMPOSER IS TOLD WHAT THIS FIELD NOW DECIDES. It
                        settles no money and never has, but it is no longer
                        decorative either: the closest guess takes Caller of the
                        Week, so the prompt has to be a number the whole room can
                        estimate and you can read off a scoreboard without
                        arguing about it. A QUESTION, NOT A NUMBER — this field
                        takes any string the backend will accept, and a card has
                        already gone out with "20" in it. */}
                    <p className="call-tb__hint">
                      Write it as a question. A number every fan can guess and
                      you can read off the scoreboard — the closest guess takes
                      Caller of the Week. It settles nothing about the money.
                    </p>
                  </div>

                  {/* ---- The checklist. Server copy, verbatim. ---- */}
                  {publishable && !publishable.ready && publishable.problems.length > 0 && (
                    <div className="compose-checklist">
                      <span className="console-label">Before this can publish</span>
                      <ul className="compose-checklist__list">
                        {publishable.problems.map((p) => (
                          <li key={p}>{p}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* ---- The advice. ALSO SERVER COPY AND VERBATIM, AND NOT A
                       BLOCKER — this is the one distinction the block exists to
                       make. `warnings` fires on a card that will publish
                       perfectly happily (today: a tiebreaker that reads like a
                       restatement of one of the five questions), so it is drawn
                       OUTSIDE the ready check, never touches readyToPublish, and
                       is styled away from the warn tokens the checklist uses.
                       Rendering it in the red box would train a correspondent to
                       hunt for a problem that isn't there, and rendering it not
                       at all would waste the one moment they can still act on
                       it. It shows on a ready card and an unready one alike:
                       there is no state in which the note stops being true.

                       TWO SOURCES FEED IT — the server's `warnings` and this
                       client's own duplicate-template check (see `advice`
                       above). They are not labelled by origin, because the
                       correspondent is not fixing a system, they are fixing a
                       card.

                       ROLLOUT WINDOW ONLY — DELETE THE `?.` ON `warnings` ONCE
                       THE API IS FULLY OUT. It is typed required and the type is
                       right: every current pod sends it. But it shipped in a
                       SEPARATE push from this client, so mid-deploy there is a
                       real window where this screen talks to an older pod that
                       has never heard of the field — and `.length` on that
                       undefined takes down the whole compose screen, mid-edit,
                       for a field whose entire job is to be optional advice.
                       This is not the house rule loosening (required fields are
                       read directly everywhere else in this file); it is one
                       guard with an expiry date on it. ---- */}
                  {advice.length > 0 && (
                    <div className="compose-advice">
                      <span className="console-label">Worth a second look</span>
                      <ul className="compose-advice__list">
                        {advice.map((w) => (
                          <li key={w}>{w}</li>
                        ))}
                      </ul>
                      <p className="compose-advice__note">
                        Advice, not a blocker — this card can publish as it
                        stands.
                      </p>
                    </div>
                  )}

                  {notice && !saveError && <div className="success">{notice}</div>}
                  {saveError && <div className="error">{saveError}</div>}

                  <div className="compose-actions">
                    <button
                      type="button"
                      className="call-file"
                      disabled={busy || !readyToPublish}
                      onClick={saveAndPublish}
                    >
                      {busy ? 'Working…' : 'Save & publish'}
                    </button>
                    {/* A half-finished CARD is savable (fewer than five is a
                        legal draft); a half-finished SLOT is not — an emptied
                        number would go out as null and come back a 400. So the
                        gate is "every slot you HAVE written is valid", not
                        "you have written five". */}
                    <button
                      type="button"
                      className="btn-inline btn-ghost"
                      disabled={busy || filled.length === 0 || slotProblems.length > 0}
                      onClick={() => void save()}
                    >
                      Save draft
                    </button>
                    <span className="compose-actions__count">
                      {filled.length}/{SLOTS} written
                      {/* THE FLOOR, NOT THE PURSE. Preview's pot is terms-only
                          and carries no entrant count — correctly, because this
                          branch is a DRAFT and a draft has no entrants. So
                          basePoints IS the whole figure today, and it grows by
                          perEntrantPoints for every card filed once this
                          publishes. Said that way rather than as a total that
                          would be wrong by Saturday. */}
                      {` · pot from ${points(card.pot.basePoints)} · +${points(
                        card.pot.perEntrantPoints,
                      )} a card`}
                    </span>
                  </div>

                  {/* Why the big button is off. Named by SLOT (1-based, the
                      number on screen) rather than left to be hunted for. */}
                  {!readyToPublish && filled.length > 0 && (
                    <p className="compose-actions__why">
                      {slotProblems.length > 0
                        ? `Question ${slotProblems[0].index + 1} needs fixing first.`
                        : filled.length < SLOTS
                          ? `${SLOTS - filled.length} more question${
                              SLOTS - filled.length === 1 ? '' : 's'
                            } before this can publish.`
                          : 'Add a tiebreaker to publish.'}
                    </p>
                  )}
                </>
              )}

              {/* ---- The handoff line. A draft's id is not readable by the
                   correspondent through any route they can call, so until
                   scope=mine exists this link IS their way in. Editorial only —
                   the correspondent is already here. ---- */}
              {isAdminish && card.correspondent && (
                <p className="compose-handoff">
                  <span className="console-label">
                    Send to {card.correspondent.displayName ?? 'the correspondent'}
                  </span>
                  <span className="mono compose-handoff__url">
                    /arena/call/compose/{callId}
                  </span>
                  <span className="callstaff-help">
                    A correspondent cannot list their own drafts yet, so this link
                    is how they reach the card before it publishes.
                  </span>
                </p>
              )}
            </>
          )}
        </>
      )}
    </CallStaffShell>
  );
}
