import type { ReactNode } from 'react';
import { onlyIf } from '../only-if';

export const dynamic = 'force-dynamic';

// Every /party page, while GAME_PARTIES_ENABLED is on.
export default async function PartyLayout({ children }: { children: ReactNode }) {
  await onlyIf('/parties/status');
  return children;
}
