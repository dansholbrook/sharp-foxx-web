'use client';

// /party/<id>/tv -- THE BIG SCREEN, for a living room or the far end of a bar. No header, and nothing
// small: every size is a share of the screen. The buttons go away when the mouse is still.
//
//   BEFORE   the code to scan, and how many are in.
//   DURING   the score, who is winning, and the board. Each board, the live bingo leaders and the
//            party's Playoff Bracket standings take turns. A small code stays up for whoever just
//            walked in.
//   A MOMENT when a quarter, halftime or the final goes official, its winner fills the screen for
//            ten seconds. Only what happens while this screen is open: opening it late replays nothing.
//   AFTER    the winners, and how the bingo cards finished.
//   BRACKET  (2027-01-01) a button swaps any of these for the party's Playoff Bracket screen
//            (party-bracket-tv.tsx): the count and "Scan to play" before picks close, large standings
//            after. Only there while the bracket and parties are both on.
//
// A guest may open it too, without the code: only the host is sent the link.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Party, PartyWinner } from '../../../api';
import { useAuth } from '../../../auth-context';
import { fanError } from '../../../fan-error';
import { loginHrefHere } from '../../../safe-next';
import { WordmarkText } from '../../../wordmark';
import { Board } from '../../board';
import { useShareUrl } from '../../host-tools';
import { MiniCard } from '../../mini-card';
import { bingoRows, gameWords, liveWords, people, periodWords, playsWords, scoreAge, SITE, spokenLink, startWords, winnerName, WON_AT } from '../../party-words';
import { QrCode, useQr } from '../../qr';
import { usePartyBracket, type PartyBracketOne } from '../../party-bracket';
import { BracketTurn, BracketTurnSide, PartyBracketTv } from '../../party-bracket-tv';
import { useParty } from '../../use-party';

const TURN_MS = 12_000;
const MOMENT_MS = 10_000;
const STILL_MS = 3_000;

export default function PartyTv({ params }: { params: { id: string } }) {
  const { token } = useAuth(); const router = useRouter(); const { party, failed, now } = useParty(token, params.id);
  useEffect(() => { if (!token) router.replace(loginHrefHere()); }, [token, router]);
  const root = useRef<HTMLDivElement>(null); const [full, setFull] = useState(false); const still = useStill();
  const moment = useMoment(party);
  const bracket = usePartyBracket(token, params.id); const [showBracket, setShowBracket] = useState(false);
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
    <div className={`ptv${still ? ' ptv--still' : ''}`} ref={root}>
      <div className="ptv-tools"><Link href={`/party/${params.id}`}>Back to the party</Link>
        {bracket && <button type="button" aria-pressed={showBracket && !!bracket} onClick={(e) => { e.currentTarget.blur(); setShowBracket((x) => !x); }}>{showBracket ? 'Show the game' : 'Bracket standings'}</button>}
        <button type="button" onClick={(e) => { e.currentTarget.blur(); (full ? document.exitFullscreen?.() : root.current?.requestFullscreen?.())?.catch(() => { /* not allowed here */ }); }}>{full ? 'Leave full screen' : 'Full screen'}</button></div>
      {!party ? <main className="ptv-wait"><p>{failed ? fanError(failed) : 'Opening the party…'}</p></main>
        : showBracket && bracket ? <PartyBracketTv all={bracket} party={party} token={token} />
          : party.state === 'open' ? <Lobby party={party} token={token} /> : <Game party={party} now={now} token={token} bracket={bracket} />}
      <footer className="ptv-foot">
        <p className="ptv-brand"><span className="wordmark"><WordmarkText /></span> <span>{SITE}</span></p>
        {party && party.state !== 'open' && <><Prize party={party} /><p className="ptv-count">{people(party.guests.length)} in</p></>}
      </footer>
      {party && moment && <Moment party={party} w={moment} />}
    </div>
  );
}

// True once the mouse has been still for three seconds.
function useStill(): boolean {
  const [still, setStill] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const stir = () => { setStill(false); clearTimeout(t); t = setTimeout(() => setStill(true), STILL_MS); };
    stir(); for (const e of ['mousemove', 'pointerdown', 'keydown']) window.addEventListener(e, stir);
    return () => { clearTimeout(t); for (const e of ['mousemove', 'pointerdown', 'keydown']) window.removeEventListener(e, stir); };
  }, []);
  return still;
}

// The winner to fill the screen with now. A winner already official when the screen opened is not
// news. Two at once (the screen slept) take turns.
function useMoment(party: Party | null): PartyWinner | null {
  const known = useRef<Set<string> | null>(null); const [queue, setQueue] = useState<PartyWinner[]>([]);
  useEffect(() => {
    if (!party) return;
    const official = party.winners.filter((w) => w.state === 'official' && w.boards.length > 0);
    const fresh = known.current ? official.filter((w) => !known.current!.has(w.key)) : [];
    known.current = new Set([...(known.current ?? []), ...official.map((w) => w.key)]);
    if (fresh.length) setQueue((q) => [...q, ...fresh]);
  }, [party]);
  const now = queue[0] ?? null;
  useEffect(() => { if (!now) return; const t = setTimeout(() => setQueue((q) => q.slice(1)), MOMENT_MS); return () => clearTimeout(t); }, [now]);
  return now;
}

