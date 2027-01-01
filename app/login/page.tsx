'use client';

import { leaveEntryPage, markReplace } from '../nav-trail';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { login, devLogin, LoginResponse } from '../api';
import { useAuth } from '../auth-context';
import { landingFor } from '../roles';
import { markLoggedOut, safeNext } from '../safe-next';
import { fanError } from '../fan-error';
import { partyErrand, tapped, typed } from '../party/on-the-way';
import { EntryLink } from '../sign-in-link';
import { useSignupEnabled } from '../signup-status';

// /login -- the front door: a branded email + password sign-in. It lived at /
// until 2026-12-15, when / became the public home; every sign-in redirect and
// link now points here (auth-context.tsx's 401 handler included). On success, if the
// account is still on a temporary password (mustChangePassword) we route to the
// change-password step BEFORE the normal role landing; otherwise we land the
// user on the right page for their role.
//
// The legacy dev login (a bare userId/UUID -> a minted token) still works and is
// tucked behind a "Developer sign-in" toggle for test users not yet migrated to
// a password. Dev logins carry no mustChangePassword, so it's treated as false.
const SHOW_DEV_SIGNIN = process.env.NODE_ENV !== 'production';

function LoginForm() {
  const router = useRouter();
  const { setSession } = useAuth();
  // ?next= -- where the visitor was when they chose to sign in (a gated "Sign in to
  // play"). Honoured only as a same-origin relative path; see safe-next.ts.
  const next = safeNext(useSearchParams().get('next'));
  // On the way to a party: say so, and help with a mistyped password.
  const { guest, host } = partyErrand(next); const forParty = !!guest || host; const signupOpen = useSignupEnabled();
  const [showPassword, setShowPassword] = useState(false);
  useEffect(() => { const d = forParty ? typed.get() : null; if (d) setEmail((v) => v || d.email); }, [forParty]);

  useEffect(() => markLoggedOut(false), []);   // the log-out redirect has landed

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Developer (UUID) sign-in, hidden behind a toggle with its own state.
  const [devOpen, setDevOpen] = useState(false);
  const [userId, setUserId] = useState('');
  const [devError, setDevError] = useState<string | null>(null);
  const [devBusy, setDevBusy] = useState(false);

  // Shared landing: honor mustChangePassword on EVERY path (absent -> false). The
  // forced password change still comes first, and carries `next` through it.
  // Otherwise back to where they were, else the role landing as before.
  function proceed(res: LoginResponse) {
    if (forParty) typed.clear();
    if (guest) tapped.set(guest);       // the button said "Sign in and join"
    setSession(res);
    if (res.mustChangePassword) {
      markReplace();
      router.replace(`/account/password?first=1${next ? `&next=${encodeURIComponent(next)}` : ''}`);
    } else leaveEntryPage(router, next ?? landingFor(res.user.roles));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      proceed(await login(email.trim(), password));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  }

  async function onDevSubmit(e: React.FormEvent) {
    e.preventDefault();
    setDevError(null);
    setDevBusy(true);
    try {
      proceed(await devLogin(userId.trim()));
    } catch (err) {
      setDevError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setDevBusy(false);
    }
  }

  return (
    <main className={`apply-page${forParty ? ' join-page--party' : ''}`}>
      <div className="masthead">
        <span className="masthead-kicker">Members</span>
        <h1 className="masthead-title">Sign in</h1>
        <p className="masthead-standfirst">
          {guest ? 'Welcome back. Sign in and you’re in the party.' : host ? 'Sign in, then set up your party.' : 'Welcome back. Sign in with your email and password.'}
        </p>
      </div>

      <section className="card game apply-card">
        <span className="game-kicker">Sign in</span>
        <h2>Your account</h2>

        <form onSubmit={onSubmit} className="rep-form apply-form">
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="username"
              spellCheck={false}
            />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
              autoComplete="current-password"
            />
          </div>

          {forParty && <label className="checkbox-label join-show"><input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />Show password</label>}

          <div className={`rep-form-actions${forParty ? ' join-actions' : ''}`}>
            <button type="submit" disabled={busy || !email.trim() || !password}>
              {busy ? 'Signing in…' : guest ? 'Sign in and join' : 'Sign in'}
            </button>
            {forParty && signupOpen && <span className="join-signin-nudge">New here?{' '}<EntryLink to="join" className="apply-signin-link">Make a free account</EntryLink></span>}
          </div>

          {error && <div className="error rep-form-msg" role="alert">{forParty && error.startsWith('401') ? 'That email and password don’t match. Tap Show password to check your typing, then try again.' : fanError(error)}</div>}
        </form>
      </section>

      {/* Legacy UUID login for test users not yet migrated to a password. Never in a
          production build (2026-12-27): NODE_ENV is inlined at build time, so the
          button is not in the shipped page at all. `next dev` still shows it. The API
          refuses the legacy shape anyway unless ALLOW_DEV_LOGIN=true. */}
      {SHOW_DEV_SIGNIN && (
      <div className="dev-signin">
        <button
          type="button"
          className="link-btn dev-signin__toggle"
          onClick={() => setDevOpen((v) => !v)}
        >
          {devOpen ? 'Hide developer sign-in' : 'Developer sign-in'}
        </button>

        {devOpen && (
          <form onSubmit={onDevSubmit} className="card dev-signin__panel">
            <label htmlFor="userId">User ID (UUID)</label>
            <input
              id="userId"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              placeholder="00000000-0000-0000-0000-000000000000"
              autoComplete="off"
              spellCheck={false}
            />
            <button type="submit" disabled={devBusy || !userId.trim()}>
              {devBusy ? 'Signing in…' : 'Dev sign in'}
            </button>
            {devError && <div className="error">{fanError(devError)}</div>}
            <p className="muted" style={{ marginTop: 12, fontSize: '0.82rem' }}>
              Legacy sign-in for test users not yet migrated to a password —
              paste a user ID to mint a token.
            </p>
          </form>
        )}
      </div>
      )}
    </main>
  );
}

// useSearchParams must render inside a Suspense boundary (Next.js App Router).
export default function LoginPage() {
  return (
    <Suspense fallback={<main className="apply-page"><div className="card muted">Loading…</div></main>}>
      <LoginForm />
    </Suspense>
  );
}
