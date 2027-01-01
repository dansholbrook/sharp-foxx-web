'use client';

// "Signed in as Jordan. Not you? Sign out", for a shared phone that opened someone's link: the
// sign-up page, a party's link and a gym sign. Signing out stays on the page, which then shows
// what any visitor sees. Signed out, this draws nothing.
import { useAuth } from './auth-context';
import { markLoggedOut } from './safe-next';

export function NotYou({ name = true }: { name?: boolean }) {
  const { user, logout } = useAuth();
  if (!user) return null;
  return (
    <p className="not-you">
      {name && <>Signed in as {user.displayName}. </>}Not you?{' '}
      {/* logout() expects to be followed by the login page, which clears its mark. Here nothing is. */}
      <button type="button" onClick={() => { logout(); markLoggedOut(false); }}>Sign out</button>
    </p>
  );
}
