'use client';

// / -- THE PUBLIC HOME. Sign-in moved to /login (2026-12-15).
//
// THE DESIGNED HOME PAGE (2026-12-16): home/home-page.tsx. The games list that sat
// here moved out; /games keeps the full browse, unchanged.
//
// SIGNED IN: a fan stays here (2026-12-29) -- home leads with My games. Staff and
// athletes still go to their own landing (landingFor), as /login sends them; nothing
// renders for them in the meantime, so the page never flashes before the redirect.
import { markReplace } from './nav-trail';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from './auth-context';
import { HomePage as PublicHome } from './home/home-page';
import { landingFor } from './roles';

export default function HomePage() {
  const router = useRouter();
  const { token, user } = useAuth();

  const landing = token ? landingFor(user?.roles ?? []) : '/';
  useEffect(() => {
    if (token && landing !== '/') { markReplace(); router.replace(landing); }
  }, [token, landing, router]);

  if (token && landing !== '/') return null;
  return <PublicHome />;
}
