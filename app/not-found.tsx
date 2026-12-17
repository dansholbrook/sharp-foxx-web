'use client';

// Any address that leads nowhere. Next's default is a bare "404" with no way on, and signed
// out there was no header either (site-header.tsx, NotFoundHeader).

import Link from 'next/link';
import { useAuth } from './auth-context';
import { useNavyLook } from './look';
import { NotFoundHeader } from './site-header';

export default function NotFound() {
  const { token } = useAuth();
  useNavyLook();
  return (
    <>
      <NotFoundHeader />
      <main className="feed-home">
        <div className="results-empty">
          <h1 className="results-empty__title">Page not found</h1>
          <p className="results-empty__hint">
            This page doesn&rsquo;t exist, or it has moved. Try{' '}
            <Link href={token ? '/feed' : '/'}>{token ? 'your feed' : 'the home page'}</Link>,{' '}
            <Link href="/games">Games</Link> or <Link href="/rankings">Rankings</Link>.
          </p>
        </div>
      </main>
    </>
  );
}
