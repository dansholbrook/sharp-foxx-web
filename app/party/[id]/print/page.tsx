'use client';

// /party/<id>/print -- A SIGN TO TAPE UP, for the host. One page of letter paper, black on white,
// with the code as wide as the page allows. The buttons don't print.
import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../auth-context';
import { fanError } from '../../../fan-error';
import { loginHrefHere } from '../../../safe-next';
import { useShareUrl } from '../../host-tools';
import { playsWords, spokenLink, startWords, versus } from '../../party-words';
import { QrCode, useQr } from '../../qr';
import { useParty } from '../../use-party';

export default function PartySign({ params }: { params: { id: string } }) {
  const { token } = useAuth(); const router = useRouter(); const { party, failed } = useParty(token, params.id);
  const url = useShareUrl(party); const qr = useQr(token, params.id, party?.host?.path ?? null);
  useEffect(() => { if (!token) router.replace(loginHrefHere()); }, [token, router]);
  if (!token) return null;
  return (
    <div className="psign-wrap">
      <div className="psign-tools"><Link href={`/party/${params.id}`}>Back to the party</Link>{qr && <button type="button" onClick={() => window.print()}>Print</button>}</div>
      {!party && <p className="psign-tools">{failed ? fanError(failed) : 'Opening the party…'}</p>}
      {party && !party.host && <p className="psign-tools">Only the host can print the sign.</p>}
      {party?.host && (
        <main className="psign">
          <h1>{party.name}</h1><p className="psign-scan">Scan to play</p>
          {qr && <QrCode qr={qr} label={`QR code to join ${party.name}`} />}
          <p className="psign-url">{spokenLink(url)}</p>
          <p className="psign-game">{party.game.bigGame && 'The Big Game: '}{versus(party.game)}</p><p>{startWords(party.game)}</p>
          <p>{playsWords(party)} on SharpFoxx. Free. 18 or older.</p>
        </main>
      )}
    </div>
  );
}
