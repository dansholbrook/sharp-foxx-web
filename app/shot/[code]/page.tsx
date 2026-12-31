// ONE CALLED SHOT'S PUBLIC PAGE (2026-12-31): /shot/<code>. Opens without an account. Server
// part: the link preview (the square picture). The page itself is shot-view.tsx. Kept out of
// search engines, like a Share Studio creation: a fan's shot is for sharing.
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { getShotPage } from '../../api';
import { phaseWords, shotTitle, verdict } from '../shot-words';
import { ShotView } from './shot-view';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

function origin(): string {
  const h = headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'sharpfoxx.com';
  return `${h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')}://${host}`;
}

export async function generateMetadata({ params }: { params: { code: string } }): Promise<Metadata> {
  const base = origin();
  try {
    const s = await getShotPage(params.code, null);
    const title = shotTitle(s); const description = s.open ? `${s.by} called it. Think not? Say no way.` : `${s.by} called it. ${phaseWords(s) ?? (verdict(s) || 'See how it went')}`.replace(/([^.])$/, '$1.');
    const image = { url: `${base}/shot/${s.code}/image/square`, width: 1080, height: 1080, alt: title };
    return {
      title, description, robots: { index: false, follow: false },
      openGraph: { title, description, url: `${base}/shot/${s.code}`, siteName: 'SharpFoxx', type: 'website', images: [image] },
      twitter: { card: 'summary_large_image', title, description, images: [image.url] },
    };
  } catch { return { title: 'Not found', robots: { index: false, follow: false } }; }
}

export default function Page({ params }: { params: { code: string } }) {
  return <ShotView code={params.code} />;
}
