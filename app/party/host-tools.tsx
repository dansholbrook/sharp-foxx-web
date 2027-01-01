'use client';

// What only the host sees on a party: the link and its QR code, the big screen and the sign to
// print, and the controls. Every risky one asks first, in the page.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { addPartyBoard, changeParty, closeParty, Party, removePartyGuest, resetPartyLink } from '../api';
import { QrCode, useQr } from './qr';
import { spokenLink, startName } from './party-words';

type Asking = { what: 'reset' } | { what: 'close' } | { what: 'remove'; no: number; name: string };
type Act = (ask: () => Promise<Party>) => Promise<boolean>;
// The API has no site address set: this page's own will do.
export function useShareUrl(party: Party | null): string {
  const [origin, setOrigin] = useState(''); useEffect(() => setOrigin(window.location.origin), []);
  return party?.host ? party.host.url ?? `${origin}${party.host.path}` : '';
}

export function InviteCard({ party, token }: { party: Party; token: string }) {
  const url = useShareUrl(party); const qr = useQr(token, party.id, party.host?.path ?? null);
  const [said, setSaid] = useState(''); const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator.share === 'function'), []);
  async function copy() { try { await navigator.clipboard.writeText(url); setSaid('Link copied.'); } catch { setSaid('Press and hold the link to copy it.'); } }
  return (
    <section className="party-card party-invite" aria-labelledby="pinvite">
      <h2 id="pinvite">Invite everyone</h2>
      <p>They scan the code or open the link, sign up free, and they’re in.</p>
      {qr && <QrCode qr={qr} label={`QR code to join ${party.name}`} />}
      <p className="party-url">{spokenLink(url)}</p>
      <div className="party-buttons">
        {canShare && <button type="button" className="pubhome-btn-primary-lg" onClick={() => { navigator.share({ title: party.name, text: `Join my game party: ${party.name}`, url }).catch(() => { /* they closed it */ }); }}>Share</button>}
        <button type="button" className={canShare ? 'pubhome-btn-ghost' : 'pubhome-btn-primary-lg'} onClick={() => void copy()}>Copy link</button>
        <Link href={`/party/${party.id}/tv`} className="pubhome-btn-ghost">Big screen</Link>
        <Link href={`/party/${party.id}/print`} className="pubhome-btn-ghost">Print a sign</Link>
      </div>
      <p className="surv-fine" aria-live="polite">{said}</p>
    </section>
  );
}

export function HostTools({ party, token, busy, act }: { party: Party; token: string; busy: boolean; act: Act }) {
  const [asking, setAsking] = useState<Asking | null>(null);
  const [name, setName] = useState(party.name); const [prize, setPrize] = useState(party.prize ?? ''); const [limit, setLimit] = useState(String(party.squareLimit)); const [saved, setSaved] = useState(false);
  const [find, setFind] = useState('');
  const before = party.state === 'open'; const when = startName(party.game); const n = Number(limit); const limitOk = Number.isInteger(n) && n >= 1 && n <= 100;
  const guests = party.guests.filter((g) => !g.host && g.name.toLowerCase().includes(find.trim().toLowerCase()));
  const yes = async () => {
    if (!asking) return;
    const ok = await act(() => (asking.what === 'reset' ? resetPartyLink(token, party.id) : asking.what === 'close' ? closeParty(token, party.id) : removePartyGuest(token, party.id, asking.no)));
    if (ok) setAsking(null);
  };
  const confirm = asking && (
    <div className="party-confirm" role="alertdialog" aria-label="Are you sure?">
      <p>{asking.what === 'reset' ? 'The old link and any printed QR code will stop working. Everyone already in stays in.'
        : asking.what === 'close' ? 'Nobody new can join, and a closed party can’t be opened again. Everyone in it can still see it and play.'
          : `Remove ${asking.name}? They can’t come back. ${before ? 'Their squares open up again.' : 'Their squares can’t win.'}`}</p>
      <div className="party-buttons"><button type="button" className="pubhome-btn-primary-lg" disabled={busy} onClick={() => void yes()}>{asking.what === 'reset' ? 'Make a new link' : asking.what === 'close' ? 'Close the party' : 'Remove'}</button>
        <button type="button" className="pubhome-btn-ghost" onClick={() => setAsking(null)}>Cancel</button></div>
    </div>
  );
  return (
    <section className="pubhome-section party-host" aria-labelledby="phost">
      <h2 id="phost" className="pubhome-section-title">Host controls</h2>
      {party.host?.offerBoard && <div className="party-go party-offer"><p><b>Every square is taken.</b> Add another board so new guests can play.</p>
        <button type="button" className="pubhome-btn-primary-lg" disabled={busy} onClick={() => void act(() => addPartyBoard(token, party.id))}>Add board {party.boards.length + 1}</button></div>}
      {(!before || party.closed) && <div className="party-buttons"><Link href={`/party/${party.id}/tv`} className="pubhome-btn-primary-lg">Big screen</Link></div>}
      <form className="party-form" onSubmit={(e) => { e.preventDefault(); void act(() => changeParty(token, party.id, { name: name.trim(), prize: prize.trim(), ...(before && party.squares && n !== party.squareLimit ? { squareLimit: n } : {}) })).then(setSaved); }}>
        <div className="party-field"><label htmlFor="hname">Party name</label><input id="hname" value={name} maxLength={60} onChange={(e) => { setName(e.target.value); setSaved(false); }} /></div>
        <div className="party-field"><label htmlFor="hprize">Your prize</label><input id="hprize" value={prize} maxLength={140} onChange={(e) => { setPrize(e.target.value); setSaved(false); }} placeholder="Winner gets the big TV seat" /><p>Yours to give. SharpFoxx never collects, holds or hands out anything. No money, please.</p></div>
        {party.squares && before && <div className="party-field party-field--short"><label htmlFor="hlimit">Squares each guest can claim</label><input id="hlimit" type="number" inputMode="numeric" min={1} max={100} value={limit} onChange={(e) => { setLimit(e.target.value); setSaved(false); }} /><p>From 1 to 100, until {when}. Lowering it takes no squares away.</p></div>}
        <button type="submit" className="pubhome-btn-ghost" disabled={busy || !name.trim() || !limitOk}>{saved ? 'Saved' : 'Save changes'}</button>
      </form>
      {party.guests.some((g) => !g.host) && (
        <details className="party-rules"><summary>Remove a guest</summary>
          {party.guests.length > 12 && <input className="party-find" type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a guest" aria-label="Find a guest" />}
          <ul className="surv-rows">{guests.slice(0, 50).map((g) => (<li key={g.no}><span><b>{g.name}</b></span><button type="button" className="surv-link" aria-label={`Remove ${g.name}`} onClick={() => setAsking({ what: 'remove', no: g.no, name: g.name })}>Remove</button></li>))}</ul>
          {asking?.what === 'remove' && confirm}</details>
      )}
      {!party.closed && <div className="party-buttons"><button type="button" className="pubhome-btn-ghost" onClick={() => setAsking({ what: 'reset' })}>Reset the link</button><button type="button" className="pubhome-btn-ghost" onClick={() => setAsking({ what: 'close' })}>Close the party</button></div>}
      {asking && asking.what !== 'remove' && confirm}
    </section>
  );
}
