'use client';

// ============================================================================
// THE JOIN FORM -- the one client island on the server-rendered landing page.
//
// What the door asks, and nothing more (the spec's 30-second budget): email, the
// age gate (AgeGateField, the swappable input), terms and privacy, and optional
// marketing consent. The school is NOT asked: it comes from the sign.
//
//   NEW email      -> signed in at once, the card is dealt, straight to the card
//                     (card first). The verification code arrives by email; the
//                     card page nags for it before the cutoff (step 5).
//   EXISTING email -> no token. "We sent a code to ..." and the CODE BOX (step 4).
//                     An account that never attested gets THIS form's age answer
//                     applied after the code (step 5), since card issue is gated:
//                     the right code signs in as that account (whoever proves the
//                     address owns it), deals the card and goes to it. Resend with
//                     the cooldown counted down; the 429 and wrong-code messages are
//                     the API's own (which limit, how many tries left).
//   SIGNED IN      -> just "Get my card", and a way to sign out on a shared phone.
//
// mode 'signup' (the second half has started, or the game has no halftime card): the
// same door, the same account, NO card -- there is none to deal. After it: "you're
// signed up", in place. Participation cards for late arrivals are during-beta work.
// ============================================================================

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AgeAttestationRequiredError, AgeAttestationTerms, AgeGateAnswer, attestAge, CodeInvalidError, CodeRateLimitedError,
  issueSquareBingoCard, resendJoinCode, startJoin, TermsStaleError, verifyJoin,
} from '../../api';
import { useAuth } from '../../auth-context';
import { AgeGateField } from '../../age-gate-field';
import { deviceId } from '../../device-id';
import { inviteCode, sourceCode } from '../../track';
import { fanError } from '../../fan-error';
import { NotYou } from '../../not-you';

export function JoinForm({ joinCode, eventId, ageGate, terms, mode = 'card', invites = false }: {
  joinCode: string; eventId: string; ageGate: AgeAttestationTerms; terms: { version: string; path: string };
  mode?: 'card' | 'signup';
  invites?: boolean;     // FOUNDING_FANS_ENABLED: say who is signed in, with a way out
}) {
  const router = useRouter();
  const { token, user, setSession } = useAuth();
  const [email, setEmail] = useState('');
  const [gateTerms, setGateTerms] = useState(ageGate);
  const [answer, setAnswer] = useState<AgeGateAnswer | null>(null);
  const [termsOk, setTermsOk] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [signedUp, setSignedUp] = useState(false);

  const cardPath = `/arena/square-bingo/${eventId}`;

  async function dealAndGo(accessToken: string) {
    if (mode === 'signup') { setSignedUp(true); return; }
    try { await issueSquareBingoCard(accessToken, eventId); } catch { /* the card page shows why (e.g. the second half started while typing) */ }
    router.push(cardPath);
  }

  const closed = mode === 'signup' && <p className="jl-note">Cards for this game are closed. Sign up now and you&rsquo;ll be ready at the next game.</p>;

  if (invites && mode === 'signup' && token && !signedUp && !busy && !codeSentTo) {
    return (
      <>
        <p className="jl-note">Cards for this game are closed.</p>
        <p className="jl-done">You&rsquo;re already a member, signed in as {user?.displayName}. Scan the sign at your next game for a card.</p>
        <Link className="jl-action" href="/games/mine">Go to your games</Link>
        <NotYou name={false} />
      </>
    );
  }

  if (mode === 'signup' && (signedUp || token)) {
    return <>{!invites && closed}<p className="jl-done" role="status">You&rsquo;re signed up. Scan the sign at your next game for a card.</p></>;
  }

  if (token) {
    return (
      <>
        <button type="button" className="jl-action" disabled={busy} onClick={async () => { setBusy(true); await dealAndGo(token); }}>
          {busy ? 'Getting your card…' : 'Get my card'}
        </button>
        {invites && !busy && !codeSentTo && <NotYou />}
      </>
    );
  }

  if (codeSentTo) {
    return (
      <>{closed}<CodeBox
        email={codeSentTo} joinCode={joinCode}
        onSignedIn={async (res) => {
          // An older account that never attested: the fan ticked the age box on THIS
          // form a minute ago, and has now proved the address, so that answer is
          // applied to the account (POST /auth/attest-age) rather than asked twice.
          // If it is refused (the wording changed meanwhile), the card page's gate
          // prompt asks again; nothing is lost.
          if (res.mustAttestAge && answer) {
            try { const a = await attestAge(res.accessToken, answer); setSession(a); await dealAndGo(a.accessToken); return; } catch { /* fall through */ }
          }
          setSession(res);
          await dealAndGo(res.accessToken);
        }}
      /></>
    );
  }

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const ready = emailOk && answer !== null && termsOk && !busy;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || !answer) return;
    setBusy(true); setError(null);
    try {
      const res = await startJoin({
        joinCode, email: email.trim(), ageGate: answer, termsAccepted: true, termsVersion: terms.version,
        marketingConsent: marketing, deviceId: deviceId(), sourceCode: sourceCode(), inviteCode: inviteCode(),
      });
      if (res.status === 'joined') {
        setSession(res);
        await dealAndGo(res.accessToken);
        return;   // navigating: keep the button disabled
      }
      setCodeSentTo(email.trim());
    } catch (err) {
      if (err instanceof CodeRateLimitedError && err.reason === 'cooldown') {
        // A code went to this address a moment ago (a double tap, or a second try):
        // it is still good, so go straight to the box.
        setCodeSentTo(email.trim()); setBusy(false); return;
      }
      if (err instanceof AgeAttestationRequiredError) { setGateTerms(err.attestation); setAnswer(null); }
      setError(err instanceof TermsStaleError ? `${err.message} Reload the page to read them.` : err instanceof Error ? err.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  return (
    <>{closed}<form className="jl-form" onSubmit={submit} noValidate>
      <label className="jl-field">
        <span className="jl-label">Email</span>
        <input type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} required />
      </label>
      <AgeGateField terms={gateTerms} value={answer} onChange={setAnswer} disabled={busy} className="jl-check" />
      <label className="jl-check">
        <input type="checkbox" checked={termsOk} onChange={(e) => setTermsOk(e.target.checked)} disabled={busy} />
        <span>I agree to the <a href={terms.path} target="_blank" rel="noopener">terms and privacy notice</a>.</span>
      </label>
      <label className="jl-check">
        <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} disabled={busy} />
        <span>Email me about future games (optional).</span>
      </label>
      <button type="submit" className="jl-action" disabled={!ready}>
        {mode === 'signup' ? (busy ? 'Signing you up…' : 'Sign up') : (busy ? 'Getting your card…' : 'Get my card')}
      </button>
      {error && <p className="jl-error" role="alert">{fanError(error)}</p>}
    </form></>
  );
}

