'use client';

// THE WHO WINS? PICK (2026-12-28, moved here 2026-12-29) -- one component for the two
// places a fan picks a side with points: "Now pick who wins." after "Get my card"
// (square-bingo/[eventId]/dealt.tsx) and the game page's "Play this game"
// (games/[id]/play-this-game.tsx). One copy, so a fix to the charge rules lands in both.
//
//   Two equal buttons, one per side. Tapping one only SELECTS it; the confirm button
//   then says "Pick Keiser for 25 points", and nothing is spent until that is tapped.
//   A second tap while the pick is in flight does nothing (a ref, not state, so two
//   taps in one frame cannot both pass), and the server refuses a second pick on the
//   same question anyway ("already picked"), so a fan can never be charged twice.
//   Not enough points: says so, with the caller's way out (`shortOffer`).
//   Already picked (this tab or another): shows the pick, asks nothing.
// The stake is the question's (server-owned); the balance is the points chip's
// context, and the pick's response moves it at once (applyBalance).
import { ReactNode, useRef, useState } from 'react';
import { getEventPlay, makePick } from '../api';
import { fanError } from '../fan-error';
import { usePoints } from '../points-context';

export interface WhoWinsQuestion { id: string; options: { key: string; label: string }[]; stake: number }
// picksLeft: Who Wins? picks left today after this one, when the daily limit is on.
export interface WhoWinsPicked { label: string; stake: number; picksLeft?: number | null }

const pts = (n: number) => n.toLocaleString('en-US');

export function WhoWinsPick({ token, eventId, question, picked: initial, title, titleId, sub, shortOffer, onPicked }: {
  token: string; eventId: string; question: WhoWinsQuestion; picked: WhoWinsPicked | null;
  title: string; titleId: string;
  // The line under the title before a pick; defaults to the cost and the payout.
  sub?: ReactNode;
  // What to offer a fan short of points (a free game).
  shortOffer: ReactNode;
  onPicked?: (p: WhoWinsPicked) => void;
}) {
  const { balance, applyBalance } = usePoints();
  const [choice, setChoice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [short, setShort] = useState(false);
  const [picked, setPicked] = useState<WhoWinsPicked | null>(initial);

  const stake = question.stake;
  const chosen = question.options.find((o) => o.key === choice) ?? null;
  const cantAfford = balance !== null && balance < stake;

  function done(p: WhoWinsPicked) {
    setPicked(p);
    onPicked?.(p);
  }

  async function confirm() {
    if (!chosen || inFlight.current || picked) return;
    if (cantAfford) { setShort(true); return; }
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await makePick(token, question.id, chosen.key);
      applyBalance(res.balance);
      done({ label: chosen.label, stake: res.stake, picksLeft: res.whoWinsPicksLeft ?? null });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'The pick did not go through.';
      if (/insufficient points/i.test(msg)) setShort(true);
      else if (/already picked/i.test(msg)) {
        // A pick from another tab or an earlier tap landed: show it, charge nothing more.
        const mine = await getEventPlay(token, eventId).then((r) => r.mine?.pick ?? null).catch(() => null);
        if (mine) done({ label: mine.label, stake: mine.stake });
        else setError(msg);
      } else setError(msg);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="pdealt-pick" role="group" aria-labelledby={titleId}>
      <h3 id={titleId} className="pdealt-pick-title">{title}</h3>
      {picked ? (
        <p className="pdealt-done" role="status">
          You picked {picked.label} for {pts(picked.stake)} points. Get {pts(picked.stake * 2)} back if they win.
          {picked.picksLeft != null && (
            <> {picked.picksLeft === 0 ? 'That was your last Who Wins? pick today.' : `You have ${picked.picksLeft} Who Wins? ${picked.picksLeft === 1 ? 'pick' : 'picks'} left today.`}</>
          )}
        </p>
      ) : (
        <>
          <p className="pdealt-pick-sub">
            {sub ?? <>Who Wins? costs {pts(stake)} points a pick. Get {pts(stake * 2)} back if you&rsquo;re right.</>}
          </p>
          <div className="pdealt-teams">
            {question.options.map((o) => (
              <button key={o.key} type="button" className="pdealt-team" aria-pressed={choice === o.key}
                disabled={busy} onClick={() => { setChoice(o.key); setShort(false); setError(null); }}>
                {o.label}
              </button>
            ))}
          </div>
          {chosen && !short && (
            <button type="button" className="pubhome-btn-primary-lg pdealt-confirm" onClick={confirm} disabled={busy}>
              {busy ? 'Picking…' : `Pick ${chosen.label} for ${pts(stake)} points`}
            </button>
          )}
          {short && (
            <p className="pdealt-short" role="status">
              You have {balance !== null ? pts(balance) : 'too few'} points, and this pick costs {pts(stake)}. {shortOffer}
            </p>
          )}
          {error && <div className="error">{fanError(error)}</div>}
        </>
      )}
    </div>
  );
}
