'use client';

// /party/<id>/print -- A SIGN TO TAPE UP, for the host, on letter paper or as a 24 by 36 inch poster.
// Black on white. One layout, every size a multiple of --k, so the poster is the letter sign made
// bigger; the code is drawn as shapes, so it stays sharp. The buttons don't print.
//
// The site hides everything when it prints except a gym sign (globals.css, "Only the sign prints"),
// so .psign has to bring itself back. Check the PDF, not the page.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../auth-context';
import { fanError } from '../../../fan-error';
import { loginHrefHere } from '../../../safe-next';
import { useShareUrl } from '../../host-tools';
import { gameWords, playsWords, SITE, spokenLink, startWords } from '../../party-words';
import { QrCode, useQr } from '../../qr';
import { useParty } from '../../use-party';

const PAGE = { letter: 'size: 8.5in 11in; margin: .4in;', poster: 'size: 24in 36in; margin: 1in;' } as const;

export default function PartySign({ params }: { params: { id: string } }) {
  const { token } = useAuth(); const router = useRouter(); const { party, failed } = useParty(token, params.id);
  const url = useShareUrl(party); const qr = useQr(token, params.id, party?.host?.path ?? null); const [size, setSize] = useState<keyof typeof PAGE>('letter');
  useEffect(() => { if (!token) router.replace(loginHrefHere()); }, [token, router]);
  if (!token) return null;
  return (
    <div className="psign-wrap">
      <style>{`@page { ${PAGE[size]} }`}</style>
      <div className="psign-tools"><Link href={`/party/${params.id}`}>Back to the party</Link>
        {party?.host && <><button type="button" aria-pressed={size === 'letter'} onClick={() => setSize('letter')}>Letter size</button>
          <button type="button" aria-pressed={size === 'poster'} onClick={() => setSize('poster')}>Poster, 24 by 36 inches</button></>}
        {qr && <button type="button" className="psign-go" onClick={() => window.print()}>Print</button>}</div>
      {party?.host && size === 'poster' && <p className="psign-hint">For a print shop, choose “Save as PDF” in the print window and send them the file.</p>}
      {party?.host && party.game.undecided && <p className="psign-hint">You can put this up now. The code and link stay the same once the teams are known.</p>}
      {!party && <p className="psign-hint">{failed ? fanError(failed) : 'Opening the party…'}</p>}
      {party && !party.host && <p className="psign-hint">Only the host can print the sign.</p>}
      {party?.host && (
        <main className={`psign psign--${size}`}>
          <p className="psign-brand">SharpFoxx</p>
          <h1 className={party.name.length > 24 ? 'is-long' : undefined}>{party.name}</h1><p className="psign-scan">Scan to play</p>
          {qr && <QrCode qr={qr} label={`QR code to join ${party.name}`} />}
          <p className="psign-url">{spokenLink(url)}</p>
          <p className="psign-game">{gameWords(party.game)}</p><p>{startWords(party.game)}</p>
          <p>{playsWords(party)}. 18 or older.</p>
          <p className="psign-site">{SITE}</p>
        </main>
      )}
    </div>
  );
}
