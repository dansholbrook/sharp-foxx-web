'use client';

// The front of Call Your Shot: the fan's shots still to come, then the coming games.
import Link from 'next/link';
import { useState } from 'react';
import { etDateTime, etTime, MyShot, MyShots, HeadToHead, ShotBoard, ShotName, ShotRecord } from '../api';
import { Record } from './[code]/shot-view';
import { teamTheme, themeVars } from '../stats/stats-data';

const FIRST = 4;
export const shotHref = (event: string, who: string, stat?: string) => `/shot?event=${event}&who=${who}${stat ? `&stat=${stat}` : ''}`;
export const leftWords = (m: MyShots | null, aDay: number) => (m ? (m.left === 0 ? 'No shots left today' : `${m.left} of ${m.aDay} shots left today`) : `${aDay} free shots a day`);

export function Board({ board, failed, onRetry, mine, record }: { board: ShotBoard | null; failed: boolean; onRetry: () => void; mine: MyShots | null; record: (ShotRecord & { rivals: HeadToHead[] }) | null }) {
  const days = board ? [...new Set(board.games.map((g) => g.day))] : [];
  return (
    <main className="shot-page">
      <header className="shot-head">
        <h1>Call Your Shot</h1>
        <p>Pick a player. Pick a number. The rarer it is, the more it pays. A miss costs nothing.</p>
        {board && <p className="shot-left">{leftWords(mine, board.aDay)}</p>}
      </header>

      {mine && mine.shots.length > 0 && (
        <section className="shot-mine" aria-label="Your shots">
          <h2>Your shots</h2>
          <ul>{mine.shots.map((s) => <MineRow key={s.id} s={s} />)}</ul>
        </section>
      )}

      {record && record.called + record.noWays > 0 && (
        <>
          <Record r={record} who="Your" />
          {record.rivals.length > 0 && (
            <section className="shot-h2h" aria-label="Head to head">
              <h2>Head to head</h2>
              <ul>{record.rivals.map((h) => <li key={h.them}><span>You</span><b>{h.a}</b><b>{h.b}</b><span>{h.them}</span></li>)}</ul>
            </section>
          )}
        </>
      )}

      {failed && <p className="shot-note" role="alert">The games didn’t load. <button type="button" className="link-btn" onClick={onRetry}>Try again</button></p>}
      {!board && !failed && <p className="shot-note">Loading the games…</p>}
      {board && !board.sport && <p className="shot-note">No games to call right now. New ones open as they’re scheduled.</p>}

      {board && !board.one && board.sports.length > 1 && (
        <nav className="shot-tabs" aria-label="Sport">
          {board.sports.map((s) => (
            <Link key={s.key} href={`/shot?sport=${s.key}`} scroll={false} className="shot-tab" aria-current={s.key === board.sport ? 'true' : undefined}>{s.label}</Link>
          ))}
        </nav>
      )}
      {board?.one && <p className="shot-note"><Link href="/shot">See every game</Link></p>}
      {board?.sport && <p className="shot-note">{board.sport === 'cbb' ? 'College shots are on teams only, never on a player. ' : ''}The numbers are averages a game this season.</p>}

      {board && days.map((d) => (
        <section key={d} className="shot-day">
          <h2>{etDateTime(`${d}T17:00:00Z`, { weekday: 'long', month: 'short', day: 'numeric' })}</h2>
          <div className="shot-games">{board.games.filter((g) => g.day === d).map((g) => <Game key={g.eventId} g={g} />)}</div>
        </section>
      ))}
    </main>
  );
}

function MineRow({ s }: { s: MyShot }) {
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

function Game({ g }: { g: ShotBoard['games'][number] }) {
  const [all, setAll] = useState(false);
  const names = [...g.who].sort((a, b) => b.weight - a.weight); const shown = all ? names : names.slice(0, FIRST);
  const team = (n: ShotName) => (n.teamId === g.home.id ? g.home : g.away);
  return (
    <article className="shot-game">
      <h3><span>{g.away.name} at {g.home.name}</span><time dateTime={g.at}>{etTime(g.at, { zone: true })}</time></h3>
      <ul>
        {shown.map((n) => (
          <li key={n.id} style={themeVars(teamTheme(team(n).colors))}>
            <Link href={shotHref(g.eventId, n.id)}>
              <span className="shot-name">{n.name}{n.injury && <small>{n.injury}</small>}</span>
              <span className="shot-avg"><b>{n.average.toFixed(1)}</b> {n.stat.toLowerCase()}</span>
            </Link>
          </li>
        ))}
      </ul>
      {names.length > FIRST && <button type="button" className="shot-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Fewer players' : `${names.length - FIRST} more players`}</button>}
    </article>
  );
}
