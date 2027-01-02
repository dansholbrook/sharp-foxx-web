'use client';

// THE FAN'S SQUARE BINGO CARDS WHEREVER THEY SHOW UP: the feed rail, My picks and cards,
// the profile, the card list and the game page. One wording for what a card is doing, so
// no two places can disagree about whether it won.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { bingoCardHref, bingoCardPath } from './play/play-links';
import { CardsClosedAtTip } from './play/next-open-bingo';
import { GameWord } from './game-label';
import { cardPointsTag } from './square-bingo-points';
import {
  etDateTime,
  eventStatusLabel,
  getMySquareBingoCard,
  getMySquareBingoCards,
  getSquareBingoResolution,
  hasKickedOff,
  squareBingoPatternsKnown,
  squareBingoWins,
  startLabel,
  EventDetail,
  SquareBingoCardList,
  SquareBingoCardListItem,
  squareBingoPoints,
} from './api';

export const squareBingoCardHref = bingoCardPath;

// What the fan came to find out: did it win, or what is it waiting for.
export function cardOutcome(
  c: Pick<SquareBingoCardListItem, 'status' | 'scheduledAt' | 'patternsVersion' | 'patternMasks' | 'result'>,
): { text: string; won: boolean } {
  if (c.status === 'final') {
    if (!c.result || c.result.status === 'unresolvable') return { text: 'Waiting on the box score', won: false };
    if (!squareBingoPatternsKnown(c)) return { text: 'Settled — open the card', won: false };
    const wins = squareBingoWins(c, c.result);
    if (wins.length === 0) return { text: 'No bingo this time', won: false };
    return { text: `${c.result.bingo ? 'Bingo! ' : ''}${wins.map((w) => w.name).join(', ')}`, won: true };
  }
  if (c.status === 'live') return { text: 'Game on — settles after the final', won: false };
  if (c.status === 'scheduled') {
    return { text: hasKickedOff(c.scheduledAt) ? 'Waiting on the final' : 'Settles after the final', won: false };
  }
  return { text: 'Card held — nothing settles unless the game is played', won: false };
}

export function cardWhen(c: SquareBingoCardListItem): string {
  const state =
    c.status === 'final' && c.awayScore !== null && c.homeScore !== null
      ? `Final ${c.awayScore}–${c.homeScore}`
      : c.status === 'scheduled' ? '' : eventStatusLabel(c.status);
  const start = startLabel(c.scheduledAt, c.startTimeTba, (iso) => etDateTime(iso, { zone: true }));
  return state ? `${start} · ${state}` : start;
}

export function SquareBingoCardRow({ c }: { c: SquareBingoCardListItem }) {
  const { text, won } = cardOutcome(c);
  // "+100 points" or "No points (daily limit)" once decided; nothing from an API before points.
  const tag = cardPointsTag(squareBingoPoints(c.points));
  return (
    <li>
      <Link href={squareBingoCardHref(c.eventId)} className={`sqb-mine${won ? ' sqb-mine--won' : ''}`}>
        <span className="sqb-mine__teams"><GameWord label={c.gameLabel} />{c.gameLabel ? ' ' : ''}{c.away} at {c.home}</span>
        <span className="sqb-mine__when">{cardWhen(c)}</span>
        <span className="sqb-mine__outcome">{text}</span>
        {tag && <span className="sqb-mine__points">{tag}</span>}
      </Link>
    </li>
  );
}

// ---- what is "in play" ----------------------------------------------------------------
// Upcoming, under way, or settled in the last two days (the rail's rule for picks). Wins
// first, then games under way, then the soonest to start, then the rest of the settled.
const RECENT_MS = 48 * 60 * 60 * 1000;

export function activeCards(items: SquareBingoCardListItem[], now = Date.now()): SquareBingoCardListItem[] {
  const at = (c: SquareBingoCardListItem) => new Date(c.scheduledAt).getTime();
  const rank = (c: SquareBingoCardListItem): number | null => {
    if (c.status === 'final') {
      // Two days from when it settled; from tip-off if there is no record to say when.
      if (now - new Date(c.settledAt ?? c.scheduledAt).getTime() > RECENT_MS) return null;
      return cardOutcome(c).won ? 0 : 3;
    }
    if (c.status === 'live') return 1;
    // Past its start with no final: still waiting, for two weeks at most.
    if (c.status === 'scheduled') return at(c) < now ? (now - at(c) > 7 * RECENT_MS ? null : 1) : 2;
    return null;   // postponed or canceled: nothing is in play
  };
  return items
    .map((c) => ({ c, r: rank(c) }))
    .filter((x): x is { c: SquareBingoCardListItem; r: number } => x.r !== null)
    .sort((a, b) => a.r - b.r || (a.r === 2 ? at(a.c) - at(b.c) : at(b.c) - at(a.c)))
    .map((x) => x.c);
}

