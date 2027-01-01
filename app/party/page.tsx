'use client';

// /party -- YOUR PARTIES, and making a new one (2027-01-01), behind GAME_PARTIES_ENABLED.
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { notFound, useRouter } from 'next/navigation';
import { createParty, getMyParties, getPartyGames, MyParty, PartyGameChoice, PartyWinnerKey } from '../api';
import { AgeGateDeclinedError, useAgeGate } from '../age-gate';
import { useAuth } from '../auth-context';
import { BackLink } from '../back-link';
import { fanError } from '../fan-error';
import { loginHrefHere } from '../safe-next';
import { startName, startWords, versus } from './party-words';

const LEAGUES = [['nfl', 'NFL'], ['nba', 'NBA'], ['cbb', 'College basketball']] as const;
const WINNER: Record<PartyWinnerKey, string> = { q1: 'End of the 1st quarter', half: 'Halftime', q3: 'End of the 3rd quarter', final: 'Final score' };
const SHOWN = 8;

export default function PartiesPage() {
  const { token } = useAuth(); const router = useRouter();
  const [mine, setMine] = useState<MyParty[] | null>(null); const [games, setGames] = useState<PartyGameChoice[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const load = useCallback(() => {
    if (!token) return;
    setFailed(null);
    Promise.all([getMyParties(token), getPartyGames(token)]).then(([m, g]) => { setMine(m); setGames(g); }).catch((e: Error) => setFailed(e.message));
  }, [token]);
  useEffect(() => { if (!token) router.replace(loginHrefHere()); else load(); }, [token, router, load]);
  if (failed && /^404/.test(failed)) notFound();
  if (!token) return null;
  return (
    <div className="pubhome play party">
      <main className="pubhome-main">
        <div className="surv-back"><BackLink fallbackHref="/play" fallbackLabel="Play" className="link-btn" /></div>
        <header className="play-head"><h1 className="play-title">Game parties</h1>
          <p className="pubhome-hero-sub">Pick a game, share one link, and everyone plays together. At home or in a room of a hundred. It’s free.</p></header>
        {failed && <div className="party-card"><p className="error" role="alert">{fanError(failed)}</p><button type="button" className="pubhome-btn-ghost" onClick={load}>Try again</button></div>}
        {!failed && !mine && <p className="pubhome-muted" aria-live="polite">Loading…</p>}
        {mine && mine.length > 0 && (
          <section className="pubhome-section"><h2 className="pubhome-section-title">Your parties</h2>
            {mine.map((p) => (
              <Link key={p.id} href={`/party/${p.id}`} className="surv-mine party-mine"><span><b>{p.name}</b><span>{p.away} at {p.home}. {p.status === 'final' ? 'Final' : p.status === 'live' ? 'On now' : startWords(p)}</span></span>
                <span className="surv-mark">{p.host ? 'Host' : ''}{p.closed ? ' Closed' : ''} <span className="surv-mine__go" aria-hidden="true">→</span></span></Link>
            ))}
          </section>
        )}
        {games && <NewPartyForm token={token} games={games} />}
      </main>
    </div>
  );
}

function NewPartyForm({ token, games }: { token: string; games: PartyGameChoice[] }) {
  const router = useRouter(); const { runGated } = useAgeGate();
  const leagues = useMemo(() => LEAGUES.filter(([k]) => games.some((g) => g.league === k)), [games]);
  const [league, setLeague] = useState<string>(leagues[0]?.[0] ?? 'nfl');
  const [more, setMore] = useState(false); const [eventId, setEventId] = useState<string | null>(null); const [find, setFind] = useState('');
  const [name, setName] = useState(''); const [prize, setPrize] = useState('');
  const [bingo, setBingo] = useState(true); const [squares, setSquares] = useState(true);
  const [off, setOff] = useState<ReadonlySet<PartyWinnerKey>>(new Set()); const [limit, setLimit] = useState('5'); const [plays, setPlays] = useState(true);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);

  const game = games.find((g) => g.eventId === eventId) ?? null;
  const words = find.trim().toLowerCase();
  const list = games.filter((g) => g.league === league && (!words || `${g.away} ${g.home}`.toLowerCase().includes(words)));
  const shown = more ? list.slice(0, 100) : list.slice(0, SHOWN);
  const canBingo = game?.bingo !== false; const withBingo = bingo && canBingo;
  const winners = (game?.winners ?? []).filter((k) => !off.has(k)); const n = Number(limit);

  async function make(e: React.FormEvent) {
    e.preventDefault();
    const wrong = !name.trim() ? 'Give your party a name.' : !game ? 'Pick a game.' : !withBingo && !squares ? 'Choose bingo, Squares or both.'
      : squares && winners.length === 0 ? 'Choose at least one time a square wins.' : squares && !(Number.isInteger(n) && n >= 1 && n <= 100) ? 'Squares each must be from 1 to 100.' : null;
    setError(wrong); if (wrong || !game) return;
    setBusy(true);
    try {
      const { id } = await runGated(() => createParty(token, { name: name.trim(), eventId: game.eventId, bingo: withBingo, squares, winners: squares ? winners : [], squareLimit: squares ? n : 5, hostPlays: plays, prize: prize.trim() }));
      router.push(`/party/${id}`);
    } catch (x) { if (!(x instanceof AgeGateDeclinedError)) setError(x instanceof Error ? x.message : String(x)); setBusy(false); }
  }
  if (games.length === 0) return <section className="pubhome-section"><div className="party-card"><h2>No games to pick yet</h2><p>Check back when the next games are on the schedule.</p></div></section>;
  return (
    <section className="pubhome-section" aria-labelledby="new-party">
      <h2 id="new-party" className="pubhome-section-title">Host a party</h2>
      <form className="party-form" onSubmit={(e) => void make(e)} noValidate>
        <div className="party-field"><label htmlFor="pname">Party name</label><input id="pname" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Big Game at Dana’s" autoComplete="off" /></div>
        <fieldset><legend>Game</legend>
          {leagues.length > 1 && <div className="party-tabs">{leagues.map(([k, label]) => <button key={k} type="button" aria-pressed={league === k} onClick={() => { setLeague(k); setMore(false); setFind(''); }}>{label}</button>)}</div>}
          {games.filter((g) => g.league === league).length > SHOWN && <input className="party-find" type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a team" aria-label="Find a team" />}
          <div className="party-games">{shown.map((g) => (
            <label key={g.eventId} className="party-choice"><input type="radio" name="game" checked={eventId === g.eventId} onChange={() => setEventId(g.eventId)} />
              <span><b>{g.bigGame ? `The Big Game: ${versus(g)}` : versus(g)}</b><span>{startWords(g)}</span></span></label>))}
            {shown.length === 0 && <p className="pubhome-muted">No games match.</p>}</div>
          {list.length > shown.length && !more && <button type="button" className="surv-link" onClick={() => setMore(true)}>Show more games</button>}
        </fieldset>
        <fieldset><legend>What you’ll play</legend>
          <label className="party-choice"><input type="checkbox" checked={withBingo} disabled={!canBingo} onChange={(e) => setBingo(e.target.checked)} /><span><b>Bingo</b><span>{canBingo ? 'Everyone gets a card of things that can happen in the game.' : 'NFL bingo isn’t open yet.'}</span></span></label>
          <label className="party-choice"><input type="checkbox" checked={squares} onChange={(e) => setSquares(e.target.checked)} /><span><b>Squares</b><span>A 10 by 10 board. The last digit of each team’s score picks the winning square.</span></span></label>
        </fieldset>
        {squares && (
          <>
            <fieldset><legend>When a square wins</legend>
              {(game?.winners ?? (league === 'cbb' ? ['half', 'final'] : ['q1', 'half', 'q3', 'final']) as PartyWinnerKey[]).map((k) => (
                <label key={k} className="party-choice party-choice--short"><input type="checkbox" checked={!off.has(k)} onChange={(e) => setOff((s) => { const x = new Set(s); if (e.target.checked) x.delete(k); else x.add(k); return x; })} /><span><b>{WINNER[k]}</b>{k === 'final' && <span>Includes overtime.</span>}</span></label>))}
            </fieldset>
            <div className="party-field party-field--short"><label htmlFor="plimit">Squares each guest can claim</label><input id="plimit" type="number" inputMode="numeric" min={1} max={100} value={limit} onChange={(e) => setLimit(e.target.value)} />
              <p>From 1 to 100. You can change it until {game ? startName(game) : 'the game starts'}.</p></div>
          </>
        )}
        <div className="party-field"><label htmlFor="pprize">Your prize (optional)</label><input id="pprize" value={prize} maxLength={140} onChange={(e) => setPrize(e.target.value)} placeholder="Winner gets the big TV seat" autoComplete="off" />
          <p>Guests see it as the host’s prize. It’s yours to give: SharpFoxx never collects, holds or hands out anything. No money, please.</p></div>
        <label className="party-choice"><input type="checkbox" checked={plays} onChange={(e) => setPlays(e.target.checked)} /><span><b>I’m playing too</b><span>Turn this off if you’re hosting for a bar or restaurant.</span></span></label>
        {error && <p className="error" role="alert">{fanError(error)}</p>}
        <button type="submit" className="pubhome-btn-primary-lg party-wide" disabled={busy}>{busy ? 'Making your party…' : 'Make the party'}</button>
      </form>
    </section>
  );
}
