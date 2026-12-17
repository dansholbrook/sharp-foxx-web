'use client';

// Which look a page wears. The whole tree -- header, page, and the "Restoring your
// session" bar -- sits in this one element; on a moved page it is .sf-page, which
// re-points the colour and type tokens (globals.css). The path list is isNewLookPath.
//
// A page still on gold that a fan can open is .sf-brand, which changes the wordmark and
// nothing else: the brand must not switch between gold serif and white sans as a fan moves
// around. "A fan can open it" is roles.ts's answer, not a second list. Staff pages get
// neither.

import { usePathname } from 'next/navigation';
import { createContext, useContext, useLayoutEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { isNewLookPath } from './public-paths';
import { canAccess } from './roles';

// For the one page with no path of its own: not-found.tsx, which is navy at any address.
const SetNavy = createContext<(on: boolean) => void>(() => {});
export function useNavyLook(): void {
  const set = useContext(SetNavy);
  useLayoutEffect(() => {
    set(true);
    return () => set(false);
  }, [set]);
}

export function Look({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [navy, setNavy] = useState(false);
  const look = navy || isNewLookPath(pathname) ? 'sf-page' : canAccess(['viewer'], pathname) ? 'sf-brand' : undefined;
  return <SetNavy.Provider value={setNavy}><div className={look}>{children}</div></SetNavy.Provider>;
}
