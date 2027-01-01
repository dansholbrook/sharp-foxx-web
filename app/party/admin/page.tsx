'use client';

// /party/admin -- THE BIG GAME FOR PARTIES MADE BEFORE ITS TEAMS WERE KNOWN (admin). It is attached by
// itself as soon as it is in our schedule; this page shows why it hasn't been, and does it by hand.
import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { attachBigGame, BigGameStatus, etDateTime, getBigGameStatus } from '../../api';
import { useAuth } from '../../auth-context';
import { AccessDenied } from '../../nav';
import { canAccess } from '../../roles';
import { loginHrefHere } from '../../safe-next';
import { startWords } from '../party-words';

const parties = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'party' : 'parties'}`;

export default function BigGameAdmin() {
  const router = useRouter(); const pathname = usePathname(); const { token, user } = useAuth(); const allowed = canAccess(user?.roles ?? [], pathname);
  const [s, setS] = useState<BigGameStatus | null>(null); const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); const [said, setSaid] = useState(''); const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => { if (token && allowed) getBigGameStatus(token).then((x) => { setS(x); setError(null); }, (e: Error) => setError(e.message)); }, [token, allowed]);
  useEffect(() => { if (!token) router.replace(loginHrefHere()); else load(); }, [token, router, load]);
  if (!token) return null;
  if (!allowed) return <AccessDenied />;
  async function attach(eventId: string) {
    setBusy(true); setError(null);
    try { const r = await attachBigGame(token!, eventId); setS(r); setSaid(`Done. ${parties(r.done)} now ${r.done === 1 ? 'has' : 'have'} this game.`); } catch (e) { setError(e instanceof Error ? e.message : String(e)); load(); }
    setAsking(null); setBusy(false);
  }
  return (
    <main className="trk">
      <h1>Big Game parties</h1>
      {error?.startsWith('404') ? <p className="muted">Game parties are off on this server (GAME_PARTIES_ENABLED).</p> : error && <div className="error" role="alert">{error.replace(/^\d{3} /, '')}</div>}
      <p role="status">{said}</p>
      {s && (s.waiting === 0
        ? <p>{s.attached > 0 ? `Nobody is waiting. ${parties(s.attached)} for ${etDateTime(`${s.day}T17:00:00Z`, { month: 'long', day: 'numeric' })} ${s.attached === 1 ? 'has its' : 'have their'} game.` : 'No party is waiting for the Big Game.'}</p>
        : (
          <>
            <p><b>{parties(s.waiting)}</b> {s.waiting === 1 ? 'is' : 'are'} waiting for the game on {etDateTime(`${s.day}T17:00:00Z`, { weekday: 'long', month: 'long', day: 'numeric' })}. It’s attached by itself within a minute of being in our schedule with both teams. Admins are told two days before if it hasn’t been.</p>
            <h2>Football games around that day</h2>
            {s.games.length === 0 && <p className="muted">None in our schedule yet.</p>}
            <ul className="trk-rows">{s.games.map((g) => (
              <li key={g.eventId}>
                <p className="trk-name"><b>{g.away} vs {g.home}</b> <span className="muted">{startWords(g)}</span></p>
                <p>{g.problem ?? 'This one fits. It will be attached in a moment.'}</p>
                {g.canAttach && asking !== g.eventId && <p className="trk-do"><button type="button" disabled={busy} onClick={() => setAsking(g.eventId)}>Attach this game</button></p>}
                {asking === g.eventId && (
                  <div role="alertdialog" aria-label="Are you sure?"><p>Give {g.away} vs {g.home} to {s.waiting === 1 ? 'the 1 waiting party' : `all ${parties(s.waiting)} waiting`}? This can’t be undone.</p>
                    <p className="trk-do"><button type="button" disabled={busy} onClick={() => void attach(g.eventId)}>{busy ? 'Attaching…' : 'Yes, attach it'}</button> <button type="button" onClick={() => setAsking(null)}>Cancel</button></p></div>)}
              </li>))}</ul>
          </>
        ))}
    </main>
  );
}
