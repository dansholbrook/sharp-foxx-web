'use client';

// Which look a page wears. The whole tree -- header, page, and the "Restoring your
// session" bar -- sits in this one element; on a moved page it is .sf-page, which
// re-points the colour and type tokens (globals.css). The path list is isNewLookPath.

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { isNewLookPath } from './public-paths';

export function Look({ children }: { children: ReactNode }) {
  return <div className={isNewLookPath(usePathname()) ? 'sf-page' : undefined}>{children}</div>;
}
