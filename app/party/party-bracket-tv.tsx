'use client';

// THE PLAYOFF BRACKET ON THE HOST'S TV (2027-01-01), laid out like the party's other screens.
//   BEFORE THE LOCK  how many brackets are in and when picks close on the left, "Scan to play" on the
//                    right. The code joins the party; the party page then offers "Make your picks".
//   AFTER THE LOCK   the party's standings, large enough to read across a room: each fan's Big Game
//                    pick and the score it can still reach, with a small code for whoever just walked in. A bracket
//                    still taking picks (Second Chance in the Divisional week) stands beside them.
//   DURING A GAME    BracketTurn (where the board goes) and BracketTurnSide (under the score) take a
//                    turn with the boards and bingo leaders: tv/page.tsx.
// The code is the party's own, so only the host's screen has it. It stays after the party's game is
// over, because the bracket goes on for weeks and a finished party still takes guests (parties.service
// join): it goes only when the host closes the party to new guests.
import type { Party } from '../api';
import { placeWord } from '../bracket/award-words';
import { standingsTime } from '../bracket/standings-time';
import { useShareUrl } from './host-tools';
import { bracketLabel, bracketsWord, closesWords, num, type PartyBracketOne } from './party-bracket';
import { spokenLink } from './party-words';
import { QrCode, useQr, type Qr } from './qr';

const TV_ROWS = 5;     // the full screen: what fits under the heading and the code at 16:9
const TURN_ROWS = 6;   // during a game, in the board's place
const SIDE_ROWS = 4;   // under the score, during a game

// The party's own join path, or null when it is closed to new guests or this isn't the host's screen.
const joinPath = (party: Party): string | null => (party.closed ? null : party.host?.path ?? null);

const Late = ({ qr }: { qr: Qr }) => <div className="ptv-late"><QrCode qr={qr} label="QR code to join" /><p>Just got here?<br />Join in.</p></div>;

const howToJoin = (code: boolean) => (code ? 'Scan the code, then tap Make your picks.' : 'Make yours on the party page.');

// The full screen, when the host presses "Bracket standings".
export function PartyBracketTv({ all, party, token }: { all: PartyBracketOne[]; party: Party; token: string }) {
  const url = useShareUrl(party); const qr = useQr(token, party.id, joinPath(party));
  const shut = all.filter((x) => x.s.closed); const open = all.filter((x) => !x.s.closed);
  if (shut.length === 0) {
    return (
      <main className={`ptv-lobby${qr ? '' : ' ptv-lobby--one'}`}>
        <div>
          <h1>Playoff bracket</h1>
          {open.map(({ b, s }) => (
            <div key={b.id}>
              {open.length > 1 && <p className="ptv-big ptv-brk-label">{bracketLabel(b)}</p>}
              <p className="ptv-in"><b>{num(s.entries)}</b> {s.entries === 1 ? 'bracket is in' : 'brackets are in'}</p>
              <p className="ptv-mid">Picks close {closesWords(b)}. Nobody sees anyone&rsquo;s picks until then.</p>
            </div>
          ))}
          {open.some(({ b }) => b.status === 'open') && <p className="ptv-big">{howToJoin(!!qr)}</p>}
        </div>
        {qr && <div className="ptv-scan"><h2>Scan to play</h2><QrCode qr={qr} label="QR code to join" /><p>{spokenLink(url)}</p><p className="ptv-free">Join the party, then make your picks. Free. 18 or older.</p></div>}
      </main>
    );
  }
  return (
    <main className="ptv-brk">
      <header className="ptv-brk__top"><h1>Playoff bracket</h1>{qr && <Late qr={qr} />}</header>
      <div className="ptv-brk__cols">
        {shut.map((x) => <Standings key={x.b.id} one={x} titled={all.length > 1} rows={TV_ROWS} />)}
        {open.map((x) => <StillOpen key={x.b.id} one={x} code={!!qr} />)}
      </div>
    </main>
  );
}

// During a game: the bracket with standings, large, where the board goes.
export function BracketTurn({ all }: { all: PartyBracketOne[] }) {
  const lead = leadOf(all);
  return (
    <div className="ptv-board ptv-brk-turn">
      <p className="ptv-turn">Playoff bracket{all.length > 1 ? ` · ${bracketLabel(lead.b)}` : ''}</p>
      {lead.s.closed ? <Standings one={lead} titled={false} rows={TURN_ROWS} /> : <StillOpen one={lead} code titled={false} />}
    </div>
  );
}

// …and under the score, the other bracket, or what the standings are.
export function BracketTurnSide({ all, code }: { all: PartyBracketOne[]; code: boolean }) {
  const lead = leadOf(all); const rest = all.filter((x) => x !== lead);
  return (
    <div className="ptv-side">
      {rest.length === 0
        ? <><h2 className="ptv-bingo-head">Playoff bracket</h2><p className="ptv-mid">{bracketsWord(lead.s.entries)} in this party. {lead.b.status === 'final' ? 'Final standings.' : 'Scores go up as each playoff game ends.'}</p></>
        : rest.map((x) => (x.s.closed ? <Standings key={x.b.id} one={x} titled rows={SIDE_ROWS} small /> : <StillOpen key={x.b.id} one={x} code={code} />))}
    </div>
  );
}

const leadOf = (all: PartyBracketOne[]) => all.find((x) => x.s.closed) ?? all[0];

function Standings({ one: { b, s }, titled, rows, small }: { one: PartyBracketOne; titled: boolean; rows: number; small?: boolean }) {
  const champ = (id: string | null) => b.teams.find((t) => t.teamId === id)?.shortName ?? '—';
  const more = s.rows.length - rows;
  return (
    <section className={`ptv-brk__one${small ? ' is-small' : ''}`}>
      {titled && <h2 className="ptv-bingo-head">{bracketLabel(b)}</h2>}
      {s.updatedAt === null ? <p className="ptv-mid">{standingsTime(s)}</p> : s.rows.length === 0 ? <p className="ptv-mid">Nobody here made one.</p> : (
        <ol className="ptv-brk__rows">{s.rows.slice(0, rows).map((r) => (
          <li key={r.entryId}>
            <span className="ptv-brk__place">{placeWord(r)}</span>
            <span className="ptv-brk__who"><b>{r.displayName}</b>
              <small>Big Game: {champ(r.champion)}{b.status !== 'final' ? (r.canStillWin ? ` · can reach ${num(r.maxPoints)}` : ' · can’t catch the leader') : r.won ? ` · won ${num(r.won)} points` : ''}</small></span>
            <em>{num(r.score)}</em>
          </li>))}
        </ol>
      )}
      {(more > 0 || (s.updatedAt && !small && b.status !== 'final')) && <p className="ptv-mid">{[more > 0 && `and ${num(more)} more`, s.updatedAt && !small && b.status !== 'final' && standingsTime(s)].filter(Boolean).join(' · ')}</p>}
    </section>
  );
}

function StillOpen({ one: { b, s }, code, titled = true }: { one: PartyBracketOne; code: boolean; titled?: boolean }) {
  return (
    <section className="ptv-brk__one">
      {titled && <h2 className="ptv-bingo-head">{bracketLabel(b)}</h2>}
      <p className="ptv-in"><b>{num(s.entries)}</b> {s.entries === 1 ? 'bracket is in' : 'brackets are in'}</p>
      <p className="ptv-mid">Picks close {closesWords(b)}, and stay hidden until then.</p>
      {b.status === 'open' && <p className="ptv-big">{howToJoin(code)}</p>}
    </section>
  );
}
