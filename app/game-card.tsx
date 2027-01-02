// THE GAME CARD (2026-12-29) -- one card for a game everywhere a fan meets one: home,
// Scores, a school's page and My games. The game is the center: the card says who is
// playing (short names, away first, "at" home), when or the score, and one chip each for
// the three games -- Square Bingo, Who Wins? and Score Squares -- saying what is true for
// THIS fan: Play, Card in, Picked Keiser, 3 squares, Won +100, Missed, Closed. The whole
// card opens the game page, where every one of them is played.
//
// The chips come with the read that listed the games (include=chips on GET /events, or
// GET /events/mine): one read for the page, never one per card. A game that never
// offered one of the three shows no chip for it (hockey has no bingo card).
import { tipped } from './play/cards-open';
import Link from 'next/link';
import { CardGame, ChipState, GameChips, teamLabel } from './api';

const num = (n: number) => n.toLocaleString('en-US');

// "Today, 7:00 PM ET" / "Tomorrow, 7:00 PM ET" / "Sat, Jan 3, 4:00 PM ET".
export function whenWords(iso: string, tba: boolean | null | undefined, now = new Date()): string {
  const d = new Date(iso);
  const et = (x: Date) => x.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const time = tba ? 'time TBA' : `${d.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' })} ET`;
  const today = et(now);
  const tomorrow = et(new Date(now.getTime() + 86400000));
  const day = et(d) === today ? 'Today' : et(d) === tomorrow ? 'Tomorrow'
    : d.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' });
  return `${day}, ${time}`;
}

const SPORT: Record<string, string> = {
  basketball: 'Basketball', football: 'Football', baseball: 'Baseball', hockey: 'Hockey', soccer: 'Soccer', other: 'Game',
};

// What the top line of a card says: the score while live or final, else the start.
export function statusLine(g: CardGame, now = new Date()): { text: string; live: boolean } {
  const hasScore = g.homeScore != null && g.awayScore != null;
  if (g.status === 'live') return { text: hasScore ? `Live · ${g.awayScore}–${g.homeScore}` : 'Live', live: true };
  if (g.status === 'final') return { text: hasScore ? `Final · ${g.awayScore}–${g.homeScore}` : 'Final', live: false };
  if (g.status === 'postponed') return { text: 'Postponed', live: false };
  if (g.status === 'canceled') return { text: 'Canceled', live: false };
  return { text: whenWords(g.scheduledAt, g.startTimeTba, now), live: false };
}

export const awayName = (g: CardGame) => teamLabel(g.awayInstitution, g.awayTeam) || 'Away team';
export const homeName = (g: CardGame) => teamLabel(g.homeInstitution, g.homeTeam) || 'Home team';

interface Chip { key: string; game: string; text: string; state: ChipState }

// The chip words, one place, so every card says the same thing.
// `game` and `now` (2026-12-30): a read made before the start time can still be on screen
// after it. Past the start, a pre-game bingo card and a squares board are closed whatever
// the read said (play/cards-open.ts); a card on a final game that is not settled yet is
// waiting on the box score, not just "in".
export function chipList(c: GameChips | null | undefined, game?: Pick<CardGame, 'scheduledAt' | 'status'>, now: Date = new Date()): Chip[] {
  if (!c) return [];
  const out: Chip[] = [];
  const pastStart = !!game && tipped(game.scheduledAt, now);
  if (c.bingo) {
    const s: ChipState = c.bingo.state === 'play' && pastStart && !c.bingo.halftime ? 'closed' : c.bingo.state;
    out.push({ key: 'bingo', game: 'Bingo', state: s, text:
      s === 'play' ? 'Play' : s === 'in' ? (game?.status === 'final' ? 'Waiting on the box score' : 'Card in') : s === 'won' ? (c.bingo.points > 0 ? `Won +${num(c.bingo.points)}` : 'Bingo!')
        : s === 'lost' ? 'No bingo' : 'Closed' });
  }
  if (c.whoWins) {
    const s = c.whoWins.state;
    out.push({ key: 'who', game: 'Who Wins?', state: s, text:
      s === 'play' ? 'Play' : s === 'in' ? `Picked ${c.whoWins.pick ?? 'a side'}` : s === 'won' ? `Won +${num(c.whoWins.points)}`
        : s === 'lost' ? 'Missed' : 'Closed' });
  }
  if (c.squares) {
    const s: ChipState = c.squares.state === 'play' && pastStart ? 'closed' : c.squares.state;
    const n = c.squares.count;
    out.push({ key: 'sq', game: 'Squares', state: s, text:
      s === 'play' ? 'Play' : s === 'in' ? `${n} ${n === 1 ? 'square' : 'squares'}` : s === 'won' ? `Won +${num(c.squares.points)}`
        : s === 'lost' ? 'No win' : 'Closed' });
  }
  return out;
}

