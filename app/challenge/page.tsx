'use client';

// /challenge -- MY CHALLENGE: today's games and what is left, this week, all four weeks, and the badge.
// Open to signed-out visitors, who see what it is. Off (FOUNDING_FAN_CHALLENGE_ENABLED): the not-found page.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { useCallback } from 'react';
import { ChallengeMine, ChallengeRun, ChallengeTodayGame, etTime, getChallenge } from '../api';
import { useAuth } from '../auth-context';
import { joinHref } from '../safe-next';
import { ChallengeShell, Loading, useChallengeRead, whenWords } from './shell';
import { addDays, dates, GAME, gameHref, monthDay, points, ONLY_HERE, resultWords, TITLE, weekday, whyWords, WIN_WORDS } from './words';

export default function ChallengePage() {
  const { token } = useAuth();
  const { data, failed, off, again } = useChallengeRead(useCallback(() => getChallenge(token), [token]));
  if (off) notFound();
  const me = data?.me ?? null;
  return (
    <ChallengeShell title={token ? 'My Challenge' : TITLE} when={data ? whenWords(data.run, data.next) : undefined}>
      {!data && <Loading failed={failed} again={again} />}
      {data && !token && <Visitor />}
      {data && token && !data.run && <section className="surv-stand"><h2>Not started yet</h2><p>There’s nothing to sign up for. Play the free games once it starts and your Challenge points add up here. {ONLY_HERE}</p></section>}
      {data?.run && me && (
        <>
          <Total me={me} run={data.run} />
          {me.today && <Today t={me.today} />}
          {data.run.state === 'on' && <ThisWeek me={me} run={data.run} today={me.today?.date ?? null} />}
          <Weeks me={me} run={data.run} />
          <Badge me={me} over={data.run.state !== 'on'} />
        </>
      )}
    </ChallengeShell>
  );
}

function Visitor() {
  return (
    <section className="surv-stand">
      <h2>How it works</h2>
      <ol className="chal-steps">
        <li><span><b>Play</b> up to 3 different free games a day. Each one is 1 Challenge point.</span></li>
        <li><span><b>Win</b> and you get 1 more, or 2 for a long shot in Call Your Shot.</span></li>
        <li><span><b>Keep going</b> for four weeks. Your best 3 weeks make your score.</span></li>
      </ol>
      <p>{ONLY_HERE}</p>
      <p className="chal-join"><Link href={joinHref('/challenge')} className="pubhome-btn-primary-lg">Join free</Link></p>
    </section>
  );
}

function Total({ me, run }: { me: ChallengeMine; run: ChallengeRun }) {
  const place = me.place === null ? null : me.level > 1 ? `Tied for ${ordinal(me.place)}` : `${ordinal(me.place)} place`;
  return (
    <section className="chal-total" aria-label="My total">
      <p className="chal-total__n"><b>{me.score}</b> Challenge {me.score === 1 ? 'point' : 'points'}</p>
      <p className="chal-total__more">
        {place && <><Link href="/challenge/standings" className="pubhome-inline-link">{place}</Link><br /></>}
        {me.wins} {me.wins === 1 ? 'win' : 'wins'}, {me.daysPlayed} {me.daysPlayed === 1 ? 'day' : 'days'} played
      </p>
      <p className="surv-fine">{ONLY_HERE}</p>
      {me.whyNot ? <p className="surv-fine">{whyWords(me.whyNot)}</p>
        : place === null && me.score > 0 && run.state !== 'final' ? <p className="surv-fine">Your place shows within about 10 minutes.</p> : null}
    </section>
  );
}

function Today({ t }: { t: NonNullable<ChallengeMine['today']> }) {
  const played = t.games.filter((g) => g.counted).length; const left = Math.max(0, t.limit - played);
  const toPlay = t.games.filter((g) => g.status === 'open' || g.status === 'later').length;
  const line = t.limit === 0 ? 'No games are open today.'
    : left === 0 ? `You’ve played all ${t.limit} that count today.`
      : toPlay === 0 ? 'Nothing left to play today.'
        : `${played === 0 ? 'Play' : 'You can play'} ${played === 0 ? `up to ${t.limit}` : `${left} more`} today${t.limit < 3 ? `. Only ${t.limit} ${t.limit === 1 ? 'is' : 'are'} open to everyone` : ''}.`;
  return (
    <section className="pubhome-section" aria-labelledby="chal-today">
      <div className="chal-head"><h2 id="chal-today" className="pubhome-section-title">Today</h2><p>{points(t.points)}</p></div>
      <p className="chal-line">{line}{!t.counts && ' You’ve already played 5 days this week, so today’s points don’t add to your total. Wins and days played still break ties.'}</p>
      <ul className="surv-rows">{t.games.map((g) => <GameRow key={g.game} g={g} />)}</ul>
    </section>
  );
}

