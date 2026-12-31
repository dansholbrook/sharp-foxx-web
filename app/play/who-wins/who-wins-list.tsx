'use client';

// THE WHO WINS? LIST (2026-12-29), shown by /play/who-wins while
// WHO_WINS_EVERY_GAME_ENABLED is on: every game with a question still taking picks,
// by tip time -- the two teams by short name, the tip time and league, and the fan's
// pick if they made one -- under a plain line saying how many of the day's picks are
// left. Each game uses the one pick control (../who-wins-pick.tsx): two team buttons,
// then the confirm button that spends the stake. With no picks left, the games still
// show but the buttons do not.

import { useState } from 'react';
import Link from 'next/link';
import { WhoWinsGame, WhoWinsList as List } from '../../api';
import { WhoWinsPick } from '../who-wins-pick';
import { CompareGameLink } from '../../stats/stats-ui';
import { leagueWord, pts, tipWords } from '../game-list';

function leftWords(left: number, perDay: number): string {
  if (left <= 0) return `You've used all ${perDay} of today's picks. You get ${perDay} more tomorrow.`;
  return `You have ${left} of ${perDay} picks left today.`;
}

function GameRow({ token, g, now, out, onPicked }: {
  token: string; g: WhoWinsGame; now: Date; out: boolean; onPicked: (left: number | null) => void;
}) {
  const titleId = `ww-${g.questionId}`;
  const when = (
    <p className="glist-when wwlist-when">
      {tipWords(g.scheduledAt, g.startTimeTba, now)} · {leagueWord(g.league)}
      <Link href={`/games/${encodeURIComponent(g.eventId)}`} className="wwlist-game">Game page</Link>
      <CompareGameLink eventId={g.eventId} className="wwlist-game" />
    </p>
  );
  const plain = (line: string) => (
    <div className="pdealt-pick" role="group" aria-labelledby={titleId}>
      <h3 id={titleId} className="pdealt-pick-title">{g.away} at {g.home}</h3>
      <p className="pdealt-pick-sub">{line}</p>
    </div>
  );
  return (
    <li className="wwlist-item">
      {when}
      {g.covering ? plain('You’re covering this game, so you can’t pick it.')
        : out && !g.myPick ? plain('No picks left today.')
          : (
            <WhoWinsPick token={token} eventId={g.eventId}
              question={{ id: g.questionId, options: g.options, stake: g.stake }}
              picked={g.myPick ? { label: g.myPick.label, stake: g.myPick.stake } : null}
              title={`${g.away} at ${g.home}`} titleId={titleId}
              sub={<>{pts(g.stake)} points a pick. Get {pts(g.stake * 2)} back if you&rsquo;re right.</>}
              onPicked={(p) => onPicked(p.picksLeft ?? null)}
              shortOffer={<>Bingo, Pick&rsquo;em and Beat the Oracle are free. <Link href="/play">See every game</Link></>} />
          )}
    </li>
  );
}

export function WhoWinsList({ token, list }: { token: string; list: List }) {
  const [now] = useState(() => new Date());
  const [left, setLeft] = useState(list.picksLeft);
  const perDay = list.picksPerDay;
  const out = left !== null && left <= 0;
  return (
    <>
      {list.games.length > 0 && (
        <p className="glist-lede">
          Pick a side before the game starts. Picks close at tip-off.
          {left !== null && perDay !== null && <> <b className="wwlist-left" aria-live="polite">{leftWords(left, perDay)}</b></>}
        </p>
      )}
      <section className="pubhome-section" aria-label="Games to pick">
        {list.games.length === 0 ? (
          <div className="play-closed">
            <h2 className="play-closed-title">No game has a question open right now.</h2>
            <p className="pubhome-muted play-closed-text">New questions open before each game.</p>
            <Link href="/play" className="pubhome-section-link">See what you can play <span aria-hidden="true">→</span></Link>
          </div>
        ) : (
          <ul className="wwlist">
            {list.games.map((g) => (
              <GameRow key={g.questionId} token={token} g={g} now={now} out={out}
                onPicked={(l) => setLeft((cur) => (l !== null ? l : cur !== null ? Math.max(0, cur - 1) : cur))} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
