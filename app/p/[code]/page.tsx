'use client';

// /p/<code> -- WHAT A PARTY'S LINK OPENS (2027-01-01), behind GAME_PARTIES_ENABLED (off: 404). The
// party's name, its game, who is asking, and one button. Who is in it is for members only.
//
// UNDER A MINUTE ON A PHONE: signed in, the button joins. A new guest's button goes to the short
// sign-up (join/page.tsx forParty) and back here, where the tap they already made lets them in.
// That tap is kept for this tab alone: a link by itself never puts anyone in a party. Someone who
// is in already goes straight to it, so the same code is also the way back.
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { notFound, useRouter } from 'next/navigation';
import { getPartyIfIn, getPartyInvite, joinParty, PartyInvite } from '../../api';
import { AgeGateDeclinedError, useAgeGate } from '../../age-gate';
import { useAuth } from '../../auth-context';
import { fanError } from '../../fan-error';
import { NotYou } from '../../not-you';
import { joinHref, loginHref } from '../../safe-next';
import { useInvitesOn, useSignupEnabled } from '../../signup-status';
import { arrived, tapped } from '../../party/on-the-way';
import { playsWords, startName, startWords, versus } from '../../party/party-words';

export default function PartyLinkPage({ params }: { params: { code: string } }) {
  const code = decodeURIComponent(params.code); const path = `/p/${encodeURIComponent(code)}`;
  const { token } = useAuth(); const { runGated } = useAgeGate(); const router = useRouter(); const signup = useSignupEnabled(); const invites = useInvitesOn();
  const [invite, setInvite] = useState<PartyInvite | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); const [asked, setAsked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => { setFailed(null); getPartyInvite(code).then(setInvite).catch((e: Error) => setFailed(e.message)); }, [code]);
  useEffect(load, [load]);

  const join = useCallback(async () => {
    if (!token) return;
    setBusy(true); setError(null);
    try { const { id } = await runGated(() => joinParty(token, code)); arrived.set(id); router.replace(`/party/${id}`); }
    catch (e) { if (!(e instanceof AgeGateDeclinedError)) setError(e instanceof Error ? e.message : String(e)); setBusy(false); }
  }, [token, code, runGated, router]);
  const once = useRef(false);
  useEffect(() => {
    if (!token || !invite || once.current) return;
    once.current = true;
    if (tapped.get() === code) { tapped.set(null); void join(); return; }
    getPartyIfIn(token, code).then(({ id }) => { if (id) router.replace(`/party/${id}`); else setAsked(true); }, () => setAsked(true));
  }, [token, invite, code, join, router]);
  const ready = invite && (!token || asked || busy || error);         // signed in: first see whether they're in already

  if (failed && /^404 (not found|cannot get.*)?$/i.test(failed)) notFound();       // switched off
  return (
    <main className="party-in">
      {!ready && !failed && <p className="pubhome-muted" aria-live="polite">Opening the party…</p>}
      {failed && (<><h1>This link isn’t working</h1><p className="error" role="alert">{fanError(failed)}</p>
        {!/^404/.test(failed) && <button type="button" className="pubhome-btn-ghost" onClick={load}>Try again</button>}</>)}
      {ready && (
        <>
          <p className="party-kicker">{invite.host ? `${invite.host} invited you` : 'You’re invited'}</p>
          <h1>{invite.name}</h1>
          <p className="party-in-game">{invite.game.bigGame && <b>The Big Game. </b>}{versus(invite.game)}</p>
          <p className="party-in-when">{startWords(invite.game)}</p>
          <p className="party-in-play">{playsWords(invite)}, free.{invite.started && !invite.closed ? ` The game has started, so you can watch this one, then play the next.` : ` Join before ${startName(invite.game)} to play.`}</p>
          {error && <p className="error" role="alert">{fanError(error)}</p>}
          {invite.closed && <p className="party-note">This party is closed to new guests.{token ? '' : ' If you’re already in it, log in.'}</p>}
          {token
            ? <button type="button" className="pubhome-btn-primary-lg party-wide" disabled={busy} onClick={() => void join()}>{busy ? 'Joining…' : invite.closed ? 'Open the party' : 'Join the party'}</button>
            : (
              <>
                {!invite.closed && signup !== false && <Link href={joinHref(path)} className="pubhome-btn-primary-lg party-wide" onClick={() => tapped.set(code)}>Join the party</Link>}
                <Link href={loginHref(path)} className="party-textlink" onClick={() => tapped.set(code)}>I already have an account</Link>
              </>
            )}
          {invites && !busy && <NotYou />}
          <p className="party-fine">18 or older. Other guests will see your display name.</p>
        </>
      )}
    </main>
  );
}
