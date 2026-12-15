'use client';

// A link to /login that brings the visitor BACK here afterwards (/login?next=...;
// safe-next.ts decides what "here" may be). Used by every gated "Sign in to play"
// and by the logged-out header's Sign in.
//
// THE HREF CARRIES THE PATH; THE CLICK CARRIES THE QUERY TOO. The rendered href is
// built from the pathname so it is right without JavaScript and identical on server
// and client. The list pages mirror their filters into the query string with
// router.replace, which a pathname does not see -- so a plain click reads the live
// location at that moment and takes it along (a /games?scope=all visitor comes back
// to scope=all). Modified clicks (new tab, etc.) keep the browser's own handling.

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { MouseEvent, ReactNode } from 'react';
import { loginHref } from './safe-next';

export function SignInLink({ className, children }: { className?: string; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  function onClick(e: MouseEvent<HTMLAnchorElement>) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    router.push(loginHref(window.location.pathname + window.location.search));
  }
  return (
    <Link href={loginHref(pathname)} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}