function GameRow({ g }: { g: ChallengeTodayGame }) {
  const open = g.status === 'open';
  const words = g.status === 'played' ? resultWords(g) : open ? `1 point for playing. ${WIN_WORDS[g.game]}` : g.status === 'later' ? `Opens at ${etTime(g.opensAt!)} ET.`
    : g.status === 'full' ? 'You’ve played the games that count today.' : 'Closed for today.';
  return (
    <li className={g.status === 'closed' || g.status === 'full' || (g.status === 'played' && !g.counted) ? 'chal-dim' : undefined}>
      <span><b>{g.status === 'played' ? <Link href={gameHref(g)}>{GAME[g.game]}</Link> : GAME[g.game]}</b><span>{words}</span></span>
      {open ? <Link href={gameHref(g)} className="pubhome-btn-primary" aria-label={`Play ${GAME[g.game]}`}>Play</Link>
        : g.status === 'played' && g.counted ? <span className="chal-got"><b>{g.play + g.won}</b>{g.win === 'pending' && !!g.worth && <small>{`up to ${g.worth} more`}</small>}</span> : null}
    </li>
  );
}

function ThisWeek({ me, run, today }: { me: ChallengeMine; run: ChallengeRun; today: string | null }) {
  const w = me.weeks.find((x) => x.n === run.week); if (!w) return null;
  const by = new Map(w.days.map((d) => [d.date, d]));
  return (
    <section className="pubhome-section" aria-labelledby="chal-week">
      <div className="chal-head"><h2 id="chal-week" className="pubhome-section-title">This week</h2><p>{points(w.points)}</p></div>
      <p className="chal-line">{w.daysPlayed >= 5 ? 'Your first 5 days are in. Those are the ones that count.' : `The first 5 days you play count. You’ve played ${w.daysPlayed}.`}</p>
      <ol className="chal-days">
        {Array.from({ length: 7 }, (_, i) => addDays(w.startsOn, i)).map((date) => {
          const d = by.get(date);
          return (
            <li key={date} className={`${d ? (d.counted ? 'on' : 'extra') : ''}${date === today ? ' today' : ''}`}>
              <span aria-hidden="true">{weekday(date)}</span>
              <b><span className="sr-only">{weekday(date, 'long')}: </span>{d ? d.points : <span aria-label="not played">–</span>}</b>
              {d && !d.counted && <small>extra</small>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Weeks({ me, run }: { me: ChallengeMine; run: ChallengeRun }) {
  const now = run.state === 'on' ? run.week! : 5; const scored = me.weeks.filter((w) => w.points > 0).length;
  return (
    <section className="pubhome-section" aria-labelledby="chal-weeks">
      <h2 id="chal-weeks" className="pubhome-section-title">All four weeks</h2>
      <p className="chal-line">Your best 3 weeks make your total.</p>
      <ul className="surv-rows">
        {me.weeks.map((w) => (
          <li key={w.n} className={w.n > now || (!w.counted && w.points > 0) ? 'chal-dim' : undefined}>
            <span><b>Week {w.n}</b><span>{w.n > now ? `Starts ${monthDay(w.startsOn)}` : `${dates(w)}. ${w.daysPlayed} ${w.daysPlayed === 1 ? 'day' : 'days'} played.${scored === 4 && !w.counted ? ' Your lowest week, so it isn’t counted.' : ''}`}</span></span>
            {w.n <= now && <span className="chal-got"><b>{w.points}</b></span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Badge({ me, over }: { me: ChallengeMine; over: boolean }) {
  if (over && !me.hasBadge) return null;
  return (
    <section className="pubhome-section" aria-labelledby="chal-badge">
      <h2 id="chal-badge" className="pubhome-section-title">The badge</h2>
      <p className="chal-line">{me.hasBadge ? 'You earned the Founding Fan Challenge badge. It’s beside your name.'
        : `Play 5 days a week in at least 3 weeks to earn the Founding Fan Challenge badge. You have ${me.badgeWeeks} of 3 weeks.`}</p>
    </section>
  );
}

function ordinal(n: number): string {
  const t = n % 100; const e = t >= 11 && t <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n.toLocaleString('en-US')}${e}`;
}
