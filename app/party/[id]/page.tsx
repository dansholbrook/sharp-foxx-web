'use client';

// /party/<id> -- ONE PARTY (2027-01-01), for its host and guests; anyone else gets a 404 from the
// API. Everything comes from one read (GET /parties/:id), and every tap answers with the same.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { claimPartySquare, getPartyCard, Party, quickPartySquares, releasePartySquare } from '../../api';
import { AgeGateDeclinedError, useAgeGate } from '../../age-gate';
import { useAuth } from '../../auth-context';
import { fanError } from '../../fan-error';
import { loginHrefHere } from '../../safe-next';
import { Board } from '../board';
import { HostTools, InviteCard } from '../host-tools';
import { bingoRows, people, periodWords, Row, scoreAge, squaresRows, squaresWord, startName, startWords, versus, winnerName } from '../party-words';
import { useParty } from '../use-party';

const FEW = 10;

export default function PartyPage({ params }: { params: { id: string } }) {
  const { token } = useAuth(); const router = useRouter(); const { runGated } = useAgeGate();
  const { party, failed, now, run, load } = useParty(token, params.id);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (!token) router.replace(loginHrefHere()); }, [token, router]);
  if (!token) return null;
  // True when it worked. A refusal also refreshes the party: the square or the game has moved on.
  async function act(ask: () => Promise<Party>): Promise<boolean> {
    setBusy(true); setError(null);
    try { await run(() => runGated(ask)); return true; }
    catch (e) { if (!(e instanceof AgeGateDeclinedError)) setError(e instanceof Error ? e.message : String(e)); await load(); return false; }
    finally { setBusy(false); }
  }
  return (
    <div className="pubhome play surv party">
      <main className="pubhome-main party-main">
        <div className="surv-back"><Link href="/party" className="link-btn">← Game parties</Link></div>
        {!party && !failed && <p className="pubhome-muted" aria-live="polite">Opening the party…</p>}
        {!party && failed && (<div className="party-card"><h1>We can’t open this party</h1><p className="error" role="alert">{fanError(failed)}</p>
          {!/^40[34]/.test(failed) && <button type="button" className="pubhome-btn-ghost" onClick={() => void load()}>Try again</button>}</div>)}
        {party && (
          <>
            <header className="play-head party-head">
              <h1 className="play-title">{party.name}</h1>
              <p className="pubhome-hero-sub">{party.game.bigGame && <b>The Big Game. </b>}{versus(party.game)}</p>
              {party.state === 'open' && <p className="pubhome-hero-sub">{startWords(party.game)}</p>}
              {party.closed && <p className="party-note">This party is closed to new guests.</p>}
            </header>
            <ScoreCard party={party} now={now} />
            {party.prize && (
              <section className="party-prize" aria-label="Host’s prize"><h2>Host’s prize</h2><p>{party.prize}</p>
                <small>From the host. SharpFoxx doesn’t collect, hold or hand out anything.</small></section>
            )}
            {party.host && party.state === 'open' && !party.closed && <InviteCard party={party} token={token} />}
            {error && <p className="error party-error" role="alert">{fanError(error)}</p>}
            {party.me?.late && party.state !== 'over' && <p className="party-note">You joined after {startName(party.game)}, so you’re watching this one. Cheer for somebody.</p>}
            {/* Once it starts, who is winning comes first. */}
            {party.squares && party.state !== 'open' && <Squares party={party} token={token} busy={busy} act={act} />}
            {party.bingo && <Bingo party={party} busy={busy} onCard={() => void act(() => getPartyCard(token, party.id)).then((ok) => { if (ok) router.push(`/arena/square-bingo/${party.game.eventId}`); })} />}
            {party.squares && party.state === 'open' && <Squares party={party} token={token} busy={busy} act={act} />}
            <WhosIn party={party} />
            {party.host && <HostTools party={party} token={token} busy={busy} act={act} />}
          </>
        )}
      </main>
    </div>
  );
}