// `playedOnly` (My games, Finished; 2026-12-30): only what the fan played -- Card in,
// a pick, squares, Won, Missed -- never "Closed" or "Play" for a game they never joined.
const PLAYED: readonly ChipState[] = ['in', 'won', 'lost'];

export function Chips({ chips, playedOnly = false, game, now }: {
  chips: GameChips | null | undefined; playedOnly?: boolean; game?: Pick<CardGame, 'scheduledAt' | 'status'>; now?: Date;
}) {
  // A FINAL shows only what the fan played (2026-12-30): "Closed" on a game they never
  // joined is noise in Results, on a team's results, anywhere a final is listed.
  const finished = game?.status === 'final';
  const list = chipList(chips, game, now).filter((c) => !(playedOnly || finished) || PLAYED.includes(c.state));
  if (list.length === 0) return null;
  return (
    <ul className="gcard-chips" aria-label="Your games on this game">
      {list.map((c) => (
        <li key={c.key} className={`gchip gchip--${c.state}`}>
          <span className="gchip-game">{c.game}</span>
          <span className="gchip-state">{c.text}</span>
        </li>
      ))}
    </ul>
  );
}

export function GameCard({ game, now, href, playedOnly = false }: { game: CardGame; now?: Date; href?: string; playedOnly?: boolean }) {
  const st = statusLine(game, now);
  const hasScore = game.homeScore != null && game.awayScore != null && (game.status === 'live' || game.status === 'final');
  const awayWon = game.status === 'final' && hasScore && game.awayScore! > game.homeScore!;
  const homeWon = game.status === 'final' && hasScore && game.homeScore! > game.awayScore!;
  return (
    <Link href={href ?? `/games/${encodeURIComponent(game.id)}`} className={`gcard${st.live ? ' gcard--live' : ''}`}>
      <span className="gcard-top">
        <span className={`gcard-when${st.live ? ' gcard-when--live' : ''}`}>{st.text}</span>
        <span className="gcard-sport">{game.gameLabel ? `${game.gameLabel.word} ` : ''}{SPORT[game.sport] ?? 'Game'}</span>
      </span>
      <span className={`gcard-team${awayWon ? ' gcard-team--won' : ''}`}>
        <span className="gcard-name">{awayName(game)}</span>
        {hasScore && <span className="gcard-score">{game.awayScore}</span>}
      </span>
      <span className={`gcard-team${homeWon ? ' gcard-team--won' : ''}`}>
        <span className="gcard-name"><span className="gcard-at">at </span>{homeName(game)}</span>
        {hasScore && <span className="gcard-score">{game.homeScore}</span>}
      </span>
      <Chips chips={game.chips} playedOnly={playedOnly} game={game} />
      {game.chips && game.chips.pointsWon > 0 && (
        <span className="gcard-won">+{num(game.chips.pointsWon)} points on this game</span>
      )}
    </Link>
  );
}

export function GameCardGrid({ games, now, playedOnly = false }: { games: CardGame[]; now?: Date; playedOnly?: boolean }) {
  return (
    <ul className="gcard-grid">
      {games.map((g) => <li key={g.id}><GameCard game={g} now={now} playedOnly={playedOnly} /></li>)}
    </ul>
  );
}
