'use client';

// / -- THE PUBLIC HOME. Sign-in moved to /login (2026-12-15).
//
// THE DESIGNED HOME PAGE (2026-12-16): home/home-page.tsx. The games list that sat
// here moved out; /games keeps the full browse, unchanged.
//
// A SIGNED-IN VISITOR STILL LANDS WHERE THEY ALWAYS DID: landingFor(roles), the
// same landing /login sends them to (/feed, or /nil for an athlete). Nothing renders
// for them here in the meantime, so the page never flashes before the redirect.
import { markReplace } from './nav-trail';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from './auth-context';
import { HomePage as PublicHome } from './home/home-page';
import { landingFor } from './roles';

export default function HomePage() {
  const router = useRouter();
  const { token, user } = useAuth();

  useEffect(() => {
    if (token) { markReplace(); router.replace(landingFor(user?.roles ?? [])); }
  }, [token, user, router]);

  if (token) return null;
  return <PublicHome />;
}
