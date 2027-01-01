'use client';

// INVITE A FRIEND (API founding.service.ts, behind FOUNDING_FANS_ENABLED). Off, or if the read
// fails, this draws nothing.
//   InviteCard      the profile: the member's own link, its QR code, and how many friends joined
//   InviteOffer     after a bingo win and after a party: a line, and one button to share
// Never which friends.
import { useEffect, useState } from 'react';
import { getMyInvite, MyInvite } from './api';
import { QrCode } from './party/qr';

const SHARE_TITLE = 'SharpFoxx';
const SHARE_TEXT = 'Play free with me on SharpFoxx: bingo, squares and picks on real games.';

// null until it is known, and when there is nothing to show.
export function useMyInvite(token: string | null): MyInvite | null {
  const [mine, setMine] = useState<MyInvite | null>(null);
  useEffect(() => {
    if (!token) return;
    let live = true;
    getMyInvite(token).then((m) => { if (live) setMine(m); }).catch(() => { /* nothing to show */ });
    return () => { live = false; };
  }, [token]);
  return mine;
}

// One tap: the phone's own share menu, or the link copied where there is none.
function useShare(invite: MyInvite) {
  const [said, setSaid] = useState(''); const [menu, setMenu] = useState(false); const [origin, setOrigin] = useState('');
  useEffect(() => { setMenu(typeof navigator.share === 'function'); setOrigin(window.location.origin); }, []);
  const url = invite.url ?? `${origin}${invite.path}`;
  const copy = async () => { try { await navigator.clipboard.writeText(url); setSaid('Link copied.'); } catch { setSaid(`Your link: ${url}`); } };
  const share = async () => {
    if (!menu) return copy();
    try { await navigator.share({ title: SHARE_TITLE, text: SHARE_TEXT, url }); }
    catch (e) { if ((e as Error)?.name !== 'AbortError') await copy(); }   // AbortError: they closed the menu
  };
  return { url, menu, said, copy, share };
}

const joined = (n: number): string => (n === 0 ? 'No friends have joined yet.' : n === 1 ? '1 friend has joined.' : `${n.toLocaleString('en-US')} friends have joined.`);

export function InviteCard({ invite }: { invite: MyInvite }) {
  const { url, menu, said, copy, share } = useShare(invite);
  return (
    <section className="invite-card" aria-labelledby="invite-h">
      <div className="invite-card__words">
        <h2 id="invite-h">Invite a friend</h2>
        <p>This link is yours. They open it or scan the code, sign up free, and play along with you.</p>
        <p className="invite-card__url">{url.replace(/^https?:\/\//, '')}</p>
        <div className="invite-card__buttons">
          <button type="button" className="invite-btn" onClick={() => void share()}>{menu ? 'Share my link' : 'Copy my link'}</button>
          {menu && <button type="button" className="invite-btn invite-btn--quiet" onClick={() => void copy()}>Copy link</button>}
        </div>
        <p className="invite-said" role="status" aria-live="polite">{said}</p>
        <p className="invite-card__count"><b>{joined(invite.friends)}</b></p>
      </div>
      {invite.qr && <div className="invite-card__qr"><QrCode qr={{ url, ...invite.qr }} label="QR code for your invite link" /></div>}
    </section>
  );
}

// Asks for the link as it appears, so that one tap is enough.
export function InviteOffer({ token, after }: { token: string | null; after: 'bingo' | 'party' }) {
  const invite = useMyInvite(token);
  return invite ? <Offer invite={invite} after={after} /> : null;
}
function Offer({ invite, after }: { invite: MyInvite; after: 'bingo' | 'party' }) {
  const { menu, said, share } = useShare(invite);
  return (
    <section className="invite-offer" aria-label="Invite a friend">
      <p><b>{after === 'bingo' ? 'Know someone who’d like this?' : 'Good party. Who should be at the next one?'}</b> Send them your link. It’s free to join.</p>
      <button type="button" className="invite-btn" onClick={() => void share()}>{menu ? 'Invite a friend' : 'Copy my invite link'}</button>
      <p className="invite-said" role="status" aria-live="polite">{said}</p>
    </section>
  );
}
