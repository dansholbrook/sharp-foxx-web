'use client';

// THE NEXT CARD (2026-12-29): on a card page whose game has started or ended, the next
// game a card can still be had for, with its one button. One read (GET /events?bingo=open
// from now), nothing when there is none or the read fails.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { EventListItem, getGames, teamLabel, etDateTime } from '../../../api';
import { labelled } from '../../../game-label';
import { bingoCardHref } from '../../../play/play-links';
import { cardOpenNow } from '../../../play/cards-open';
import { isOtherBingo } from '../../../home/home-data';

export function NextCard({ token, eventId }: { token: string; eventId: string }) {
  const [next, setNext] = useState<EventListItem | null>(null);
  useEffect(() => {
    let live = true;
    getGames(token, { bingo: 'open', dateFrom: new Date().toISOString(), limit: 5, include: 'chips' })
      .then((p) => {
        if (!live) return;
        const now = new Date();
        const open = p.items.filter((e) => e.id !== eventId && cardOpenNow(e, now) && e.chips?.bingo?.state !== 'in');
        setNext(open.find((e) => !isOtherBingo(e)) ?? open[0] ?? null);   // basketball first
      })
      .catch(() => {});
    return () => { live = false; };
  }, [token, eventId]);
  if (!next) return null;
  const name = `${teamLabel(next.awayInstitution, next.awayTeam) || 'Away team'} ${next.neutralSite ? 'vs' : 'at'} ${teamLabel(next.homeInstitution, next.homeTeam) || 'Home team'}`;
  return (
    <div className="sqb-next">
      <p className="sqb-next__lead">Next game with cards open</p>
      <p className="sqb-next__game">{labelled(next.gameLabel, name)}</p>
      <p className="sqb-next__when">{etDateTime(next.scheduledAt, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true })}</p>
      <Link href={bingoCardHref(next.id, true)} className="pubhome-btn-primary sqb-next__btn">Get my card</Link>
    </div>
  );
}
