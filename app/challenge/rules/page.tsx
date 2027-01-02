'use client';

// /challenge/rules -- Drew's rules in plain words (API challenge-score.ts and challenge-entries.ts are
// what runs). A change to one is a change to both. No prize, no amount: Prizes to be announced.
import { notFound } from 'next/navigation';
import { useCallback } from 'react';
import { getChallenge } from '../../api';
import { ChallengeShell, useChallengeRead, whenWords } from '../shell';
import { CHECK_DAYS, ONLY_HERE, PRIZES } from '../words';

export default function ChallengeRulesPage() {
  const { data, off } = useChallengeRead(useCallback(() => getChallenge(null), []));
  if (off) notFound();
  return (
    <ChallengeShell title="Rules" when={data ? whenWords(data.run, data.next) : undefined}>
      <div className="surv-rules chal-rules">
        <h2>Challenge points for playing</h2>
        <ul>
          <li>It’s free, and there’s no sign-up. Play while it’s on and you’re in.</li>
          <li>Get 1 Challenge point for each different game you play in a day, up to 3. The first 3 you play are the ones that count.</li>
          <li>Four games count: Bingo, Pick’em, Beat the Oracle and Call Your Shot. Bingo is one game, whatever the sport.</li>
          <li>{ONLY_HERE} They aren’t the points you spend on SharpFoxx.</li>
          <li>If only 2 of them are open that day, the most is 2.</li>
          <li>Only your first try at each game counts that day.</li>
          <li>Nightly Draw and games that cost points don’t count.</li>
          <li>A contest that runs longer than a day is 1 point on the day you enter, with no points for winning.</li>
        </ul>
        <h2>Challenge points for winning</h2>
        <ul>
          <li><b>Bingo:</b> a winning pattern on your first card of the day, 1 point.</li>
          <li><b>Pick’em:</b> at least 4 of your first 5 picks right, 1 point. Picks you save together go in the order they’re listed.</li>
          <li><b>Beat the Oracle:</b> your side wins, 1 point.</li>
          <li><b>Call Your Shot:</b> your first shot of the day hits. 2 points if its chance was 30% or less, 1 point from 31% to 60%, and nothing extra over 60%.</li>
        </ul>
        <p>The chance is the one when you took the shot, as a whole percent. 30.4% is 30%, and 30.5% is 31%.</p>
        <h2>Days and weeks</h2>
        <ul>
          <li>It runs 4 weeks. Days end at midnight Eastern, and weeks start on Monday.</li>
          <li>A win counts for the day you played, even if the game ends after midnight.</li>
          <li>If a game is called off, you keep the point for playing.</li>
          <li>If a result is corrected, your score is too, until {CHECK_DAYS} days after the last day.</li>
        </ul>
        <h2>Your score</h2>
        <ul>
          <li>The first 5 days you play each week count. Your best 3 weeks make your total, so you can miss a week.</li>
          <li>The most you can get is 105: 7 points a day, 5 days, 3 weeks.</li>
          <li>Ties go to the most wins, then the most days played, then whoever reached the score first. Every win and every day you play counts for ties, over all four weeks. There’s no random draw.</li>
        </ul>
        <h2>Who can win</h2>
        <ul>
          <li>Only US residents 18 or older can win.</li>
          <li>It’s one entry per person. A second account means no prize.</li>
          <li>SharpFoxx staff, founders, the people who live with them, players and coaches can play and earn the badge, but can’t win.</li>
        </ul>
        <h2>The badge</h2>
        <p>Play 5 days a week in at least 3 weeks and you get the Founding Fan Challenge badge beside your name.</p>
        <h2>Prizes</h2>
        <p>{PRIZES} Challenge points have no cash value.</p>
      </div>
    </ChallengeShell>
  );
}
