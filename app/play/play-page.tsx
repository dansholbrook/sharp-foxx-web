'use client';

// THE PLAY PAGE (2026-12-27) -- /play, one menu link in place of Contests and Arena.
// Open to signed-out visitors and to fans. /arena and /contests still work for old
// links and notifications; they are just not in the menu any more.
//
// WHAT IT SHOWS, IN ORDER (redesigned 2026-12-28):
//   "Six games to play."  and the line on what is free and what costs points. The
//                         number is the games the page shows (2026-12-29): the bingo
//                         card plus the game cards that are not hidden. "Games to
//                         play." alone until both reads are in.
//   Today's games         signed in only: the fan's checklist (today-checklist.tsx).
//   Bingo                 the big white card: the 5x5 grid, how it works, its points
//                         (open-today's squareBingo), up to 3 real games and "Get my
//                         free card". GET /events?bingo=open via home-data.ts.
//   The five game cards   Who Wins? and Score Squares, then Pick'em, Nightly Draw and
//                         Beat the Oracle (play-cards.tsx), from GET /arena/open-today's
//                         `games`: open, closed (faded, with the real next-open time or
//                         "Check back soon"), or hidden when broken.
// When a read is missing or fails, what it would have shown is hidden and the page
// says today's games can't be shown: never a guess.
//
// THE BINGO RULES ARE THE HOME PAGE'S (pickBingoDay, dayWord, bingoWhen), not a copy:
// college games first, NBA only on a day with no college game left, and today /
// tonight / a weekday by the first game's start.
//
// Buttons: play/play-links.ts. Signed out, sign-up and then on to the game; signed in,
// straight to it. On localhost, ?mock=<scenario> shows every state (home/home-mock.ts).

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { EventListItem, OpenToday, teamLabel } from '../api';
import { useAuth } from '../auth-context';
import { BingoDay, bingoWhen, dayWord, homeSource, pickBingoDay } from '../home/home-data';
import { bingoCardPath, playHref } from './play-links';
import { BingoGrid, GameGrid, gameCards } from './play-cards';
import { TodayChecklist, useTodayChecklist } from './today-checklist';

const BINGO_GAMES = 3;

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
// "Six games to play." for the games actually on the page; "One game to play." for one.
export function playTitle(count: number | null): string {
  if (count === null) return 'Games to play.';
  const word = NUMBER_WORDS[count] ?? String(count);
  return `${word} game${count === 1 ? '' : 's'} to play.`;
}

type Load<T> = { state: 'loading' } | { state: 'error' } | { state: 'missing' } | { state: 'ok'; value: T };

function logDev(what: string, err: unknown) {
  if (process.env.NODE_ENV !== 'production') console.error(`play: ${what}`, err);
}

function usePlayData(now: Date) {
  const [bingo, setBingo] = useState<Load<BingoDay | null>>({ state: 'loading' });
  const [open, setOpen] = useState<Load<OpenToday>>({ state: 'loading' });
  useEffect(() => {
    let live = true;
    homeSource().then((src) => {
      src.bingoGames(now)
        .then((r) => { if (live) setBingo(r.kind === 'missing' ? { state: 'missing' } : { state: 'ok', value: pickBingoDay(r.items, now) }); })
        .catch((err) => { logDev('bingo games failed to load', err); if (live) setBingo({ state: 'error' }); });
      src.openToday()
        .then((r) => { if (live) setOpen(r.kind === 'missing' ? { state: 'missing' } : { state: 'ok', value: r.open }); })
        .catch((err) => { logDev('open today failed to load', err); if (live) setOpen({ state: 'error' }); });
    });
    return () => { live = false; };
  }, [now]);
  return { bingo, open };
}

function possessive(word: string): string {
  return word === 'Today' || word === 'Tonight' ? `${word.toLowerCase()}’s` : `${word}’s`;
}

function matchup(e: EventListItem): string {
  return `${teamLabel(e.awayInstitution, e.awayTeam) || 'Away team'} ${e.neutralSite ? 'vs' : 'at'} ${teamLabel(e.homeInstitution, e.homeTeam) || 'Home team'}`;
}

