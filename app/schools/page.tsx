import type { Metadata } from 'next';
import Link from 'next/link';
import { BackLink } from '../back-link';
import { SchoolFinder } from '../home/school-finder';
import { onlyIf } from '../only-if';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Find your school' };

// The home page's "Find your school" link: the same search box the page before had.
export default async function SchoolsPage() {
  await onlyIf('/home');
  return (
    <div className="pubhome nmsg-page"><main className="pubhome-main">
      <div className="surv-back"><BackLink fallbackHref="/" fallbackLabel="Home" className="link-btn" /></div>
      <h1 className="sr-only">Find your school</h1>
      <SchoolFinder />
      <p className="pubhome-muted">Or <Link href="/games" className="pubhome-inline-link">browse every game</Link>.</p>
    </main></div>
  );
}
