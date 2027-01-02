'use client';

// The front door: PUBLIC fan self-signup (/join). No auth gate -- like /apply
// and the login page, it renders its own minimal branded shell and never bounces
// an anonymous visitor to login. On success it AUTO-LOGS-IN off the signup
// response (same payload shape as login) and lands the new fan back where they were
// (?next=), or on the feed.
//
// REFERRAL: a rep's link is /join?ref=CODE. When ref is present we show a subtle
// "invited by a correspondent" note and carry the code silently into the signup;
// when it's absent we offer a collapsed "Have an invite code?" input instead, so
// a hand-typed code still attributes. Attribution is best-effort server-side -- a
// bad code never blocks the signup.

import { leaveEntryPage } from '../nav-trail';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  signup,
  getAgeGateTerms,
  SignupValidationError,
  SignupInput,
  AGE_GATE_FALLBACK_TERMS,
  AgeAttestationRequiredError,
  AgeGateAnswer,
  SignupClosedError,
} from '../api';
import { inviteCode, sourceCode } from '../track';
import { useInvitesOn, useSignupEnabled } from '../signup-status';
import { AgeGateField } from '../age-gate-field';
import { useAuth } from '../auth-context';
import { NotYou } from '../not-you';
import { safeNext } from '../safe-next';
import { EntryLink } from '../sign-in-link';
import { fanError } from '../fan-error';
import { partyErrand, tapped, typed } from '../party/on-the-way';

// Client mirror of signupSchema so a fan gets instant feedback before the round
// trip. Keyed by the same field names the server's zod flatten() returns, so a
// later server 400 slots into the same map. confirm is client-only (the API
// takes a single password), so it never collides with a server key.
function validate(v: {
  displayName: string;
  email: string;
  password: string;
  confirm: string;
  ageGate: AgeGateAnswer | null;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = v.displayName.trim();
  if (name.length < 2) errors.displayName = 'Enter a display name (2+ characters).';
  else if (name.length > 40) errors.displayName = 'Display name is too long (40 max).';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) {
    errors.email = 'Enter a valid email address.';
  }
  if (v.password.length < 8) errors.password = 'Use at least 8 characters.';
  if (v.confirm !== v.password) errors.confirm = 'Passwords don’t match.';
  // The 18+ gate. Keyed and worded to MATCH the server's own zod message, so
  // the client pre-check and a server 400 read identically in the same slot.
  if (!v.ageGate) {
    errors.ageGate = 'You must confirm you are 18 or older';
  }
  return errors;
}

// The public header (wordmark + a "Sign in" link back to the login page)
// is no longer written here. It is one of three variants in
// site-header.tsx, rendered once in app/layout.tsx above every page's
// <main> -- this file and /apply held character-identical copies of it.
// SiteHeader picks the public variant BY ROUTE, so a signed-in visitor to
// this page still gets it, exactly as before.

function JoinForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { setSession } = useAuth();

  // The referral code from ?ref=CODE, if any. Trimmed; an empty param is treated
  // as absent so the "Have an invite code?" affordance still appears.
  const refFromUrl = (params.get('ref') ?? '').trim();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [ageGate, setAgeGate] = useState<AgeGateAnswer | null>(null);

  // THE AFFIRMATION SENTENCE, from the server. Seeded with the documented
  // fallback so the checkbox is readable on first paint (and stays readable if
  // the fetch fails or GET /auth/age-gate hasn't shipped yet), then overwritten
  // by the server's copy. That is what keeps a legal reword a backend-only
  // change: bump the version there, and this page follows without an edit.
  const [terms, setTerms] = useState(AGE_GATE_FALLBACK_TERMS);
  useEffect(() => {
    let cancelled = false;
    getAgeGateTerms()
      .then((t) => {
        if (!cancelled) setTerms(t);
      })
      .catch(() => {
        /* fallback stands -- a signup must never be blocked on this read */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Manual code entry, only offered when the URL carried no ref. Collapsed by
  // default so the form stays a clean three-field funnel.
  const [codeOpen, setCodeOpen] = useState(false);
  const [manualCode, setManualCode] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [isDuplicate, setIsDuplicate] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Sent here by a party's link (/join?next=/p/<code>), or to host one (?next=/party): a shorter
  // form, and straight back there. What they typed waits for them if they close the browser.
  const { guest, host } = partyErrand(params.get('next')); const forParty = !!guest || host;
  useEffect(() => {
    const d = forParty ? typed.get() : null; if (!d) return;
    setDisplayName((v) => v || d.name); setEmail((v) => v || d.email);
  }, [forParty]);
  useEffect(() => { if (forParty && (displayName || email)) typed.set(displayName, email); }, [forParty, displayName, email]);

  // The code actually sent: the URL's ref wins; otherwise the hand-typed one.
  const effectiveCode = refFromUrl || manualCode.trim();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setGeneralError(null);
    setIsDuplicate(false);

    // A party guest types the password once and can look at it (below).
    const errors = validate({ displayName, email, password, confirm: forParty ? password : confirm, ageGate });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    if (!ageGate) return;   // validate() already said so
    const input: SignupInput = {
      email: email.trim(),
      password,
      displayName: displayName.trim(),
      ageGate,
    };
    if (effectiveCode) input.referralCode = effectiveCode;
    input.sourceCode = sourceCode();
    input.inviteCode = inviteCode();
    input.signupButton = params.get('from') ?? undefined;   // a home page button (home/new/links.ts)

    setSubmitting(true);
    try {
      const res = await signup(input);
      // Auto-login: establish the session exactly as the login page does, then
      // land the new fan where they were headed (?next=, safe-next.ts), else the feed.
      if (forParty) typed.clear();
      if (guest) tapped.set(guest);     // the button said "Join the party"
      setSession(res);
      leaveEntryPage(router, safeNext(params.get('next')) ?? '/');
    } catch (err) {
      if (err instanceof SignupValidationError) {
        const flat: Record<string, string> = {};
        for (const [k, msgs] of Object.entries(err.fieldErrors)) {
          if (msgs?.length) flat[k] = msgs[0];
        }
        setFieldErrors(flat);
        if (err.formErrors.length) setGeneralError(err.formErrors[0]);
      } else if (err instanceof SignupClosedError) {
        // Closed between this page loading and the submit: the API's own sentence.
        setGeneralError(err.message);
      } else if (err instanceof AgeAttestationRequiredError) {
        // The wording changed under the fan: show the new words, clear the box, ask again.
        setTerms(err.attestation);
        setAgeGate(null);
        setFieldErrors({ ageGate: err.message });
      } else {
        const msg = err instanceof Error ? err.message : 'Something went wrong.';
        setGeneralError(msg);
        // A 409 means the email already has an account -> nudge to sign in.
        setIsDuplicate(msg.startsWith('409'));
      }
      setSubmitting(false);
    }
    // On success we navigate away, so leave `submitting` true to keep the button
    // disabled through the redirect rather than flashing it back to idle.
  }

  const forBingo = (safeNext(params.get('next')) ?? '').startsWith('/arena/square-bingo/');

  return (
    <main className={`apply-page join-page${forParty ? ' join-page--party' : ''}`}>
      <div className="masthead">
        <span className="masthead-kicker">Join free</span>
        {/* Sent here by "Get my card" (?next=/arena/square-bingo/...): say what they came for. */}
        {host ? (
          <>
            <h1 className="masthead-title">Host a party</h1>
            <p className="masthead-standfirst">Make a free account, then set up your party. It takes about a minute.</p>
          </>
        ) : forParty ? (
          <>
            <h1 className="masthead-title">Join the party</h1>
            <p className="masthead-standfirst">Make a free account and you&rsquo;re in. It takes less than a minute.</p>
          </>
        ) : forBingo ? (
          <>
            <h1 className="masthead-title">Get your free bingo card</h1>
            <p className="masthead-standfirst">
              Create a free account and your card is one tap away. Watch the game, then see
              every square you hit after the final.
            </p>
          </>
        ) : (
          <>
            <h1 className="masthead-title">Get closer to the game</h1>
            <p className="masthead-standfirst">
              Free bingo cards, winner picks and score squares on college and pro games.
              Create a free account to play and follow your teams.
            </p>
          </>
        )}
      </div>

      {refFromUrl && (
        <div className="join-ref-note">
          <span className="join-ref-note__badge">Invite</span>
          You were invited by someone at SharpFoxx, and your account will be linked to
          them.
        </div>
      )}

      <section className="card game apply-card">
        <span className="game-kicker">Create account</span>
        <h2>Your details</h2>

        <form onSubmit={onSubmit} className="rep-form apply-form join-form" noValidate>
          <div className="field">
            <label htmlFor="displayName">Display name</label>
            <input
              id="displayName"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Jordan F."
              autoComplete="nickname"
            />
            {fieldErrors.displayName && (
              <span className="apply-field-error">{fieldErrors.displayName}</span>
            )}
          </div>

          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              spellCheck={false}
            />
            {fieldErrors.email && (
              <span className="apply-field-error">{fieldErrors.email}</span>
            )}
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type={forParty && showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => { setPassword(e.target.value); if (fieldErrors.password && e.target.value.length >= 8) setFieldErrors(({ password: _, ...rest }) => rest); }}
              placeholder="At least 8 characters"
              autoComplete="new-password"
            />
            {fieldErrors.password && (
              <span className="apply-field-error">{fieldErrors.password}</span>
            )}
          </div>

          {forParty ? (
            <label className="checkbox-label join-show"><input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />Show password</label>
          ) : <div className="field">
            <label htmlFor="confirm">Confirm password</label>
            <input
              id="confirm"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter your password"
              autoComplete="new-password"
            />
            {fieldErrors.confirm && (
              <span className="apply-field-error">{fieldErrors.confirm}</span>
            )}
          </div>}

          {/* The 18+ gate at the door. The sentence is the SERVER'S — rendered
              from `terms.text`, never typed here — so a legal reword plus a
              version bump on the backend reaches this page with no edit. */}
          <div className="field field--wide join-age">
            <AgeGateField terms={terms} value={ageGate} onChange={(a) => { setAgeGate(a); if (a) setFieldErrors(({ ageGate: _, ...rest }) => rest); }} className="checkbox-label join-age__label" />
            {fieldErrors.ageGate && (
              <span className="apply-field-error">{fieldErrors.ageGate}</span>
            )}
          </div>

          {/* Manual invite code, only when the URL carried none. Collapsed so the
              default funnel stays three clean fields. */}
          {!refFromUrl && !forParty && (
            <div className="field field--wide join-code">
              {!codeOpen ? (
                <button
                  type="button"
                  className="link-btn join-code__toggle"
                  onClick={() => setCodeOpen(true)}
                >
                  Have an invite code?
                </button>
              ) : (
                <>
                  <label htmlFor="inviteCode">Invite code (optional)</label>
                  <input
                    id="inviteCode"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="e.g. FOXX7Q2K"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </>
              )}
            </div>
          )}

          <div className="rep-form-actions join-actions">
            <button type="submit" disabled={submitting}>
              {submitting ? 'Creating your account…' : guest ? 'Join the party' : host ? 'Continue' : 'Create free account'}
            </button>
            <span className="join-signin-nudge">
              Already have an account?{' '}
              <EntryLink to="login" className="apply-signin-link">
                Sign in
              </EntryLink>
            </span>
          </div>

          {generalError && (
            <div className="error rep-form-msg">
              {fanError(generalError)}
              {isDuplicate && (
                <>
                  {' '}
                  Try{' '}
                  <EntryLink to="login" className="apply-signin-link">
                    signing in
                  </EntryLink>{' '}
                  instead.
                </>
              )}
            </div>
          )}
        </form>
      </section>
    </main>
  );
}

// SIGN-UPS CLOSED (SIGNUP_ENABLED off on the API, the default): say so, and point
// at sign-in -- which still works. No form: one that 503s on submit would cost the
// visitor their typing. Same page chrome as the form, so it reads as this page.
//
// A REP'S REFERRAL LINK (/join?ref=CODE) SURVIVES THIS PAGE. Nothing here, in
// JoinGate or in the header rewrites the URL -- do not add a redirect or a
// router.replace to this path, or a link printed and shared today stops crediting
// its rep the day sign-up reopens. With a ref present the page says to keep the
// link; it does not say the code is valid (that is checked at signup, not here).
function SignupClosed() {
  const params = useSearchParams();
  const hasRef = (params.get('ref') ?? '').trim() !== '';
  return (
    <main className="apply-page join-page">
      <div className="masthead">
        <span className="masthead-kicker">Join free</span>
        <h1 className="masthead-title">Sign-ups are closed</h1>
        <p className="masthead-standfirst">
          We&apos;re not taking new accounts right now. If you already have one,
          you can still sign in.
        </p>
      </div>
      {hasRef && (
        <div className="join-ref-note">
          <span className="join-ref-note__badge">Invite</span>
          Keep this link — it carries your invite, and it&apos;s the link to use
          when sign-ups reopen.
        </div>
      )}
      <section className="card game apply-card">
        <span className="game-kicker">Already a member?</span>
        <EntryLink to="login" className="btn-inline apply-confirm__cta">
          Sign in
        </EntryLink>
      </section>
    </main>
  );
}

const JOIN_LOADING = (
  <main className="apply-page join-page">
    <div className="card muted">Loading…</div>
  </main>
);

// A MEMBER WHO IS ALREADY SIGNED IN, from any link that opens this page (a friend's invite, a
// founder's or a rep's code, a flyer): no form, which would only make them a second account.
// With ?next= the button goes where that link was taking them.
function AlreadyMember({ name }: { name: string }) {
  const next = safeNext(useSearchParams().get('next')); const { guest, host } = partyErrand(next);
  const to = next && !/^\/(join|$)/.test(next) ? next : null;
  return (
    <main className="apply-page join-page">
      <div className="masthead">
        <h1 className="masthead-title">You’re already a member</h1>
        <p className="masthead-standfirst">Signed in as {name}.</p>
      </div>
      <Link href={to ?? '/games/mine'} className="btn-inline apply-confirm__cta">
        {!to ? 'Go to your games' : guest ? 'Go to the party' : host ? 'Host a party' : 'Continue'}
      </Link>
      <NotYou name={false} />
    </main>
  );
}

// Asks GET /auth/signup-status first. Unknown and failed both read as closed
// (signup-status.ts) -- the form appears only on a yes.
function JoinGate() {
  const open = useSignupEnabled(); const invites = useInvitesOn();
  // Signed in when the page opened. Someone who signs up here is on their way out already.
  const { user } = useAuth(); const [came] = useState(!!user);
  if (came && user && invites) return <AlreadyMember name={user.displayName} />;
  if (open === null) return JOIN_LOADING;
  if (!open) return <SignupClosed />;
  return <JoinForm />;
}

// useSearchParams must render inside a Suspense boundary (Next.js App Router).
export default function JoinPage() {
  return (
    <Suspense
      fallback={JOIN_LOADING}
    >
      <JoinGate />
    </Suspense>
  );
}