// ---- bingo: the big white card ----------------------------------------------------
// Full width: the 5x5 grid on the left, the words, up to three games and the one
// filled button on the right. The grid drops below 640px.
function BingoCard({ day, now, href, points }: {
  day: BingoDay | null; now: Date; href: (path: string) => string;
  points: { winPoints: number; dailyPaidCards: number } | null;
}) {
  const cost = points && points.winPoints > 0
    ? `Free. ${points.winPoints.toLocaleString('en-US')} points for a winning card, up to ${points.dailyPaidCards} a day.`
    : 'Free.';
  if (!day) {
    return (
      <article className="pbingo pbingo--closed" aria-labelledby="play-bingo">
        <BingoGrid />
        <div className="pbingo-copy">
          <h2 id="play-bingo" className="pbingo-name">Bingo</h2>
          <p className="pbingo-how">A card of 24 things that can happen in one basketball game. Hit five in a row and you&rsquo;ve got bingo.</p>
          <p className="pbingo-cost">{cost}</p>
          <p className="pgame-closed"><span className="pgame-closed-label">No bingo games this week.</span> Check back soon.</p>
        </div>
      </article>
    );
  }
  const first = day.games[0];
  const word = dayWord(first, day.day, now);
  const shown = day.games.slice(0, BINGO_GAMES);
  const more = day.games.length - shown.length;
  return (
    <article className="pbingo" aria-labelledby="play-bingo">
      <BingoGrid />
      <div className="pbingo-copy">
        <h2 id="play-bingo" className="pbingo-name">Bingo</h2>
        <p className="pbingo-how">
          A card for {possessive(word)} {day.league === 'nba' ? 'NBA' : 'college'} games. Hit five in a row and you&rsquo;ve got bingo.
        </p>
        <p className="pbingo-cost">{cost} <span className="pgame-closes">Cards close at tip-off.</span></p>
        <ul className="play-bingo-list">
          {shown.map((e) => {
            const name = matchup(e);
            return (
              <li key={e.id}>
                <Link href={href(bingoCardPath(e.id))} className="play-bingo-game" aria-label={`Get my card for ${name}, ${bingoWhen(e, now)}`}>
                  <span className="play-bingo-name">{name}</span>
                  <span className="play-bingo-when">{bingoWhen(e, now)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        {more > 0 && (
          <Link href="/games?sport=basketball" className="play-bingo-more">
            {more} more bingo game{more === 1 ? '' : 's'} <span aria-hidden="true">→</span>
          </Link>
        )}
        <div className="pbingo-cta">
          <Link href={href(bingoCardPath(first.id))} className="pubhome-btn-primary-lg" aria-label={`Get my free card for ${matchup(first)}`}>
            Get my free card
          </Link>
        </div>
      </div>
    </article>
  );
}

function CantShow({ loading }: { loading: boolean }) {
  return (
    <section className="pubhome-section">
      {loading
        ? <p className="pubhome-muted" aria-live="polite">Loading today&rsquo;s games…</p>
        : (
          <p className="pubhome-muted">
            Today&rsquo;s games can&rsquo;t be shown right now. <Link href="/games" className="pubhome-inline-link">See today&rsquo;s scores</Link>.
          </p>
        )}
    </section>
  );
}

export function PlayPage() {
  const { token } = useAuth();
  const [now] = useState(() => new Date());
  const { bingo, open } = usePlayData(now);
  const checklist = useTodayChecklist(token);
  const href = (path: string) => playHref(path, !!token);

  const day = bingo.state === 'ok' ? bingo.value : null;
  const flags = open.state === 'ok' ? open.value : null;
  const loading = bingo.state === 'loading' || open.state === 'loading';
  // What the page shows: the bingo card (whenever its read worked) and every game card.
  const shown = loading ? null : (bingo.state === 'ok' ? 1 : 0) + (flags ? gameCards(flags, now).length : 0);

  return (
    <div className="pubhome play">
      <main className="pubhome-main">
        <header className="play-head">
          <h1 className="play-title">{playTitle(shown)}</h1>
          <p className="pubhome-hero-sub">
            Start with bingo. It&rsquo;s free. New fans get 1,000 points for the games that cost points. Points have no cash value. 18 or older.
          </p>
        </header>
        <TodayChecklist list={checklist} />
        {bingo.state === 'ok' && (
          <section className="pubhome-section" aria-label="Bingo">
            <BingoCard day={day} now={now} href={href} points={flags?.squareBingo ?? null} />
          </section>
        )}
        {flags && (
          <section className="pubhome-section" aria-label="More games">
            <GameGrid open={flags} now={now} href={href} headingLevel={2} />
          </section>
        )}
        {(!flags || bingo.state !== 'ok') && (loading || bingo.state === 'error' || bingo.state === 'missing' || open.state === 'error' || open.state === 'missing') && (
          <CantShow loading={loading} />
        )}
      </main>
    </div>
  );
}
