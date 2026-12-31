// One of the fan's own shots, as a row: Call Your Shot's front page and My games.
import Link from 'next/link';
import { etDateTime, MyShot } from '../api';
import { phaseWords, unitOf } from './shot-words';

export function MineRow({ s }: { s: MyShot }) {
  const unit = (n: number) => (s.noun === undefined ? '' : ` ${unitOf({ one: s.one ?? '', noun: s.noun }, n)}`);
  const when = s.state === 'void' ? 'You got this shot back'
    : s.state !== 'open' ? `Finished with ${s.value}${unit(s.value!)}${s.state === 'miss' && s.number !== undefined ? `, ${s.number - s.value!} short` : ''}`
      : phaseWords(s) ?? etDateTime(s.at, { weekday: 'short', hour: 'numeric', minute: '2-digit', zone: true });
  return (
    <li>
      <Link href={`/shot/${s.code}`}>
        <span className="shot-mine__what"><b>{s.name}</b> {s.words} {s.home ? 'vs' : 'at'} {s.opponent}</span>
        <span className="shot-mine__pays">{s.state === 'open' ? <>pays <b>{s.points}</b></> : s.state === 'hit' ? <b>+{s.paid}</b> : s.state === 'void' ? 'Void' : 'Missed'}</span>
        <span className="shot-mine__when">{when}{s.unofficial != null ? ` ${s.unofficial}${unit(s.unofficial)}, unofficial.` : ''}{s.noWays > 0 ? ` · ${s.noWays} said no way` : ''}</span>
      </Link>
    </li>
  );
}