function ScoreCard({ party, now }: { party: Party; now: number }) {
  const g = party.game;
  if (party.state === 'off') return <section className="party-card"><h2>{g.status === 'canceled' ? 'This game was canceled' : 'This game was postponed'}</h2><p>{g.status === 'canceled' ? 'There are no winners.' : 'The party picks up again when there’s a new date.'}</p></section>;
  if (party.state === 'open') return null;
  return (
    <section className="party-score" aria-label="Score">
      <div><span>{g.away}</span><b>{g.score?.away ?? '–'}</b></div><div><span>{g.home}</span><b>{g.score?.home ?? '–'}</b></div>
      <p>{g.score ? `${periodWords(g)}.` : 'Waiting for the first score.'} {scoreAge(g, now)}</p>
    </section>
  );
}

function Places({ rows, me, empty }: { rows: Row[]; me: number | null; empty: string }) {
  const [all, setAll] = useState(false);
  if (rows.length === 0) return <p className="surv-fine">{empty}</p>;
  const top = all ? rows : rows.filter((r, i) => i < FEW || r.no === me);
  return (<><ul className="surv-rows">{top.map((r) => (
    <li key={r.no}><span><b>{r.place !== null && <span className="party-place">{r.place}</span>}{r.name}{r.no === me && ' (you)'}</b></span><span className="surv-mark">{r.note}</span></li>))}</ul>
    {rows.length > top.length && <button type="button" className="surv-link" onClick={() => setAll(true)}>Show all {rows.length}</button>}</>);
}

function Bingo({ party, busy, onCard }: { party: Party; busy: boolean; onCard: () => void }) {
  const { me, game, state } = party;
  return (
    <section className="pubhome-section" aria-labelledby="pbingo">
      <h2 id="pbingo" className="pubhome-section-title">Bingo</h2>
      {me?.card && <div className="party-go"><p>Your card is in.</p><Link href={`/arena/square-bingo/${game.eventId}`} className="pubhome-btn-primary-lg">See my card</Link></div>}
      {me && !me.card && state === 'open' && <div className="party-go"><p>{game.startTimeTba ? 'Cards open once the start time is set.' : 'You don’t have a card yet.'}</p>
        {!game.startTimeTba && <button type="button" className="pubhome-btn-primary-lg" disabled={busy} onClick={onCard}>{busy ? 'Dealing…' : 'Get my card'}</button>}</div>}
      <p className="surv-fine">Cards are marked from the final box score, after the game. Most squares wins; five in a row beats any count. Guests who are level share the place.</p>
      <h3 className="party-h3">Standings</h3>
      <Places rows={bingoRows(party)} me={me?.no ?? null} empty="No cards yet." />
    </section>
  );
}

