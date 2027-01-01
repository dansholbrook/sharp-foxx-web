import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from './auth-context';
import { AgeGateProvider } from './age-gate';
import { FollowsProvider } from './follows-context';
import { PointsProvider } from './points-context';
import { EarnProvider } from './earn-context';
import { NotificationsProvider } from './notifications-context';
import { SiteHeader } from './site-header';
import { Look } from './look';
import { NavHistory } from './back-link';
import { TrackBeacon } from './track-beacon';
import { inter, playfair } from './fonts';

// The home page's own headline and subline (home/home-page.tsx), not new copy.
const DESCRIPTION = 'Play along with tonight’s games. Free bingo, pick’em and contests, built on real college box scores.';

// A page that sets a title renders as "<page> · SharpFoxx"; one that does not is "SharpFoxx".
// The Console's pages keep an admin title through their own layouts (admin-metadata.ts).
export const metadata: Metadata = {
  title: { default: 'SharpFoxx', template: '%s · SharpFoxx' },
  description: DESCRIPTION,
  openGraph: {
    title: { default: 'SharpFoxx', template: '%s · SharpFoxx' },
    description: DESCRIPTION,
    siteName: 'SharpFoxx',
    type: 'website',
  },
};

// Without this, mobile Safari/Chrome assume a ~980px desktop viewport and paint
// the whole layout scaled down to a miniature — the bug this pass fixes first.
// device-width lets the CSS media queries below actually fire on phones.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The font VARIABLES only (fonts.ts): no font is applied or preloaded here.
    <html lang="en" className={`${inter.variable} ${playfair.variable}`}>
      <body>
        {/* The tab's in-app navigation trail, for BackLink (back-link.tsx). Outside the
            providers: AuthProvider swaps its subtree while restoring a session, and
            the trail must not reset with it. Renders nothing. */}
        <NavHistory />
        {/* PROVIDER ORDER IS LOAD-BEARING. Points must wrap Earn (an earn pushes
            its new balance at the ⚡ chip), and Earn must wrap Follows (a
            successful follow is itself an earn — see follows-context.tsx).
            Auth wraps all three; nothing below it works without a token.
            AgeGate sits directly inside Auth because it reads the session and
            SWAPS THE TOKEN on a successful attestation (setSession) — so it must
            be under the provider that owns it, and above every surface that can
            take a gated action.

            Notifications sits INNERMOST on purpose: it reads useAuth and nothing
            else, and nothing else reads it, so it is the one provider here that
            can be added without disturbing the load-bearing chain above it. It
            renders the notification tray itself (the EarnProvider/EarnToasts
            shape) because two bells are mounted at once — the desktop row and
            the mobile cluster — and one panel must be rendered once. */}
        <Look>
        <AuthProvider>
          <AgeGateProvider>
            <PointsProvider>
              <EarnProvider>
                <FollowsProvider>
                  <NotificationsProvider>
                    {/* THE CHROME, ABOVE THE PAGE AND OUTSIDE ITS <main>.
                        It sits here, innermost, because it reads the session
                        (AuthProvider) and mounts the bell (NotificationsProvider)
                        — and because that is the whole point of the change: the
                        nav's width is now a function of the VIEWPORT rather than
                        of whatever max-width each page chose for its content.
                        See site-header.tsx and RESOLVER_TICKETS.md W1.

                        NOT rendered during session restore: AuthProvider swaps
                        its entire subtree for <SessionRestoring/> while
                        `restoring`, which carries its own minimal wordmark bar. */}
                    <SiteHeader />
                    {children}
                    <TrackBeacon />
                  </NotificationsProvider>
                </FollowsProvider>
              </EarnProvider>
            </PointsProvider>
          </AgeGateProvider>
        </AuthProvider>
        </Look>
      </body>
    </html>
  );
}
