// One of the fan's own shots, as a row: Call Your Shot's front page and My games.
import Link from 'next/link';
import { etDateTime, MyShot } from '../api';

export function MineRow({ s }: { s: MyShot }) {
  return (
    <li>
      <Link href={`/shot/${s.code}`}>
        <span className="shot-mine__what"><b>{s.name}</b> {s.words} {s.home ? 'vs' : 'at'} {s.opponent}</span>
        <span className="shot-mine__pays">{s.state === 'open' ? <>pays <b>{s.points}</b></> : s.state === 'hit' ? <b>+{s.paid}</b> : s.state === 'void' ? 'Void' : 'Missed'}</span>
        <span className="shot-mine__when">{s.state === 'void' ? 'You got this shot back' : s.state !== 'open' ? `Finished with ${s.value}` : s.open ? etDateTime(s.at, { weekday: 'short', hour: 'numeric', minute: '2-digit', zone: true }) : 'Under way'}{s.noWays > 0 ? ` · ${s.noWays} said no way` : ''}</span>
      </Link>
    </li>
  );
}
