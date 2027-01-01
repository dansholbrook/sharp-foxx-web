'use client';

// CARDS CLOSED AT TIP-OFF (2026-12-30) -- what a game page says about bingo once its start
// time has passed and the fan holds no card: no button that cannot deal, and the next game
// that still deals one (the Play page's list, home-data pickBingoDay's read, less this game
// and the games the fan already holds a card on). Nothing left this week: the line alone.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { EventListItem, teamLabel } from '../api';
import { bingoWhen, homeSource } from '../home/home-data';
import { cardOpenNow } from './cards-open';
import { bingoCardHref } from './play-links';

const holds = (e: EventListItem) => e.chips?.bingo?.state === 'in';

export function useNextOpenBingo(token: string | null, exceptId: string): EventListItem | null | undefined {
  const [next, setNext] = useState<EventListItem | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    const now = new Date();
    homeSource()
      .then((src) => src.bingoGames(now, token))
      .then((r) => {
        if (!live) return;
        const items = r.kind === 'ok' ? r.items : [];
        const first = items
          .filter((e) => e.id !== exceptId && cardOpenNow(e, now) && !holds(e))
          // Basketball first, so an NFL kickoff never takes the place of the next college game.
          .sort((a, b) => Number(a.bingo?.league === 'nfl') - Number(b.bingo?.league === 'nfl') || a.scheduledAt.localeCompare(b.scheduledAt) || a.id.localeCompare(b.id))[0];
        setNext(first ?? null);
      })
      .catch(() => { if (live) setNext(null); });
    return () => { live = false; };
  }, [token, exceptId]);
  return next;
}

export function CardsClosedAtTip({ token, eventId }: { token: string | null; eventId: string }) {
  const next = useNextOpenBingo(token, eventId);
  const now = new Date();
  return (
    <section className="sqb-entry sqb-closed" aria-label="Bingo">
      <span className="sqb-entry__title">Bingo</span>
      <span className="sqb-entry__sub">Cards closed at tip-off.</span>
      {next && (
        <span className="sqb-closed__next">
          Cards are open for {next.gameLabel ? `${next.gameLabel.word}: ` : ''}{teamLabel(next.awayInstitution, next.awayTeam) || 'Away team'} {next.neutralSite ? 'vs' : 'at'}{' '}
          {teamLabel(next.homeInstitution, next.homeTeam) || 'Home team'}, {bingoWhen(next, now)}.{' '}
          <Link href={bingoCardHref(next.id, !!token)} className="pubhome-btn-primary sqb-entry__cta">Get my free card</Link>
        </span>
      )}
    </section>
  );
}
