import type { Metadata } from 'next';
import { BackLink } from '../back-link';
import { MessageForm } from '../home/new/message-form';
import { onlyIf } from '../only-if';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Help us build SharpFoxx' };

// One of the home page's two short forms (home/new/message-form.tsx).
export default async function Page() {
  await onlyIf('/home');
  return (
    <div className="pubhome nmsg-page"><main className="pubhome-main">
      <div className="surv-back"><BackLink fallbackHref="/" fallbackLabel="Home" className="link-btn" /></div>
      <h1 className="play-title">Help us build SharpFoxx</h1>
      <p className="pubhome-hero-sub">Tell us what you like and what we should change. Fill in one box or both.</p>
      <MessageForm kind="feedback" />
    </main></div>
  );
}