// The 6-digit code. Wrong -> the API's "N tries left"; expired/locked/no-code ->
// "ask for a new code" and the resend button. Resend counts down the cooldown.
function CodeBox({ email, joinCode, onSignedIn }: {
  email: string; joinCode: string; onSignedIn: (res: Awaited<ReturnType<typeof verifyJoin>>) => Promise<void>;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [wait, setWait] = useState(60);   // a code was just sent: the API's cooldown

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code) || busy) return;
    setBusy(true); setError(null); setNote(null);
    try {
      await onSignedIn(await verifyJoin(email, code));
      return;   // navigating
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      if (err instanceof CodeInvalidError && err.reason !== 'wrong') setCode('');
    }
    setBusy(false);
  }

  async function resend() {
    setBusy(true); setError(null); setNote(null);
    try {
      const r = await resendJoinCode(email, joinCode, deviceId());
      setNote(r.codeSent ? 'We sent a new code. The earlier one no longer works.' : 'We couldn’t send a code just now. Try again in a minute.');
      setCode(''); setWait(60);
    } catch (err) {
      if (err instanceof CodeRateLimitedError) setWait(err.retryAfterSeconds);
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  return (
    <form className="jl-form" onSubmit={submit} noValidate>
      <p className="jl-when">Check your email</p>
      <p className="jl-note">{email} already has a Sharp Foxx account. We sent a 6-digit sign-in code there. Enter it to get your card.</p>
      <label className="jl-field">
        <span className="jl-label">Code</span>
        <input
          className="jl-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6}
          value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} disabled={busy} autoFocus
        />
      </label>
      <button type="submit" className="jl-action" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Sign in and get my card'}</button>
      {error && <p className="jl-error" role="alert">{fanError(error)}</p>}
      {note && <p className="jl-note" role="status">{note}</p>}
      <button type="button" className="jl-secondary" onClick={resend} disabled={busy || wait > 0}>
        {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
      </button>
    </form>
  );
}
