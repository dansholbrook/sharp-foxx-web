'use client';

// A link to /login that brings the visitor BACK here afterwards (/login?next=...;
// safe-next.ts decides what "here" may be). Used by the logged-out header's Log in.
// SignUpLink is the same to /join: the gated "Join free to play" on a game and in the
// game list use it, because /join offers "Sign in" too.
//
// THE HREF CARRIES THE PATH; THE CLICK CARRIES THE QUERY TOO. The rendered href is
// built from the pathname so it is right without JavaScript and identical on server
// and client. The list pages mirror their filters into the query string with
// router.replace, which a pathname does not see -- so a plain click reads the live
// location at that moment and takes it along (a /games?scope=all visitor comes back
// to scope=all). Modified clicks (new tab, etc.) keep the browser's own handling.

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { markReplace } from './nav-trail';
import { joinHref, loginHref, safeNext } from './safe-next';

const markReplaceOnPlainClick = (e: MouseEvent) => {
  if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) markReplace();
};

type LinkProps = { className?: string; children: ReactNode };

export const SignInLink = (p: LinkProps) => <FromHere {...p} hrefFor={loginHref} />;
export const SignUpLink = (p: LinkProps) => <FromHere {...p} hrefFor={joinHref} />;

// Between /login and /join: hands on the ?next= that is already in the address, so
// "Join free" on the login page does not forget where the visitor was headed.
// useSearchParams needs a Suspense boundary; until it resolves the link is the plain one.
export function EntryLink({ to, ...p }: LinkProps & { to: 'login' | 'join' }) {
  return (
    <Suspense fallback={<Link href={`/${to}`} className={p.className}>{p.children}</Link>}>
      <CarryNext {...p} hrefFor={to === 'login' ? loginHref : joinHref} />
    </Suspense>
  );
}
function CarryNext({ className, children, hrefFor }: LinkProps & { hrefFor: typeof loginHref }) {
  // replace: one step of signing in, so one history entry (nav-trail.ts).
  return <Link replace onClick={markReplaceOnPlainClick} href={hrefFor(safeNext(useSearchParams().get('next')))} className={className}>{children}</Link>;
}

function FromHere({ className, children, hrefFor }: LinkProps & { hrefFor: typeof loginHref }) {
  const pathname = usePathname();
  const router = useRouter();
  function onClick(e: MouseEvent<HTMLAnchorElement>) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    router.push(hrefFor(window.location.pathname + window.location.search));
  }
  return (
    <Link href={hrefFor(pathname)} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}
