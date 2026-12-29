// A provider player's page is open to logged-out visitors (2026-12-29) but kept OUT OF
// SEARCH ENGINES: noindex until we confirm our SportsDataIO plan allows public per-player
// pages (notes/2026-12-27-nightly-leaders-v1-plan.md, "Licence check before launch").
// Links on it are still followed. Remove this layout only after that check.
import type { Metadata } from 'next';

export const metadata: Metadata = {
  robots: { index: false, follow: true, googleBot: { index: false, follow: true } },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
