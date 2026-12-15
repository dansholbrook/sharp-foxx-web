'use client';

// A player's name: a link to /players/[id] when signed in, plain text when not.
// /players/[id] needs a session, so for a logged-out visitor the link would only
// send them to /login (2026-12-15). Plain text inherits the surrounding colour and
// carries no hover -- it must not look like something to click. Used by the box
// score and the team season leaders.

import Link from 'next/link';
import { useAuth } from './auth-context';

export function PlayerName({ playerId, name }: { playerId: string; name: string }) {
  const { token } = useAuth();
  return token ? <Link href={`/players/${playerId}`}>{name}</Link> : <>{name}</>;
}
