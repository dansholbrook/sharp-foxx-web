// WHICH GAME IS THIS: "Women's" or "Men's" in words, and the day's other game (API
// src/modules/arena/game-pair.ts). The API sends `gameLabel` only where a word is needed: always on
// a women's college game, and on a men's game only when that school's women play in the same gym
// that day. Nothing here draws anything without it, so every other page is unchanged.
//
// No 'use client': the QR landing page renders these on the server.
import Link from 'next/link';
import { etTime, GameLabel } from './api';
import { bingoCardHref } from './play/play-links';

export const labelled = (label: GameLabel | undefined | null, text: string) => (label ? `${label.word}: ${text}` : text);

export function GameWord({ label }: { label: GameLabel | undefined | null }) {
  return label ? <span className="gword">{label.word}</span> : null;
}

const when = (at: string, tba: boolean | null | undefined, status: string, home: number | null, away: number | null) =>
  status === 'final' ? (home !== null && away !== null ? `Final ${away}\u2060–\u2060${home}` : 'Final') : tba ? 'time TBA' : etTime(at);

// The two games at the top: "Women's 12:00 PM" and "Men's 2:00 PM", earliest first. The one the
// page is on is marked in words and to a screen reader; the other is one tap.
export function DayGames({ label, here, hrefFor }: {
  label: GameLabel | undefined | null;
  here: { scheduledAt: string; startTimeTba?: boolean | null; status: string; homeScore: number | null; awayScore: number | null };
  hrefFor: (eventId: string) => string;
}) {
  if (!label) return null;
  const other = label.other;
  if (!other) return <p className="daygames daygames--one"><GameWord label={label} /> <span>{when(here.scheduledAt, here.startTimeTba, here.status, here.homeScore, here.awayScore)}</span></p>;
  const mine = (
    <span key="here" className="daygames__game daygames__game--here" aria-current="page">
      <strong>{label.word} {when(here.scheduledAt, here.startTimeTba, here.status, here.homeScore, here.awayScore)}</strong>
      <span className="daygames__tag">You’re on this one</span>
    </span>
  );
  const theirs = (
    <Link key="other" href={hrefFor(other.eventId)} className="daygames__game">
      <strong>{other.word} {when(other.scheduledAt, other.startTimeTba, other.status, other.homeScore, other.awayScore)}</strong>
      <span className="daygames__tag">Go to this game</span>
    </Link>
  );
  const first = Date.parse(here.scheduledAt) <= Date.parse(other.scheduledAt);
  return <nav className="daygames" aria-label="Today’s two games">{first ? [mine, theirs] : [theirs, mine]}</nav>;
}

// After this game ends, the day's other card, while it can still be had. `now` guards a page left open.
export function OtherCardOffer({ label, over, signedIn }: { label: GameLabel | undefined | null; over: boolean; signedIn: boolean }) {
  const o = label?.other;
  if (!over || !o || !o.cardsOpen || Date.parse(o.scheduledAt) <= Date.now()) return null;
  return (
    <section className="daynext">
      <p className="daynext__lead">The {o.word.toLowerCase()} game is next, {etTime(o.scheduledAt)}.</p>
      <Link href={bingoCardHref(o.eventId, signedIn)} className="pubhome-btn-primary daynext__btn">Get my {o.word.toLowerCase()} card</Link>
    </section>
  );
}
