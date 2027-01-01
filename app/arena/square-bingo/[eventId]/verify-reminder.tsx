'use client';

// ============================================================================
// CONFIRM YOUR EMAIL -- the reminder on a held card (join step 5).
//
// Whether it shows is the API's answer, which rides the card page's EVENT POLL
// (GET /events/:id?include=verification, every 30 s in play): unverified, and the
// halftime cutoff (Cy decides) not known to have passed. ONE poll per fan, not two.
// This component renders that answer and never re-derives it. AFTER THE CUTOFF IT
// RENDERS NOTHING: no reminder, and never "you would have won". It leaves at the
// half on the next poll. null (join flow off) renders nothing: the reminder is a
// nudge, never a wall in front of the card.
// ============================================================================
import { useState } from 'react';
import { CodeInvalidError, CodeRateLimitedError, MyVerification, sendMyCode, verifyMyCode } from '../../../api';
import { deviceId } from '../../../device-id';
import { fanError } from '../../../fan-error';

export function VerifyReminder({ token, verification: v, halftime = true }: { token: string; verification: MyVerification | null; halftime?: boolean }) {
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (done) return <p className="sqb-band sqb-band--verified" role="status">Email confirmed. This card counts.</p>;
  if (!v?.showReminder) return null;

  async function send() {
    setBusy(true); setError(null);
    try {
      const r = await sendMyCode(token, deviceId());
      if (r.alreadyVerified) { setDone(true); return; }
      setSent(true);
      if (!r.codeSent) setError('We couldn’t send the code just now. Try again in a minute.');
    } catch (err) {
      // A cooldown means a code went out moments ago: the box is the right next step.
      if (err instanceof CodeRateLimitedError && err.reason === 'cooldown') setSent(true);
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    if (code.length !== 6 || busy) return;
    setBusy(true); setError(null);
    try {
      await verifyMyCode(token, code);
      setDone(true);
    } catch (err) {
      if (err instanceof CodeInvalidError && err.reason !== 'wrong') { setCode(''); setSent(false); }
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  return (
    <div className="sqb-band sqb-band--verify">
      <p>
        <strong>Confirm your email{halftime ? ' by halftime' : ''}</strong> so this card can count. We sent a code
        to {v.maskedEmail} when you joined.
      </p>
      {sent ? (
        <form className="sqb-verify__form" onSubmit={confirm} noValidate>
          <input
            className="sqb-verify__code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6}
            aria-label="6-digit code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} disabled={busy}
          />
          <button type="submit" className="sqb-verify__btn" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Confirm'}</button>
        </form>
      ) : (
        <div className="sqb-verify__form">
          <button type="button" className="sqb-verify__btn" onClick={() => setSent(true)} disabled={busy}>I have the code</button>
          <button type="button" className="sqb-verify__link" onClick={send} disabled={busy}>Send a new code</button>
        </div>
      )}
      {error && <p className="sqb-verify__error" role="alert">{fanError(error)}</p>}
    </div>
  );
}
