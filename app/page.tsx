'use client';

// / -- THE PUBLIC HOME (2026-12-15). Sign-in moved to /login.
//
// FOR NOW IT IS THE GAMES LIST, NOT A DESIGN: the same component as /games
// (games/games-browse.tsx), with its filters mirrored into /'s own query string.
// The designed home page replaces this file's body separately.
//
// A SIGNED-IN VISITOR STILL LANDS WHERE THEY ALWAYS DID: landingFor(roles), the
// same landing /login sends them to (/feed, or /nil for an athlete). Nothing renders
// for them here in the meantime, so the list never flashes before the redirect.
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from './auth-context';
import { GamesBrowse } from './games/games-browse';
import { landingFor } from './roles';

export default function HomePage() {
  const router = useRouter();
  const { token, user } = useAuth();

  useEffect(() => {
    if (token) router.replace(landingFor(user?.roles ?? []));
  }, [token, user, router]);

  if (token) return null;
  return <GamesBrowse basePath="/" />;
}
