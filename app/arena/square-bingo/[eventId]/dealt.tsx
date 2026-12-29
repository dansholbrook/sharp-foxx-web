'use client';

// ============================================================================
// AFTER "GET MY CARD" (2026-12-28) -- shown once, straight after the card is dealt.
// A fan coming back to a card they already hold sees the full card, as before
// (page.tsx shows this only when the card was dealt in this visit).
//
//   "Your card is in."    a white box: the small 5x5 grid, the matchup, the tip time
//                         and "See my card" (back to the full card).
//   "Now pick who wins."  ONLY when this game has an open Who Wins? question: its two
//                         sides as equal buttons. Tapping one only SELECTS it; one
//                         button then says "Pick Keiser for 25 points", and nothing is
//                         spent until that is tapped. A second tap while the pick is
//                         in flight does nothing (a ref, not state, so two taps in one
//                         frame cannot both pass), and the server refuses a second pick
//                         on the same question anyway ("already picked"), so a fan can
//                         never be charged twice. Not enough points: says so, and
//                         offers a free game instead. No open question: straight to
//                         "Keep playing".
//   "Keep playing"        the other games open right now (GET /arena/open-today), one
//                         row each: drawing, name, the cost line, an orange link.
// The stake comes from the question (server-owned); the balance from the points chip's
// context. Nothing here is a guess: no question, no pick box.
// ============================================================================
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  etDateKey, etDateTime, getEventPredictions, getOpenToday, makePick, OpenToday, Prediction,
} from '../../../api';
import { fanError } from '../../../fan-error';
import { usePoints } from '../../../points-context';
import { BingoGrid, gameCards, KeepPlayingRow } from '../../../play/play-cards';
import { gamePath } from '../../../play/play-links';

// The question to offer: this game's open "who wins" question, still before its close.
function whoWinsQuestion(rows: Prediction[]): Prediction | null {
  const now = Date.now();
  return rows.find((p) => p.kind === 'winner' && p.status === 'open' && p.options.length === 2
    && (!p.locksAt || new Date(p.locksAt).getTime() > now)) ?? null;
}

function tipWords(iso: string, tba: boolean): string {
  const today = etDateKey(iso) === etDateKey(new Date().toISOString());
  if (tba) return today ? 'Today, time to be announced' : `${etDateTime(iso, { weekday: 'long', month: 'short', day: 'numeric' })}, time to be announced`;
  const time = etDateTime(iso, { hour: 'numeric', minute: '2-digit', zone: true });
  return today ? `Tip-off today at ${time}` : `Tip-off ${etDateTime(iso, { weekday: 'long', month: 'short', day: 'numeric' })} at ${time}`;
}

