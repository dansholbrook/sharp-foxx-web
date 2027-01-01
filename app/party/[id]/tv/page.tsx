'use client';

// /party/<id>/tv -- THE BIG SCREEN, for a living room or the far end of a bar. No header, nothing to
// tap once it is full screen, and nothing small: every size is a share of the screen's width. Before the
// game, the code to scan. During it, the score, who is winning and the board. With more than one
// board they take turns. A guest may open it too, without the code.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Party, PartyWinner } from '../../../api';
import { useAuth } from '../../../auth-context';
import { fanError } from '../../../fan-error';
import { loginHrefHere } from '../../../safe-next';
import { Board } from '../../board';
import { useShareUrl } from '../../host-tools';
import { bingoRows, people, periodWords, playsWords, scoreAge, spokenLink, squaresRows, startWords, versus, winnerName } from '../../party-words';
import { QrCode, useQr } from '../../qr';
import { useParty } from '../../use-party';

const TURN_MS = 12_000;

export default function PartyTv({ params }: { params: { id: string } }) {
  const { token } = useAuth(); const router = useRouter(); const { party, failed, now } = useParty(token, params.id);
  useEffect(() => { if (!token) router.replace(loginHrefHere()); }, [token, router]);
  const root = useRef<HTMLDivElement>(null); const [full, setFull] = useState(false);
  useEffect(() => { const f = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  // The screen must not sleep through the game. Asked again when the tab comes back.
  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null;
    const ask = () => { if (!document.hidden) (navigator as unknown as { wakeLock?: { request(k: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => { /* not allowed here */ }); };
    ask(); document.addEventListener('visibilitychange', ask);
    return () => { document.removeEventListener('visibilitychange', ask); void lock?.release().catch(() => { /* already gone */ }); };
  }, []);
  if (!token) return null;
  return (
    <div className="ptv" ref={root}>
      {!full && <div className="ptv-tools"><Link href={`/party/${params.id}`}>Back to the party</Link><button type="button" onClick={() => { root.current?.requestFullscreen?.().catch(() => { /* not allowed here */ }); }}>Full screen</button></div>}
      {!party && <div className="ptv-wait"><p>{failed ? fanError(failed) : 'Opening the party…'}</p></div>}
      {party && (party.state === 'open' ? <Lobby party={party} token={token} /> : <Game party={party} now={now} />)}
    </div>
  );
}

const Prize = ({ party }: { party: Party }) => (party.prize ? <p className="ptv-prize"><b>Host’s prize</b> {party.prize}</p> : null);

function Lobby({ party, token }: { party: Party; token: string }) {
  const url = useShareUrl(party); const qr = useQr(token, party.id, party.host?.path ?? null); const open = !party.closed && !!party.host;
  const newest = [...party.guests].reverse().slice(0, 6);
  return (
    <main className={`ptv-lobby${open ? '' : ' ptv-lobby--one'}`}>
      <div>
        <h1>{party.name}</h1>
        <p className="ptv-big">{party.game.bigGame && 'The Big Game: '}{versus(party.game)}</p>
        <p className="ptv-mid">{startWords(party.game)}</p>
        <p className="ptv-in"><b>{party.guests.length}</b> {party.guests.length === 1 ? 'person is in' : 'people are in'}</p>
        {newest.length > 0 && <p className="ptv-mid ptv-names">{newest.map((g) => g.name).join(', ')}</p>}
        <Prize party={party} />
      </div>
      {open && <div className="ptv-scan"><h2>Scan to play</h2>{qr && <QrCode qr={qr} label="QR code to join" />}<p>{spokenLink(url)}</p><p className="ptv-free">{playsWords(party)}. Free. 18 or older.</p></div>}
    </main>
  );
}

function Game({ party, now }: { party: Party; now: number }) {
  const { game: g, boards } = party; const over = party.state === 'over';
  const [turn, setTurn] = useState(0);
  // Each board in turn. Once the game is over, or with no Squares, bingo is a turn of its own.
  const turns: (number | 'bingo')[] = [...(party.squares ? boards.map((b) => b.no) : []), ...(party.bingo && (over || !party.squares) ? ['bingo' as const] : [])];
  const many = turns.length > 1;
  useEffect(() => { if (!many) return; const t = setInterval(() => setTurn((n) => n + 1), TURN_MS); return () => clearInterval(t); }, [many]);
  const showing = turns[turn % turns.length]; const board = typeof showing === 'number' ? boards.find((b) => b.no === showing) ?? boards[0] : null;
  return (
    <main className="ptv-game">
      <header className="ptv-score">
        <div><span>{g.away}</span><b>{g.score?.away ?? '–'}</b></div><div><span>{g.home}</span><b>{g.score?.home ?? '–'}</b></div>
        <p><b>{party.state === 'off' ? (g.status === 'canceled' ? 'Canceled' : 'Postponed') : g.score ? periodWords(g) : 'Waiting for the first score'}</b><span>{scoreAge(g, now)}</span></p>
      </header>
      {board && <div className="ptv-board">{boards.length > 1 && <p className="ptv-turn">Board {board.no} of {boards.length}</p>}<Board party={party} board={board} me={null} /></div>}
      {board ? <SquaresSide party={party} board={board.no} /> : <BingoBig party={party} />}
      <footer className="ptv-foot"><span>{party.name}</span><Prize party={party} /><span>{people(party.guests.length)} in</span></footer>
    </main>
  );
}

function SquaresSide({ party, board }: { party: Party; board: number }) {
  const at = (w: PartyWinner) => w.boards.find((b) => b.board === board) ?? null;
  const now = party.winners.find((w) => w.state === 'unofficial'); const final = party.winners.find((w) => w.key === 'final' && w.state === 'official');
  const lead = final ?? now; const rest = party.winners.filter((w) => w !== lead);
  return (
    <div className="ptv-side">
      {lead && at(lead) && (
        <section className={`ptv-lead${lead === final ? ' is-official' : ''}`}><h2>{lead === final ? 'Final winner' : 'Winning right now'}</h2>
          <p className="ptv-who">{winnerName(party.guests, at(lead)!)}</p><p className="ptv-mid">{lead === final ? 'Official' : `Unofficial until ${lead.key === 'final' ? 'the final' : lead.key === 'half' ? 'halftime' : `the ${lead.label.toLowerCase()} ends`}`}</p></section>
      )}
      <ul className="ptv-list">{rest.map((w) => (<li key={w.key}><span>{w.label}</span><b>{at(w) ? winnerName(party.guests, at(w)!) : w.state === 'waiting' ? 'Checking' : 'Still to come'}</b></li>))}</ul>
    </div>
  );
}

function BingoBig({ party }: { party: Party }) {
  const rows = bingoRows(party); const done = rows.some((r) => r.place !== null); const wins = squaresRows(party);
  return (
    <div className="ptv-bingo"><section><h2>{done ? 'Bingo standings' : 'Bingo'}</h2>
      {done ? <ul className="ptv-list">{rows.slice(0, 8).map((r) => <li key={r.no}><span>{r.place}</span><b>{r.name}</b><em>{r.note}</em></li>)}</ul>
        : <><p className="ptv-who">{people(rows.length)} {rows.length === 1 ? 'has' : 'have'} a card</p><p className="ptv-mid">{party.state === 'over' ? 'Checking the cards against the final box score.' : 'Winners show here after the final.'}</p></>}</section>
      {party.state === 'over' && wins.length > 0 && <section><h2>Squares</h2><ul className="ptv-list">{wins.slice(0, 8).map((r) => <li key={r.no}><span>{r.place}</span><b>{r.name}</b><em>{r.note}</em></li>)}</ul></section>}</div>
  );
}