// ---- a section of them ------------------------------------------------------------------
// Newest game first, as the API sends them. Best-effort: a failed read renders nothing.
export function MyCardsSection({ token, limit, whenEmpty = false }: { token: string; limit: number; whenEmpty?: boolean }) {
  const [list, setList] = useState<SquareBingoCardList | null>(null);
  useEffect(() => {
    let cancelled = false;
    getMySquareBingoCards(token)
      .then((l) => { if (!cancelled) setList(l); })
      .catch(() => { /* the section just does not appear */ });
    return () => { cancelled = true; };
  }, [token]);

  if (!list || (list.items.length === 0 && !whenEmpty)) return null;
  // What is in play leads, then the newest of the rest.
  const active = activeCards(list.items);
  const shown = [...active, ...list.items.filter((c) => !active.includes(c))].slice(0, limit);
  return (
    <section className="points-history">
      <div className="feedpicks__head">
        <h2 className="game-articles__head">Bingo cards</h2>
        {list.total > 0 && (
          <Link href="/arena/square-bingo" className="feedpicks__all">
            {list.total > shown.length ? `All ${list.total} cards →` : 'All your cards →'}
          </Link>
        )}
      </div>
      {shown.length > 0 ? (
        <ul className="sqb-mine__list">
          {shown.map((c) => <SquareBingoCardRow key={c.cardId} c={c} />)}
        </ul>
      ) : (
        <div className="results-empty">
          <p className="results-empty__title">No cards yet</p>
          <p className="results-empty__hint">
            Open a men’s basketball game before tip-off and tap Bingo to get one, free.{' '}
            <Link href="/games?sport=basketball">Find a game</Link>.
          </p>
        </div>
      )}
    </section>
  );
}

// ---- the way in, on a game page -----------------------------------------------------------
// THIS PAGE CANNOT SEE THE LEAGUE the API deals by (team_external_refs), so men's basketball
// is the nearest honest gate and the server is the authority: a game with no card for it gets
// the server's own sentence on the card page. Logged out, it is the same block behind a sign-in.
//
// SAYS WHETHER THE FAN HOLDS ONE. Until that is known, or if it cannot be read, the line
// claims neither. A game that is over offers nothing to a fan with no card.
export function SquareBingoEntry({ token, event }: { token: string | null; event: EventDetail }) {
  const [held, setHeld] = useState<{ text: string; won: boolean } | 'none' | null>(null);
  const { id, status, scheduledAt } = event;
  const playable = event.sport === 'basketball' && (!!event.gameLabel || (event.homeGender !== 'womens' && event.awayGender !== 'womens'));

  useEffect(() => {
    if (!token || !playable) return;
    let cancelled = false;
    (async () => {
      try {
        const card = await getMySquareBingoCard(token, id);
        if (!card) { if (!cancelled) setHeld('none'); return; }
        const r = status === 'final' ? (await getSquareBingoResolution(token, card.id)).resolution : null;
        const result = r && { status: r.status, unresolvable: r.unresolvable ?? null, bingo: r.bingo, lines: r.lines, patterns: r.patterns };
        if (!cancelled) setHeld(cardOutcome({ status, scheduledAt, patternsVersion: card.patternsVersion, patternMasks: card.patternMasks, result }));
      } catch {
        if (!cancelled) setHeld(null);
      }
    })();
    return () => { cancelled = true; };
  }, [token, playable, id, status, scheduledAt]);

  if (!playable) return null;
  const open = status === 'scheduled' || status === 'live';
  const before = status === 'scheduled' && !hasKickedOff(scheduledAt);
  // PAST THE START (2026-12-30): live, or scheduled with a confirmed start time that has
  // passed (no live score yet). The card page deals nothing then (its phaseOf), so this
  // offers no card: it says cards closed at tip-off and names the next game still open. A
  // second-half card, when one opens, is the "Your plays" block's (play-this-game.tsx), and
  // the page then leaves this entry out.
  const pastTip = status === 'live' || (status === 'scheduled' && !event.startTimeTba && hasKickedOff(scheduledAt));

  if (!token) {
    if (!open) return null;
    if (pastTip) return <CardsClosedAtTip token={null} eventId={id} />;
    return (
      <section className="sqb-entry sqb-entry--gated">
        <span className="sqb-entry__title">Bingo</span>
        <span className="sqb-entry__sub">{before ? 'A free card for this game, before tip-off' : 'A card for this game'}</span>
        {/* The home page's and Play page's destination (play/play-links.ts): /join, then the card. */}
        <Link href={bingoCardHref(id, false)} className="pubhome-btn-primary sqb-entry__cta" aria-label="Get my free card for this game">
          Get my free card
        </Link>
      </section>
    );
  }
  if (!open && (held === 'none' || held === null)) return null;
  if (pastTip && held === 'none') return <CardsClosedAtTip token={token} eventId={id} />;

  const sub =
    held === null ? 'A card for this game'
    : held !== 'none' ? `Your card: ${held.text}`
    : !before ? 'You have no card for this game. See if one is still open'
    : event.startTimeTba ? 'Cards open once the start time is set'
    : 'Get a free card before tip-off';
  const won = held !== null && held !== 'none' && held.won;
  return (
    <section className="sqb-entry">
      <Link href={squareBingoCardHref(id)} className={`sqb-entry__link${won ? ' sqb-entry__link--won' : ''}`}>
        <span className="sqb-entry__title">Bingo</span>
        <span className="sqb-entry__sub">{sub}</span>
      </Link>
    </section>
  );
}
