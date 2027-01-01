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
//                         row each: drawing, name, the cost line, an orange link. Games
//                         the fan already played today are left out (2026-12-29), and
//                         with nothing left the section is not shown.
//   Today's games         the fan's checklist for today (play/today-checklist.tsx), read
//                         again after a pick here so Who Wins? turns to Played.
// The stake comes from the question (server-owned); the balance from the points chip's
// context. Nothing here is a guess: no question, no pick box.
// THE PICK ITSELF is play/who-wins-pick.tsx (2026-12-29), shared with the game page's
// "Play this game": one copy of the charge rules described above.
// ============================================================================
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  etDateKey, etDateTime, getEventPredictions, getOpenToday, OpenToday, Prediction,
} from '../../../api';
import { BingoGrid, gameCards, KeepPlayingRow } from '../../../play/play-cards';
import { gamePath } from '../../../play/play-links';
import { playedToday, TodayChecklist, useTodayChecklist } from '../../../play/today-checklist';
import { startWordCap } from '../../../start-words';
import { WhoWinsPick, WhoWinsPicked } from '../../../play/who-wins-pick';

// The question to offer: this game's open "who wins" question, still before its close.
function whoWinsQuestion(rows: Prediction[]): Prediction | null {
  const now = Date.now();
  return rows.find((p) => p.kind === 'winner' && p.status === 'open' && p.options.length === 2
    && (!p.locksAt || new Date(p.locksAt).getTime() > now)) ?? null;
}

function tipWords(iso: string, tba: boolean, sport: string): string {
  const today = etDateKey(iso) === etDateKey(new Date().toISOString());
  if (tba) return today ? 'Today, time to be announced' : `${etDateTime(iso, { weekday: 'long', month: 'short', day: 'numeric' })}, time to be announced`;
  const time = etDateTime(iso, { hour: 'numeric', minute: '2-digit', zone: true });
  return today ? `${startWordCap(sport)} today at ${time}` : `${startWordCap(sport)} ${etDateTime(iso, { weekday: 'long', month: 'short', day: 'numeric' })} at ${time}`;
}

export function Dealt({ token, eventId, away, home, sport, scheduledAt, startTimeTba, onSeeCard }: {
  token: string; eventId: string; away: string; home: string; sport: string; scheduledAt: string; startTimeTba: boolean;
  onSeeCard: () => void;
}) {
  // undefined = still reading; null = no open question (or the read failed): skip the box.
  const [question, setQuestion] = useState<Prediction | null | undefined>(undefined);
  const [open, setOpen] = useState<OpenToday | null>(null);
  const [picked, setPicked] = useState<WhoWinsPicked | null>(null);
  const [checkVersion, setCheckVersion] = useState(0);
  const [now] = useState(() => new Date());
  const checklist = useTodayChecklist(token, checkVersion);

  useEffect(() => {
    let live = true;
    getEventPredictions(token, eventId)
      .then((rows) => {
        if (!live) return;
        const q = whoWinsQuestion(rows);
        if (q?.myPick) {
          const label = q.options.find((o) => o.key === q.myPick!.pickKey)?.label ?? q.myPick.pickKey;
          setPicked({ label, stake: q.myPick.stake });
        }
        setQuestion(q);
      })
      .catch(() => { if (live) setQuestion(null); });
    getOpenToday()
      .then((r) => { if (live && r.kind === 'ok') setOpen(r.open); })
      .catch(() => { /* no Keep playing list: nothing guessed */ });
    return () => { live = false; };
  }, [token, eventId]);

  // A free game to offer a fan short of points: the first open one of these.
  const freeGame = open ? gameCards(open, now).find((c) => c.state === 'open' && (c.key === 'oracle' || c.key === 'pickem' || c.key === 'bingo')) : undefined;
  // The other games open now, less what the fan already played today (the checklist's
  // own answer, 2026-12-29). Who Wins? is also left out while this game's question is on
  // screen above: that box is the Who Wins? pick.
  const played = playedToday(checklist);
  const others = open ? gameCards(open, now).filter((c) => c.state === 'open' && !played.has(c.key) && !(question && c.key === 'predictions')) : [];
  // Shown once both reads have answered (a failed checklist read leaves nothing out), and
  // hidden when nothing is left to offer.
  const showKeep = question !== undefined && checklist !== undefined && others.length > 0;

  return (
    <section className="pdealt" aria-labelledby="pdealt-title">
      <h2 id="pdealt-title" className="pdealt-title">Your card is in.</h2>
      <div className="pdealt-card">
        <BingoGrid size="sm" />
        <div>
          <p className="pdealt-match">{away} at {home}</p>
          <p className="pdealt-when">{tipWords(scheduledAt, startTimeTba, sport)}</p>
          <button type="button" className="pdealt-see" onClick={onSeeCard}>See my card</button>
        </div>
      </div>

      {question && (
        <WhoWinsPick token={token} eventId={eventId} picked={picked}
          question={{ id: question.id, options: question.options, stake: question.stake }}
          title="Now pick who wins." titleId="pdealt-pick-title"
          onPicked={() => setCheckVersion((v) => v + 1)}
          shortOffer={freeGame
            ? <>Play {freeGame.name} instead. {freeGame.key === 'bingo' ? 'Your first card is free.' : 'It\u2019s free.'} <Link href={gamePath(freeGame.key, open!)}>{freeGame.cta}</Link></>
            : <>Your bingo card is free. <button type="button" className="pdealt-see" onClick={onSeeCard}>See my card</button></>} />
      )}

      {showKeep && (
        <div>
          <h3 className="pkeep-title">Keep playing</h3>
          <ul className="pkeep-list">
            {others.map((c) => <KeepPlayingRow key={c.key} card={c} href={(p) => p} />)}
          </ul>
        </div>
      )}

      <TodayChecklist list={checklist} />
    </section>
  );
}
