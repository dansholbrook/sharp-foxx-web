'use client';

// A party's 10 by 10 board, on a phone and on the TV. Rows are the home team's last digit,
// columns the away team's, or the other way round where a Big Game party's sides were set before its
// teams were known (party.rows). Before the game the edges show "?": the numbers aren't drawn yet.
import type { Party, PartyBoard } from '../api';
import { initials, marks, nameOf } from './party-words';

export function Board({ party, board, me, onTap, busy }: {
  party: Party; board: PartyBoard; me: number | null; onTap?: (cell: number, mine: boolean) => void; busy?: boolean;
}) {
  const on = marks(party, board); const dealt = new Set(board.dealt); const names = new Map(party.guests.map((g) => [g.no, g.name]));
  const away = party.rows === 'away'; const [rowTeam, colTeam] = away ? [party.game.away, party.game.home] : [party.game.home, party.game.away];
  const [rowDigits, colDigits] = away ? [board.awayDigits, board.homeDigits] : [board.homeDigits, board.awayDigits];
  const word = (cell: number): string => {
    const who = board.cells[cell];
    const owner = who === null ? 'open' : who === 0 ? 'a removed guest' : who === me ? 'yours' : names.get(who) ?? 'taken';
    const at = rowDigits && colDigits
      ? `${rowTeam} ${rowDigits[Math.floor(cell / 10)]}, ${colTeam} ${colDigits[cell % 10]}` : `Row ${Math.floor(cell / 10) + 1}, column ${(cell % 10) + 1}`;
    return `${at}: ${owner}${dealt.has(cell) ? ', given out at the start' : ''}${on.get(cell) === 'won' ? ', winner' : on.get(cell) === 'now' ? ', winning right now' : ''}`;
  };
  return (
    <div className="pboard">
      <p className="pboard-away">{colTeam} <span aria-hidden="true">→</span></p>
      <p className="pboard-home"><span>{rowTeam} <span aria-hidden="true">→</span></span></p>
      <div className="pboard-grid" role="group" aria-label={`Board ${board.no}`}>
        <span className="pboard-digit" />
        {Array.from({ length: 10 }, (_, c) => <span key={c} className="pboard-digit">{colDigits?.[c] ?? '?'}</span>)}
        {Array.from({ length: 10 }, (_, r) => [
          <span key={`r${r}`} className="pboard-digit">{rowDigits?.[r] ?? '?'}</span>,
          ...Array.from({ length: 10 }, (_, c) => {
            const cell = r * 10 + c; const who = board.cells[cell]; const mine = who !== null && who === me;
            const cls = `pboard-cell${who === null ? ' is-open' : ''}${mine ? ' is-mine' : ''}${on.has(cell) ? ` is-${on.get(cell)}` : ''}`;
            const text = who === null ? '' : who === 0 ? '–' : initials(nameOf(party.guests, who) ?? '?');
            return onTap
              ? <button key={cell} type="button" className={cls} disabled={busy || (who !== null && !mine)} aria-label={word(cell)} aria-pressed={mine} onClick={() => onTap(cell, mine)}>{text}</button>
              : <span key={cell} className={cls} title={word(cell)}>{text}<span className="sr-only">{word(cell)}</span></span>;
          }),
        ])}
      </div>
    </div>
  );
}
