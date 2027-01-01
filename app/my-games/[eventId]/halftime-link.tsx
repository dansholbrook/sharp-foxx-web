'use client';

// "Confirm halftime score" on a game in My games: the way in to the gym confirmer
// (./halftime/page.tsx). Shown only to someone who can use it, and only where it matters:
// the API answers the confirmer's GET for an admin or the rep assigned to the game, and only
// on a Sidearm game (403 / 422 otherwise); it is also hidden while the game has no Four
// Corners cards (Four Corners off, or nobody has a card yet). Any failure hides it.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getSquareBingoHalftime, HalftimeConfirmView } from '../../api';

export function HalftimeConfirmLink({ token, eventId }: { token: string | null; eventId: string }) {
  const [view, setView] = useState<HalftimeConfirmView | null>(null);
  useEffect(() => {
    if (!token) return;
    let live = true;
    getSquareBingoHalftime(token, eventId).then((v) => { if (live) setView(v); }, () => { if (live) setView(null); });
    return () => { live = false; };
  }, [token, eventId]);
  if (!view || (view.cards === 0 && view.state === 'enter')) return null;
  const word = view.gameLabel ? `${view.gameLabel.word}: ` : '';
  const href = `/my-games/${encodeURIComponent(eventId)}/halftime`;
  if (view.state === 'final' || view.state === 'paying') {
    return <Link href={href} className="ws-halftime-link ws-halftime-link--quiet">{word}{word ? 'halftime' : 'Halftime'} score: {view.state === 'final' ? 'final' : 'confirmed'} →</Link>;
  }
  return (
    <Link href={href} className="ws-halftime-link">
      {word}{view.state === 'fixable' ? 'Halftime score: fix it' : view.state === 'waiting' ? 'Halftime score: check again' : 'Confirm halftime score'}
    </Link>
  );
}
