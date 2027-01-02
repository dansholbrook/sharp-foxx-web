'use client';

// THE NEW HOME PAGE, SIGNED IN: no welcome and no "first 15,000". Their games, then what they can
// play right now, then the next bingo games with the ones they hold marked. Loaded only for a
// member, so a visitor's phone never downloads it.
import { useState } from 'react';
import { bingoDayGames, pickProFirst } from '../home-data';
import { BingoGames, MyGamesBand, useHomeData } from '../home-page';
import { useTipClock } from '../../play/cards-open';
import { LeadersLater } from './leaders-later';
import { Bottom, Bracket, Games, gameTiles, Party, Scores, soonLine } from './sections';
import type { HomeRead } from './read';

export default function SignedIn({ token, read: { home, bracket } }: { token: string; read: HomeRead }) {
  const [now, setNow] = useState(() => new Date());
  const { bingo, open } = useHomeData(now, token, pickProFirst);
  useTipClock(now, setNow, bingo.state === 'ok' ? bingoDayGames(bingo.value).map((g) => g.scheduledAt) : []);
  const today = open.state === 'ok' ? open.value : null;
  const party = <Party on={home.party} signedIn />;
  return (
    <main className="nh-main">
      <div className="pubhome nh-old"><MyGamesBand token={token} now={now} survivorOn={!!today?.survivor} bracketOn={!!today?.playoffBracket} challenge={today?.challenge} /></div>
      {/* Keeps the room until it's known, so what sits below doesn't jump. */}
      {open.state === 'loading' ? <div className="nh-hold" aria-hidden="true" /> : <Games title="Play now" tiles={gameTiles(today, now, true, 'today')} soon={null} />}
      {home.partyFirst && party}
      <div className="pubhome nh-old"><BingoGames load={bingo} now={now} signedIn max={2} /></div>
      <Bracket bracket={bracket} signedIn />
      {!home.partyFirst && party}
      <Scores scores={home.scores} />
      <LeadersLater />
      {today && <p className="nh-soon nh-soon--alone"><span className="nh-tag">Coming soon</span>{soonLine(bracket)}</p>}
      <Bottom signedIn />
    </main>
  );
}
