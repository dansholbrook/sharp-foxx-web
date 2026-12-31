// An NFL player's page (2026-12-30), like a basketball player's (players/[id]/layout.tsx):
// open to logged-out visitors once NFL_STATS_ENABLED is on, but kept OUT OF SEARCH ENGINES
// until SportsDataIO confirms in writing that our plan allows public per-player pages
// (notes/2026-12-30-nfl-nhl-stats-plan.md, risk 3). Links on it are still followed.
import type { Metadata } from 'next';

export const metadata: Metadata = {
  robots: { index: false, follow: true, googleBot: { index: false, follow: true } },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
