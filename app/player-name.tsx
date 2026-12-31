'use client';

// A player's name. A link to /players/[id] whenever that page will open for the visitor:
// while Nightly Leaders' switch is on, for everyone, signed in or not (2026-12-30); with it
// off, for a signed-in role that could always read player pages (roles.ts), as before
// 2026-12-29. Otherwise plain text, which inherits the surrounding colour and carries no
// hover -- a link would only lead to a refusal. Used by the box score and the team season
// tables; the Leaders page and home section link directly (they exist only when it's on).

import Link from 'next/link';
import { useAuth } from './auth-context';
import { useLeadersSwitch } from './leaders/leaders-data';
import { canAccess } from './roles';

export function usePlayerPagesOpen(): boolean {
  const { token, user } = useAuth();
  const open = useLeadersSwitch();
  return open === true || (!!token && canAccess(user?.roles ?? [], '/players/x'));
}

export function PlayerName({ playerId, name }: { playerId: string; name: string }) {
  return usePlayerPagesOpen() ? <Link href={`/players/${playerId}`}>{name}</Link> : <>{name}</>;
}