function Squares({ party, token, busy, act }: { party: Party; token: string; busy: boolean; act: (ask: () => Promise<Party>) => Promise<boolean> }) {
  const { me, boards, state } = party; const before = state === 'open' && !boards[0].homeDigits;
  const firstOpen = boards.find((b) => b.open > 0)?.no ?? boards[0].no;
  const [picked, setPicked] = useState<number | null>(null);
  const board = boards.find((b) => b.no === (picked ?? (before ? firstOpen : (boards.find((b) => me && b.cells.includes(me.no)) ?? boards[0]).no))) ?? boards[0];
  const open = boards.reduce((n, b) => n + b.open, 0); const mine = me ? party.guests.find((g) => g.no === me.no)?.squares ?? 0 : 0;
  const many = boards.length > 1; const rows = squaresRows(party); const when = startName(party.game);
  return (
    <section className="pubhome-section" aria-labelledby="psquares">
      <h2 id="psquares" className="pubhome-section-title">Squares</h2>
      {before && me && (
        <div className="party-go"><p>{me.left > 0 ? open === 0 ? 'Every square is taken. The host can add another board.' : mine > 0 ? `You have ${squaresWord(mine)}. Tap the board to claim ${me.left} more.` : `Tap the board to claim up to ${squaresWord(me.left)}.` : `You have all ${squaresWord(mine)}. Tap one of yours to give it back.`}</p>
          {me.left > 0 && open > 0 && <button type="button" className="pubhome-btn-primary-lg" disabled={busy} onClick={() => void act(() => quickPartySquares(token, party.id)).then((ok) => { if (ok) setPicked(null); })}>Pick for me</button>}</div>
      )}
      {!before && <Winners party={party} />}
      {many && <div className="party-tabs" role="group" aria-label="Boards">{boards.map((b) => <button key={b.no} type="button" aria-pressed={b.no === board.no} onClick={() => setPicked(b.no)}>Board {b.no}</button>)}</div>}
      <Board party={party} board={board} me={me?.no ?? null} busy={busy}
        onTap={before && me ? (cell, own) => void act(() => (own ? releasePartySquare(token, party.id, board.no, cell) : claimPartySquare(token, party.id, board.no, cell))) : undefined} />
      <p className="surv-fine">{before ? `${squaresWord(board.open)} open${many ? ' on this board' : ''}. ` : board.dealt.length > 0 ? `${squaresWord(board.dealt.length)} nobody claimed ${board.dealt.length === 1 ? 'was' : 'were'} given out at ${when}. ` : ''}Your squares are orange.</p>
      {!before && rows.length > 0 && <><h3 className="party-h3">Standings</h3><Places rows={rows} me={me?.no ?? null} empty="" /></>}
      <details className="party-rules"><summary>How Squares works</summary><ul>
        <li>Claim up to {squaresWord(party.squareLimit)} before {when}. It’s free.</li>
        <li>At {when}, squares nobody claimed are given out at random, to whoever has the fewest. Then a number from 0 to 9 is drawn for every row and column, and the board is locked.</li>
        <li>Take the last digit of each team’s score. Where that row and column meet is the winning square. At {party.game.home} 24, {party.game.away} 17, it’s row 4, column 7.</li>
        <li>This party has a winner at: {party.winners.map((w) => w.label.toLowerCase()).join(', ')}.{many ? ' Each board has its own.' : ''}</li>
        <li>Overtime counts in the final score only. A tied score wins like any other.</li>
        <li>A winner is unofficial until that part of the game is over. If a score is corrected, the winner changes with it.</li></ul></details>
    </section>
  );
}

function Winners({ party }: { party: Party }) {
  const many = party.boards.length > 1;
  return (
    <ul className="surv-rows party-winners">{party.winners.map((w) => (
      <li key={w.key} className={`is-${w.state}`}><span><b>{w.label}{w.score && ` · ${party.game.away} ${w.score.away}, ${party.game.home} ${w.score.home}`}</b>
        {w.boards.length === 0 ? <span>{w.state === 'waiting' ? 'Checking the score at that point.' : 'Still to come.'}</span>
          : w.boards.map((b) => <span key={b.board}>{many && `Board ${b.board}: `}{winnerName(party.guests, b)}{b.member !== null && b.member === party.me?.no && ' (you)'}</span>)}</span>
        {w.state === 'unofficial' && <span className="surv-mark party-unofficial">Right now, unofficial</span>}{w.state === 'official' && <span className="surv-mark surv-mark--won">Winner</span>}</li>))}</ul>
  );
}

function WhosIn({ party }: { party: Party }) {
  const [all, setAll] = useState(false); const n = party.guests.length; const shown = all ? party.guests : party.guests.slice(0, FEW);
  return (
    <section className="pubhome-section" aria-labelledby="pin"><h2 id="pin" className="pubhome-section-title">Who’s in</h2>
      <p className="surv-count"><b>{n}</b> {n === 1 ? 'person' : 'people'}</p>
      <ul className="surv-rows">{shown.map((g) => (<li key={g.no}><span><b>{g.name}{g.no === party.me?.no && ' (you)'}</b></span>
        <span className="surv-mark">{[g.host && 'Host', g.late && 'Watching', party.squares && g.squares > 0 && squaresWord(g.squares)].filter(Boolean).join(' · ')}</span></li>))}</ul>
      {n > shown.length && <button type="button" className="surv-link" onClick={() => setAll(true)}>Show all {people(n)}</button>}</section>
  );
}
