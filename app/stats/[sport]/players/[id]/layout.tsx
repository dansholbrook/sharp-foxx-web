import type { Metadata } from 'next';

// NHL player pages (2026-12-30) stay out of search engines for now: SportsDataIO's approval
// named NFL and basketball player pages. Every other sport here is open to them.
export function generateMetadata({ params }: { params: { sport: string } }): Metadata {
  return params.sport === 'nhl' ? { robots: { index: false, follow: true } } : {};
}

export default function StatsPlayerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