function Moment({ party, w }: { party: Party; w: PartyWinner }) {
  // A score corrected in these ten seconds changes the name here too.
  const live = party.winners.find((x) => x.key === w.key && x.state === 'official') ?? w; const many = live.boards.length > 1;
  const longest = Math.max(...live.boards.map((b) => winnerName(party.guests, b).length));
  const size = many ? Math.min(8, 32 / live.boards.length, 110 / longest) : Math.min(17, 140 / longest);
  return (
    <div className="ptv-moment" role="status">
      <p className="ptv-moment__what">{WON_AT[w.key]} {many ? 'winners' : 'winner'}</p>
      <ul style={{ fontSize: `calc(var(--u) * ${size.toFixed(2)})` }}>{live.boards.map((b) => <li key={b.board}>{many && <small>Board {b.board}</small>}{winnerName(party.guests, b)}</li>)}</ul>
      {live.score && <p className="ptv-moment__score">{party.game.away} {live.score.away}, {party.game.home} {live.score.home}</p>}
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
        <h1 className={party.name.length > 24 ? 'is-long' : undefined}>{party.name}</h1>
        <p className="ptv-big">{gameWords(party.game)}</p>
        <p className="ptv-mid">{startWords(party.game)}</p>
        <p className="ptv-in"><b>{party.guests.length}</b> {party.guests.length === 1 ? 'person is in' : 'people are in'}</p>
        {newest.length > 0 && <p className="ptv-mid ptv-names">{newest.map((g) => g.name).join(', ')}</p>}
        <Prize party={party} />
      </div>
      {open && <div className="ptv-scan"><h2>Scan to play</h2>{qr && <QrCode qr={qr} label="QR code to join" />}<p>{spokenLink(url)}</p><p className="ptv-free">{playsWords(party)}. Free. 18 or older.</p></div>}
    </main>
  );
}

function Game({ party, now, token, bracket }: { party: Party; now: number; token: string; bracket: PartyBracketOne[] | null }) {
  const { game: g, boards } = party; const over = party.state === 'over';
  const qr = useQr(token, party.id, party.closed || over || party.state === 'off' ? null : party.host?.path ?? null);
  const [turn, setTurn] = useState(0);
  // Each board in turn, then bingo: its leaders while cards light up, and how they finished. Then the
  // party's Playoff Bracket standings, so the host needn't press anything.
  const bingo = party.bingo && (!party.squares || over || (party.bingoLive !== null && party.bingoPlaces.length > 0));
  const turns: (number | 'bingo' | 'bracket')[] = [...(party.squares ? boards.map((b) => b.no) : []), ...(bingo ? ['bingo' as const] : []), ...(bracket ? ['bracket' as const] : [])];
  const many = turns.length > 1;
  useEffect(() => { if (!many) return; const t = setInterval(() => setTurn((n) => n + 1), TURN_MS); return () => clearInterval(t); }, [many]);
  const showing = turns[turn % turns.length]; const board = typeof showing === 'number' ? boards.find((b) => b.no === showing) ?? boards[0] : null;
  const brk = showing === 'bracket' ? bracket : null;
  return (
    <main className="ptv-game">
      {board ? <div className="ptv-board">{boards.length > 1 && <p className="ptv-turn">Board {board.no} of {boards.length}</p>}<Board party={party} board={board} me={null} /></div> : brk ? <BracketTurn all={brk} /> : <Leader party={party} />}
      <div className="ptv-right">
        <header className="ptv-top">
          <div className="ptv-score">
            <div><span>{g.away}</span><b>{g.score?.away ?? '–'}</b></div><div><span>{g.home}</span><b>{g.score?.home ?? '–'}</b></div>
            <p><b>{party.state === 'off' ? (g.status === 'canceled' ? 'Canceled' : 'Postponed') : g.score ? periodWords(g) : 'Waiting for the first score'}</b><span>{scoreAge(g, now)}</span></p>
          </div>
          {qr && <div className="ptv-late"><QrCode qr={qr} label="QR code to join" /><p>Just got here?<br />Join in.</p></div>}
        </header>
        {board ? <SquaresSide party={party} board={board.no} /> : brk ? <BracketTurnSide all={brk} code={!!qr} /> : <BingoSide party={party} />}
      </div>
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

// The card out in front, large, on the board's side of the screen.
function Leader({ party }: { party: Party }) {
  const top = bingoRows(party).find((r) => r.place === 1); const guest = party.guests.find((g) => g.no === top?.no);
  if (!top || !guest || guest.lit === null) return <div className="ptv-board ptv-cards"><p className="ptv-who">{people(party.guests.filter((g) => g.card !== 'none').length)} with a card</p></div>;
  return <div className="ptv-board ptv-cards"><p className="ptv-turn">{party.bingoLive ? 'Out in front' : 'The winning card'}</p><MiniCard lit={guest.lit} label={`${top.name}: ${top.note}`} /><p className="ptv-who">{top.name}</p></div>;
}

function BingoSide({ party }: { party: Party }) {
  const rows = bingoRows(party).filter((r) => r.place !== null);
  return (
    <div className="ptv-side"><h2 className="ptv-bingo-head">{party.bingoLive ? 'Bingo leaders' : rows.length ? 'Bingo winners' : 'Bingo'}</h2>
      {rows.length > 0 ? <ul className="ptv-list">{rows.slice(0, 6).map((r) => <li key={r.no}><span>{r.place}</span><b>{r.name}</b><em>{r.note}</em></li>)}</ul>
        : <p className="ptv-mid">{party.state === 'over' ? 'Checking the cards against the final box score.' : 'Winners show here after the final.'}</p>}
      {party.bingoLive && <p className="ptv-mid">{liveWords(party.bingoLive)}</p>}
    </div>
  );
}
