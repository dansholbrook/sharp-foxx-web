'use client';

// ============================================================================
// THE GYM CONFIRMER — the halftime score of a Sidearm (NAIA) game, for its Four Corners.
// Phone first: two big number fields, a read-back ("Ave Maria 32, Keiser 46. Is this
// right?"), then confirm. Admin or the field rep assigned to the game (the API enforces it;
// a 403 shows AccessDenied). Every answer on this page is the server's:
//   enter     nobody has confirmed yet
//   fixable   confirmed; a different score can replace it until fixUntil
//   paying    confirmed and final; fans' points are being paid
//   waiting   confirmed, but the live score at the half disagrees: nothing pays until
//             a score that matches is entered (or the posted box score settles it)
//   final     the halftime result is settled
// A refused confirmation (feed_mismatch) shows both numbers and asks for a second look.
// ============================================================================

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useAuth } from '../../../auth-context';
import { AccessDenied } from '../../../nav';
import { canAccess } from '../../../roles';
import { BackLink } from '../../../back-link';
import {
  confirmSquareBingoHalftime, etTime, getSquareBingoHalftime,
  HalftimeConfirmOutcome, HalftimeConfirmView, HalftimeScore,
} from '../../../api';

type Step = 'enter' | 'review';

const scoreLine = (v: HalftimeConfirmView, s: HalftimeScore) => `${v.away} ${s.away}, ${v.home} ${s.home}`;
const parse = (x: string): number | null => (/^\d{1,3}$/.test(x.trim()) ? Number(x.trim()) : null);

