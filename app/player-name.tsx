'use client';

// A player's name. Signed in: a link to /players/[id], as always. Logged out: a link only
// while Nightly Leaders' switch is on (GET /players/:id is open to logged-out callers only
// then); with it off, or while that is being read, plain text, exactly as before
// 2026-12-29 -- the link would only send them to /login. Plain text inherits the
// surrounding colour and carries no hover. Used by the box score and the team season
// leaders; the Leaders page and home section link directly (they exist only when it's on).

import Link from 'next/link';
import { useAuth } from './auth-context';
import { useLeadersSwitch } from './leaders/leaders-data';

export function PlayerName({ playerId, name }: { playerId: string; name: string }) {
  const { token } = useAuth();
  const open = useLeadersSwitch();
  return token || open === true ? <Link href={`/players/${playerId}`}>{name}</Link> : <>{name}</>;
}
