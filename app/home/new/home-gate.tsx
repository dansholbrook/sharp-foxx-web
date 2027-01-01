'use client';

// WHICH HOME PAGE, AND FOR WHOM. `read` null: the page from before (home-page.tsx), loaded only
// then, behind the same "Restoring your session" wait it always had.
//
// The new page arrives as HTML for a visitor, before any code. A browser that holds a session would
// flash it, so the small script below hides it there, before the first paint, until the session
// is known. Staff and athletes still go to their own pages (landingFor), as before.
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { ReactNode, useEffect } from 'react';
import { SessionRestoring, useAuth } from '../../auth-context';
import { markReplace } from '../../nav-trail';
import { landingFor } from '../../roles';
import { PublicBar } from '../../site-header';
import type { HomeRead } from './read';

const Before = dynamic(() => import('../home-page').then((m) => m.HomePage));
const SignedIn = dynamic(() => import('./signed-in'), { loading: () => <div className="nh-hold" aria-hidden="true" /> });
const HIDE = `try{if(localStorage.getItem('sf_session'))document.currentScript.parentNode.setAttribute('data-had','')}catch(e){}`;

export function HomeGate({ read, children }: { read: HomeRead | null; children: ReactNode }) {
  const router = useRouter();
  const { token, user, restoring } = useAuth();
  const landing = token ? landingFor(user?.roles ?? []) : '/';
  useEffect(() => {
    if (token && landing !== '/') { markReplace(); router.replace(landing); }
  }, [token, landing, router]);

  if (!read && restoring) return <SessionRestoring />;
  if (token && landing !== '/') return null;
  if (!read) return <Before />;
  if (token) return <div key="in" className="nh"><SignedIn token={token} read={read} /></div>;
  return (
    <div key="out" className="nh" data-known={restoring ? undefined : ''} suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: HIDE }} />
      {restoring && <PublicBar pathname="/" signupOpen={false} />}
      {children}
    </div>
  );
}