export default function HalftimeConfirmPage() {
  const pathname = usePathname();
  const { eventId } = useParams<{ eventId: string }>();
  const { token, user } = useAuth();
  const allowed = canAccess(user?.roles ?? [], pathname);

  const [view, setView] = useState<HalftimeConfirmView | null>(null);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('enter');
  const [fixing, setFixing] = useState(false);
  const [away, setAway] = useState('');
  const [home, setHome] = useState('');
  // A women's and men's doubleheader: which game the person says this is. Asked every time, never pre-filled.
  const [which, setWhich] = useState<'womens' | 'mens' | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{ kind: HalftimeConfirmOutcome; entered: HalftimeScore } | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try { setView(await getSquareBingoHalftime(token, eventId)); setError(null); }
    catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      if (m.startsWith('403')) setDenied(true); else setError(m.replace(/^\d{3} /, ''));
    }
  }, [token, eventId]);
  useEffect(() => { void load(); }, [load]);

  if (!allowed || denied) return <AccessDenied />;

  const entered: HalftimeScore | null = parse(home) !== null && parse(away) !== null ? { home: parse(home)!, away: parse(away)! } : null;

  async function confirm() {
    if (!token || !entered) return;
    setBusy(true); setError(null);
    try {
      const r = await confirmSquareBingoHalftime(token, eventId, v?.gameLabel && which ? { ...entered, game: which } : entered);
      setView(r.view); setOutcome({ kind: r.outcome, entered }); setStep('enter'); setFixing(false); setWhich(null);
      if (r.outcome === 'feed_mismatch') { setHome(''); setAway(''); }
    } catch (e) {
      setError((e instanceof Error ? e.message : String(e)).replace(/^\d{3} /, ''));
    } finally { setBusy(false); }
  }

  const v = view;
  const mine = v?.gameLabel ? (v.gameLabel.word === "Women's" ? 'womens' : 'mens') : null;
  const showForm = !!v && (v.state === 'enter' || v.state === 'waiting' || fixing) && v.state !== 'final';

  return (
    <main className="htc-page">
      <header className="htc-head">
        <BackLink fallbackHref={`/my-games/${encodeURIComponent(eventId)}`} fallbackLabel="the game" className="htc-back">←</BackLink>
        <h1 className="htc-title">Halftime score</h1>
      </header>
      {!v && !error && <p className="htc-note">Loading…</p>}
      {error && <p className="htc-error" role="alert">{error}</p>}
      {v && (
        <>
          {v.gameLabel && (
            <div className="htc-which">
              <p className="htc-which__word">{v.gameLabel.word} game</p>
              <p className="htc-which__when">{v.scheduledAt ? etTime(v.scheduledAt) : ''}</p>
              {v.gameLabel.other && (
                <Link className="htc-which__other" href={`/my-games/${encodeURIComponent(v.gameLabel.other.eventId)}/halftime`}>
                  Go to the {v.gameLabel.other.word.toLowerCase()} game, {etTime(v.gameLabel.other.scheduledAt)}
                </Link>
              )}
            </div>
          )}
          <p className="htc-matchup">{v.away} at {v.home}</p>
          {v.state === 'final'
            ? v.settledCards > 0 && <p className="htc-note">{v.settledCards} Four Corners {v.settledCards === 1 ? 'card was' : 'cards were'} settled from this result.</p>
            : v.cards > 0 && <p className="htc-note">{v.cards} Four Corners {v.cards === 1 ? 'card is' : 'cards are'} waiting on this score.</p>}

          {outcome?.kind === 'feed_mismatch' && v.feed && (
            <section className="htc-box htc-box--warn" role="alert">
              <p className="htc-box__lead">That doesn’t match the live score. Please check the scoreboard and enter it again.</p>
              <p className="htc-pair"><span>You entered</span><strong>{scoreLine(v, outcome.entered)}</strong></p>
              <p className="htc-pair"><span>{v.feed.source === 'courtside' ? 'Courtside score at the half' : 'Live score at the half'}</span><strong>{scoreLine(v, v.feed)}</strong></p>
              <p className="htc-note">Nothing has been confirmed and no points are paid until they agree.</p>
              <p className="htc-note htc-note--strong">If you’re sure your score is right, leave it. The cards will be settled from the official box score after the game.</p>
            </section>
          )}
          {outcome?.kind === 'closed' && (
            <section className="htc-box htc-box--warn" role="alert">
              <p className="htc-box__lead">Too late to change: the halftime result is final.</p>
            </section>
          )}

          {(v.state === 'fixable' || v.state === 'paying') && v.current && !fixing && (
            <section className="htc-box htc-box--ok">
              <p className="htc-box__lead">{outcome?.kind === 'unchanged' ? 'Already confirmed. Nothing changed.' : outcome?.kind === 'fixed' ? 'Fixed.' : 'Confirmed.'}</p>
              <p className="htc-big">{scoreLine(v, v.current)}</p>
              {v.state === 'fixable' && v.fixUntil
                ? <p className="htc-note">You can fix it until {etTime(v.fixUntil)}. Fans’ points are paid after that.</p>
                : <p className="htc-note">This is final. Fans’ points are being paid now.</p>}
              {v.state === 'fixable' && (
                <button type="button" className="htc-btn htc-btn--ghost" onClick={() => { setFixing(true); setStep('enter'); setOutcome(null); setHome(''); setAway(''); }}>
                  Fix the score
                </button>
              )}
            </section>
          )}

          {v.state === 'waiting' && v.current && v.feed && outcome?.kind !== 'feed_mismatch' && (
            <section className="htc-box htc-box--warn" role="alert">
              <p className="htc-box__lead">The confirmed score doesn’t match the live score, so no points are paid yet. Please check it and enter it again.</p>
              <p className="htc-pair"><span>Confirmed</span><strong>{scoreLine(v, v.current)}</strong></p>
              <p className="htc-pair"><span>{v.feed.source === 'courtside' ? 'Courtside score at the half' : 'Live score at the half'}</span><strong>{scoreLine(v, v.feed)}</strong></p>
              <p className="htc-note htc-note--strong">If you’re sure your score is right, leave it. The cards will be settled from the official box score after the game.</p>
            </section>
          )}

          {v.state === 'final' && v.settled && (
            <section className="htc-box htc-box--ok">
              <p className="htc-box__lead">The halftime result is final.</p>
              {v.settled.home !== null && v.settled.away !== null && (
                <p className="htc-big">{scoreLine(v, { home: v.settled.home, away: v.settled.away })}</p>
              )}
              <p className="htc-note">
                {v.settled.by === 'confirmed' ? 'Settled from the score confirmed here.' : v.settled.by === 'posted' ? 'It wasn’t settled during the game, so it was settled from the official box score after the game.' : 'Settled from the live feed.'}
              </p>
            </section>
          )}

          {showForm && step === 'enter' && (
            <form className="htc-form" onSubmit={(e) => { e.preventDefault(); if (entered) setStep('review'); }}>
              <p className="htc-box__lead">{fixing ? 'Enter the corrected halftime score.' : 'Enter the score on the scoreboard at halftime.'}</p>
              <label className="htc-field">
                <span className="htc-field__label">{v.away} <em>(visitor)</em></span>
                <input className="htc-input" inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={3} value={away} onChange={(e) => setAway(e.target.value)} aria-label={`${v.away} halftime points`} />
              </label>
              <label className="htc-field">
                <span className="htc-field__label">{v.home} <em>(home)</em></span>
                <input className="htc-input" inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={3} value={home} onChange={(e) => setHome(e.target.value)} aria-label={`${v.home} halftime points`} />
              </label>
              <button type="submit" className="htc-btn" disabled={!entered}>Check</button>
              {fixing && <button type="button" className="htc-btn htc-btn--ghost" onClick={() => setFixing(false)}>Cancel</button>}
            </form>
          )}

          {v.refused.length > 0 && !(outcome?.kind === 'feed_mismatch' && v.refused.length === 1) && (
            <section className="htc-log" aria-label="Entries not used">
              <h2 className="htc-log__title">Entries not used</h2>
              <p className="htc-note">These didn’t match the live score, so no points were paid from them.</p>
              <ul className="htc-log__list">
                {v.refused.map((r, i) => (
                  <li key={i} className="htc-log__row">
                    <strong>{scoreLine(v, r)}</strong>
                    <span>{r.byName}, {etTime(r.at)}{r.feed ? ` · live score ${scoreLine(v, r.feed)}` : ''}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {showForm && step === 'review' && entered && (
            <section className="htc-box">
              <p className="htc-big">{scoreLine(v, entered)}.</p>
              {v.gameLabel && (
                <fieldset className="htc-pick">
                  <legend>Which game is this score from?</legend>
                  {(['womens', 'mens'] as const).map((g) => (
                    <label key={g} className={`htc-pick__one${which === g ? ' htc-pick__one--on' : ''}`}>
                      <input type="radio" name="which" checked={which === g} onChange={() => setWhich(g)} />
                      {g === 'womens' ? 'Women’s' : 'Men’s'}
                    </label>
                  ))}
                </fieldset>
              )}
              {v.gameLabel && which && which !== mine && (
                <p className="htc-error" role="alert">
                  This form is for the {v.gameLabel.word.toLowerCase()} game, so this score can’t be saved here.
                  {v.gameLabel.other && <> <Link href={`/my-games/${encodeURIComponent(v.gameLabel.other.eventId)}/halftime`}>Open the {v.gameLabel.other.word.toLowerCase()} game</Link>.</>}
                </p>
              )}
              <p className="htc-box__lead">Is this right?</p>
              <button type="button" className="htc-btn" disabled={busy || (!!v.gameLabel && which !== mine)} onClick={() => void confirm()}>{busy ? 'Confirming…' : 'Yes, confirm'}</button>
              <button type="button" className="htc-btn htc-btn--ghost" disabled={busy} onClick={() => setStep('enter')}>No, change it</button>
            </section>
          )}
        </>
      )}
    </main>
  );
}
