'use client';

// /arena/square-bingo — THE FAN'S OWN SQUARE BINGO CARDS, newest game first. The way back
// to a card: before this (2026-12-16) the only one was its URL. Linked from My picks
// and cards, the profile, the Arena and every card.
//
// The server decides whose cards these are (the token) and what each one won. Nothing is
// issued here: a card comes from a game's page, or a QR sign.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../../auth-context';
import { AccessDenied } from '../../nav';
import { canAccess } from '../../roles';
import { loginHrefHere } from '../../safe-next';
import { getMySquareBingoCards, SquareBingoCardList } from '../../api';
import { BackLink } from '../../back-link';
import { SquareBingoCardRow } from '../../square-bingo-mine';
import { fanError } from '../../fan-error';

export default function MySquareBingoCardsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { token, user } = useAuth();
  const allowed = canAccess(user?.roles ?? [], pathname);
  const [list, setList] = useState<SquareBingoCardList | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      router.replace(loginHrefHere());
      return;
    }
    if (!allowed) return;
    let cancelled = false;
    getMySquareBingoCards(token)
      .then((l) => { if (!cancelled) { setList(l); setError(null); } })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load your cards'); });
    return () => { cancelled = true; };
  }, [token, router, allowed]);

  if (!token) return null;
  if (!allowed) return <AccessDenied />;

  return (
    <main className="sqb-page">
      <BackLink fallbackHref="/arena" fallbackLabel="the Arena" />
      <h1 className="sqb-mine__title">My Square Bingo cards</h1>
      {error && <div className="error">{fanError(error)}</div>}
      {!error && !list && <div className="card muted">Finding your cards…</div>}
      {list && list.items.length === 0 && (
        <section className="sqb-issue">
          <p className="sqb-issue__lead">
            You don’t have a card yet. Open a men’s basketball game before tip-off and tap
            Square Bingo to get one, free.
          </p>
          <Link href="/games?sport=basketball">Find a game →</Link>
        </section>
      )}
      {list && list.items.length > 0 && (
        <>
          <p className="sqb-mine__more">
            <Link href="/games?sport=basketball">Get another card →</Link>
          </p>
          <ul className="sqb-mine__list">
            {list.items.map((c) => <SquareBingoCardRow key={c.cardId} c={c} />)}
          </ul>
        </>
      )}
      {list && list.total > list.items.length && (
        <p className="sqb-fineprint">Showing your latest {list.items.length} of {list.total} cards.</p>
      )}
    </main>
  );
}
