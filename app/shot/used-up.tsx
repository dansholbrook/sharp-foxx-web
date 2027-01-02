'use client';

// ALL OF TODAY'S SHOTS ARE USED (2027-01-01): what they were and how each one stands, when there
// are more, and one thing to do now. It takes the place of the intro on /shot, and on a phone it
// fits on the first screen, a small phone's too.
//
// THE RULE IS THE API'S (shot-slots.ts): a shot counts on the Eastern day it is CALLED, whenever
// the game is, and three more come at midnight Eastern (`moreAt`). A void shot is given back, so
// it is not one of the used ones.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { etDateKey, etWeekday, getTodayChecklist, MyShot, MyShots, teamLabel } from '../api';
import { bingoWhen } from '../home/home-data';
import { cardOpenNow, useTipClock } from '../play/cards-open';
import { useNextOpenBingo } from '../play/next-open-bingo';
import { bingoCardHref } from '../play/play-links';
import { MineRow } from './mine-row';

// An API from before `today` was sent: the newest shots are the ones called today, since none are left.
export const usedToday = (m: MyShots): MyShot[] => {
  const counted = m.shots.filter((s) => s.state !== 'void');
  return counted.some((s) => s.today !== undefined) ? counted.filter((s) => s.today) : counted.slice(0, m.aDay);
};
// Names the day that starts then, so it reads right at 12:30 AM as well as at 9 PM.
export const moreWords = (m: MyShots) => `You get ${m.aDay} more at midnight ET tonight${m.moreAt ? `, when ${etWeekday(m.moreAt)} starts` : ''}.`;

export function UsedUp({ mine, token }: { mine: MyShots; token: string }) {
  const used = usedToday(mine);
  const later = used.some((s) => etDateKey(s.at) > etDateKey(new Date().toISOString()));
  return (
    <section className="shot-used" aria-label="Today’s shots">
      <p className="shot-used__head">That’s all your shots for today.</p>
      <p>{moreWords(mine)}{later && ' A shot counts on the day you call it.'}</p>
      <ul className="shot-mine">{used.map((s) => <MineRow key={s.id} s={s} short />)}</ul>
      <DoNow token={token} />
    </section>
  );
}

// The next game with a bingo card the fan doesn't hold; with none, Who Wins? if it is open and
// they haven't picked today; else every game.
function DoNow({ token }: { token: string }) {
  const [now, setNow] = useState(() => new Date());
  const found = useNextOpenBingo(token, '');
  useTipClock(now, setNow, found ? [found.scheduledAt] : []);
  const bingo = found && cardOpenNow(found, now) ? found : null;
  const ask = found !== undefined && !bingo;
  const [whoWins, setWhoWins] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    if (!ask) return;
    let live = true;
    getTodayChecklist(token)
      .then((r) => { if (live) setWhoWins(r.games.some((g) => g.key === 'predictions' && g.status === 'open')); })
      .catch(() => { if (live) setWhoWins(false); });
    return () => { live = false; };
  }, [ask, token]);

  if (!bingo && whoWins === undefined) return <div className="shot-next" aria-hidden="true" />;   // holds its place
  const [title, line, href, button] = bingo
    ? ['Play bingo now', `${bingo.gameLabel ? `${bingo.gameLabel.word}: ` : ''}${teamLabel(bingo.awayInstitution, bingo.awayTeam) || 'Away team'} ${bingo.neutralSite ? 'vs' : 'at'} ${teamLabel(bingo.homeInstitution, bingo.homeTeam) || 'Home team'}. ${bingoWhen(bingo, now)}.`, bingoCardHref(bingo.id, true), 'Get my free card']
    : whoWins
      ? ['Play Who Wins? now', 'Pick who wins a game before it starts. A pick costs points.', '/play/who-wins', 'Make a pick']
      : ['Play something else', 'See which games are open.', '/play', 'See every game'];
  return (
    <div className="shot-next">
      <h2>{title}</h2>
      <p>{line}</p>
      <Link href={href} className="shot-call">{button}</Link>
    </div>
  );
}