export function Dealt({ token, eventId, away, home, scheduledAt, startTimeTba, onSeeCard }: {
  token: string; eventId: string; away: string; home: string; scheduledAt: string; startTimeTba: boolean;
  onSeeCard: () => void;
}) {
  const { balance, applyBalance } = usePoints();
  // undefined = still reading; null = no open question (or the read failed): skip the box.
  const [question, setQuestion] = useState<Prediction | null | undefined>(undefined);
  const [open, setOpen] = useState<OpenToday | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [short, setShort] = useState(false);
  const [picked, setPicked] = useState<{ label: string; stake: number } | null>(null);
  const [now] = useState(() => new Date());

  useEffect(() => {
    let live = true;
    getEventPredictions(token, eventId)
      .then((rows) => {
        if (!live) return;
        const q = whoWinsQuestion(rows);
        setQuestion(q);
        if (q?.myPick) {
          const label = q.options.find((o) => o.key === q.myPick!.pickKey)?.label ?? q.myPick.pickKey;
          setPicked({ label, stake: q.myPick.stake });
        }
      })
      .catch(() => { if (live) setQuestion(null); });
    getOpenToday()
      .then((r) => { if (live && r.kind === 'ok') setOpen(r.open); })
      .catch(() => { /* no Keep playing list: nothing guessed */ });
    return () => { live = false; };
  }, [token, eventId]);

  const stake = question?.stake ?? 0;
  const chosen = question?.options.find((o) => o.key === choice) ?? null;
  const cantAfford = balance !== null && question != null && balance < stake;

  async function confirm() {
    if (!question || !chosen || inFlight.current || picked) return;
    if (cantAfford) { setShort(true); return; }
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await makePick(token, question.id, chosen.key);
      applyBalance(res.balance);
      setPicked({ label: chosen.label, stake: res.stake });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'The pick did not go through.';
      if (/insufficient points/i.test(msg)) setShort(true);
      else if (/already picked/i.test(msg)) {
        // A pick from another tab or an earlier tap landed: show it, charge nothing more.
        const rows = await getEventPredictions(token, eventId).catch(() => [] as Prediction[]);
        const q = whoWinsQuestion(rows) ?? rows.find((p) => p.id === question.id) ?? null;
        const mine = q?.myPick;
        if (mine) setPicked({ label: q!.options.find((o) => o.key === mine.pickKey)?.label ?? mine.pickKey, stake: mine.stake });
        else setError(msg);
      } else setError(msg);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  // A free game to offer a fan short of points: the first open one of these.
  const freeGame = open ? gameCards(open, now).find((c) => c.state === 'open' && (c.key === 'oracle' || c.key === 'pickem' || c.key === 'bingo')) : undefined;
  // The other games open now. Who Wins? is left out while this game's question is on
  // screen above: that box is the Who Wins? pick.
  const others = open ? gameCards(open, now).filter((c) => c.state === 'open' && !(question && c.key === 'predictions')) : [];

  return (
    <section className="pdealt" aria-labelledby="pdealt-title">
      <h2 id="pdealt-title" className="pdealt-title">Your card is in.</h2>
      <div className="pdealt-card">
        <BingoGrid size="sm" />
        <div>
          <p className="pdealt-match">{away} at {home}</p>
          <p className="pdealt-when">{tipWords(scheduledAt, startTimeTba)}</p>
          <button type="button" className="pdealt-see" onClick={onSeeCard}>See my card</button>
        </div>
      </div>

      {question && (
        <div className="pdealt-pick" role="group" aria-labelledby="pdealt-pick-title">
          <h3 id="pdealt-pick-title" className="pdealt-pick-title">Now pick who wins.</h3>
          {picked ? (
            <p className="pdealt-done" role="status">
              You picked {picked.label} for {picked.stake.toLocaleString('en-US')} points. Get {(picked.stake * 2).toLocaleString('en-US')} back if they win.
            </p>
          ) : (
            <>
              <p className="pdealt-pick-sub">
                Who Wins? costs {stake.toLocaleString('en-US')} points a pick. Get {(stake * 2).toLocaleString('en-US')} back if you&rsquo;re right.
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
                  {busy ? 'Picking…' : `Pick ${chosen.label} for ${stake.toLocaleString('en-US')} points`}
                </button>
              )}
              {short && (
                <p className="pdealt-short" role="status">
                  You have {balance !== null ? balance.toLocaleString('en-US') : 'too few'} points, and this pick costs {stake.toLocaleString('en-US')}.{' '}
                  {freeGame
                    ? <>Play {freeGame.name} instead. {freeGame.key === 'bingo' ? 'Your first card is free.' : 'It\u2019s free.'} <Link href={gamePath(freeGame.key, open!)}>{freeGame.cta}</Link></>
                    : <>Your bingo card is free. <button type="button" className="pdealt-see" onClick={onSeeCard}>See my card</button></>}
                </p>
              )}
              {error && <div className="error">{fanError(error)}</div>}
            </>
          )}
        </div>
      )}

      {question !== undefined && (
        <div>
          <h3 className="pkeep-title">Keep playing</h3>
          {others.length > 0 ? (
            <ul className="pkeep-list">
              {others.map((c) => <KeepPlayingRow key={c.key} card={c} href={(p) => p} />)}
            </ul>
          ) : (
            <p className="pkeep-empty">Nothing else is open right now. <Link href="/play" className="pkeep-link">See every game <span aria-hidden="true">→</span></Link></p>
          )}
        </div>
      )}
    </section>
  );
}
