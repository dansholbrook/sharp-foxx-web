// A SHARE STUDIO CREATION'S PUBLIC PAGE (2026-12-30): /s/<code>. Opens without an account.
// Server part: the link preview. Pasting the link in a text or on social shows the square
// picture (og:image / twitter:image), the fan's title and the date its stats are from. The
// page itself is share-view.tsx. Kept out of search engines: a fan's creation is for sharing,
// not for search results.
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { getShareCreation } from '../../api';
import { asOfWords } from '../share-art';
import { ShareView } from './share-view';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

function origin(): string {
  const h = headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'sharpfoxx.com';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

export async function generateMetadata({ params }: { params: { code: string } }): Promise<Metadata> {
  const base = origin();
  try {
    const c = await getShareCreation(params.code, null);
    const description = [asOfWords(c), `Made by ${c.by} on SharpFoxx. Make your own.`].filter(Boolean).join(' · ');
    const image = { url: `${base}/s/${c.code}/image/square`, width: 1080, height: 1080, alt: c.title };
    return {
      title: c.title,
      description,
      robots: { index: false, follow: false },
      openGraph: { title: c.title, description, url: `${base}/s/${c.code}`, siteName: 'SharpFoxx', type: 'website', images: [image] },
      twitter: { card: 'summary_large_image', title: c.title, description, images: [image.url] },
    };
  } catch {
    return { title: 'Not found', robots: { index: false, follow: false } };
  }
}

export default function Page({ params }: { params: { code: string } }) {
  return <ShareView code={params.code} />;
}
