'use client';

// "Watching with friends?" on the Play page, while the API has parties on.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getPartiesOn } from '../api';
import { joinHref } from '../safe-next';

export function PartyBand({ signedIn }: { signedIn: boolean }) {
  const [on, setOn] = useState(false);
  useEffect(() => { let live = true; void getPartiesOn().then((x) => { if (live) setOn(x); }); return () => { live = false; }; }, []);
  if (!on) return null;
  return (
    <section className="pubhome-section party-band" aria-labelledby="party-band">
      <div><h2 id="party-band">Watching with friends?</h2><p>Host a game party. Pick a game, share one link, and everyone plays bingo or Squares together. Free.</p></div>
      <Link href={signedIn ? '/party' : joinHref('/party')} className="pubhome-btn-primary-lg">Game parties</Link>
    </section>
  );
}
