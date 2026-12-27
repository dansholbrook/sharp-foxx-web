'use client';

// THE PLAY PAGE (2026-12-27) -- /play, one menu link in place of Contests and Arena.
// Open to signed-out visitors and to fans. /arena and /contests still work for old
// links and notifications; they are just not in the menu any more.
//
// WHAT IT SHOWS, IN ORDER, AND WHAT EACH PART READS (home/home-data.ts):
//   Tonight             Square Bingo (up to 3 real games and "Get my free card") with
//                       Pick'em beside it. GET /events?bingo=open, GET /arena/open-today
//   More to play today  Beat the Oracle, Score Squares, Who Wins?, Nightly Draw, from
//                       the open-today flags
//   Nothing open        when both reads answered and nothing is open: says when play
//                       next opens
// A game that isn't open is hidden, and so is a section left with nothing in it. When
// a read is missing (not deployed yet) or fails, what it would have shown is hidden:
// never a guess. Both reads are NOT DEPLOYED YET (home page API spec, approved
// 2026-12-27); until they are, this page says only that today's games can't be shown.
//
// THE BINGO RULES ARE THE HOME PAGE'S (pickBingoDay, dayWord, bingoWhen), not a copy:
// college games first, NBA only on a day with no college game left, and today /
// tonight / a weekday by the first game's start. Copy rule until the API pays points
// for bingo: never say a win pays points.
//
// Buttons: play/play-links.ts. Signed out, sign-up and then on to the game; signed in,
// straight to it. On localhost, ?mock=<scenario> shows every state (home/home-mock.ts).

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { etDateKey, EventListItem, OpenToday, teamLabel } from '../api';
import { useAuth } from '../auth-context';
import { useSignupEnabled } from '../signup-status';
import { BingoDay, bingoWhen, dayWord, homeSource, pickBingoDay } from '../home/home-data';
import { bingoCardPath, GameKey, gamePath, playHref } from './play-links';

const BINGO_GAMES = 3;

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

// ---- tonight: bingo + Pick'em ------------------------------------------------------
// Bingo leads: a white panel like the home page's sample card, with the page's one
// filled button. A small BINGO grid sits beside the text on desktop (decoration only,
// hidden from screen readers and hidden on phones). Pick'em stays dark with an
// outlined button, so the eye goes to bingo first.
const MINI_LETTERS = ['B', 'I', 'N', 'G', 'O'];
function MiniCard() {
  return (
    <div className="play-mini" aria-hidden="true">
      {MINI_LETTERS.map((l) => <span key={l} className="play-mini-letter">{l}</span>)}
      {Array.from({ length: 25 }, (_, i) => (
        <span key={i} className={`play-mini-cell${i === 12 ? ' is-free' : ''}`}>{i === 12 ? 'FREE' : ''}</span>
      ))}
    </div>
  );
}

function BingoPanel({ day, now, href }: { day: BingoDay; now: Date; href: (path: string) => string }) {
  const first = day.games[0];
  const word = dayWord(first, day.day, now);
  const shown = day.games.slice(0, BINGO_GAMES);
  const more = day.games.length - shown.length;
  return (
    <article className="play-panel play-panel--bingo" aria-labelledby="play-bingo">
      <div className="play-bingo-body">
        <div className="play-bingo-copy">
          <h3 id="play-bingo" className="play-panel-name">Bingo</h3>
          <p className="play-panel-how">
            A free card for {possessive(word)} {day.league === 'nba' ? 'NBA' : 'college'} games. Hit five in a row and you&rsquo;ve got bingo.
          </p>
        </div>
        <MiniCard />
      </div>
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
      <div className="play-panel-cta">
        <Link href={href(bingoCardPath(first.id))} className="pubhome-btn-primary-lg" aria-label={`Get my free card for ${matchup(first)}`}>
          Get my free card
        </Link>
      </div>
    </article>
  );
}

function PickemPanel({ href }: { href: string }) {
  return (
    <article className="play-panel play-panel--pickem" aria-labelledby="play-pickem">
      <h3 id="play-pickem" className="play-panel-name">Pick&rsquo;em</h3>
      <p className="play-panel-how">Pick the winner of every game tonight. A new slate opens each day at noon ET.</p>
      <div className="play-panel-cta">
        <Link href={href} className="pubhome-btn-ghost play-btn-outline">Make my picks</Link>
      </div>
    </article>
  );
}

function Tonight({ day, open, now, href }: {
  day: BingoDay | null; open: OpenToday | null; now: Date; href: (path: string) => string;
}) {
  const pickem = open?.pickem === true;
  if (!day && !pickem) return null;
  const today = etDateKey(now.toISOString());
  // The heading follows the bingo day when bingo is today, or when it is a later day
  // and Pick'em (always tonight) isn't open; otherwise it is tonight.
  const title = day && (day.day === today || !pickem) ? dayWord(day.games[0], day.day, now) : 'Tonight';
  return (
    <section className="pubhome-section" aria-labelledby="play-tonight">
      <div className="pubhome-section-head">
        <h2 id="play-tonight" className="pubhome-section-title">{title}</h2>
      </div>
      <div className={`play-tonight${day && pickem ? '' : ' play-tonight--one'}`}>
        {day && <BingoPanel day={day} now={now} href={href} />}
        {pickem && open && <PickemPanel href={href(gamePath('pickem', open))} />}
      </div>
    </section>
  );
}

// ---- more to play today --------------------------------------------------------------
const MORE: ReadonlyArray<{ key: GameKey; name: string; how: string; cta: string }> = [
  { key: 'oracle', name: 'Beat the Oracle', how: 'The Oracle picks one game a day. Agree or disagree, and see who was right.', cta: 'See today’s pick' },
  { key: 'squares', name: 'Score Squares', how: 'Claim a square on tonight’s game for 25 points. New fans start with 1,000.', cta: 'Pick my square' },
  { key: 'predictions', name: 'Who Wins?', how: 'Pick who wins tonight’s games.', cta: 'Make a pick' },
  { key: 'bingo', name: 'Nightly Draw', how: 'A free card for tonight’s draw.', cta: 'Get tonight’s card' },
];

function MoreToPlay({ open, href }: { open: OpenToday; href: (path: string) => string }) {
  const games = MORE.filter((g) => open[g.key as keyof OpenToday] === true);
  if (games.length === 0) return null;
  return (
    <section className="pubhome-section" aria-labelledby="play-more">
      <div className="pubhome-section-head">
        <h2 id="play-more" className="pubhome-section-title">More to play today</h2>
      </div>
      <ul className="pubhome-play-grid play-more-grid">
        {games.map((g) => (
          <li key={g.key} className="pubhome-play-item">
            <h3 className="pubhome-play-name">{g.name}</h3>
            <p className="pubhome-play-how">{g.how}</p>
            <Link href={href(gamePath(g.key, open))} className="pubhome-inline-link pubhome-play-cta">
              {g.cta} <span aria-hidden="true">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---- nothing open ---------------------------------------------------------------------
// Only when BOTH reads answered: no bingo card open in the next week and every flag
// false. The one fixed time known is the nightly Pick'em opener, at noon ET on game days.
function NothingOpen() {
  return (
    <section className="pubhome-section play-closed" aria-labelledby="play-closed">
      <h2 id="play-closed" className="play-closed-title">Nothing is open to play right now.</h2>
      <p className="pubhome-muted play-closed-text">
        Pick&rsquo;em opens at noon ET on game days, and bingo cards open before each game. Check back then.
      </p>
      <Link href="/games" className="pubhome-section-link">See today&rsquo;s scores <span aria-hidden="true">→</span></Link>
    </section>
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
  const signupOpen = useSignupEnabled();
  const [now] = useState(() => new Date());
  const { bingo, open } = usePlayData(now);
  const href = (path: string) => playHref(path, !!token, signupOpen);

  const day = bingo.state === 'ok' ? bingo.value : null;
  const flags = open.state === 'ok' ? open.value : null;
  const loading = bingo.state === 'loading' || open.state === 'loading';
  const anyFlag = flags !== null && (flags.pickem || flags.oracle || flags.squares || flags.predictions || flags.bingo);
  const showsSomething = day !== null || anyFlag;
  const allClosed = bingo.state === 'ok' && open.state === 'ok' && !showsSomething;

  return (
    <div className="pubhome play">
      <main className="pubhome-main">
        <header className="play-head">
          <h1 className="play-title">Play</h1>
          <p className="pubhome-hero-sub">Free games on today&rsquo;s college and pro games. You must be 18 or older.</p>
        </header>
        <Tonight day={day} open={flags} now={now} href={href} />
        {flags && <MoreToPlay open={flags} href={href} />}
        {allClosed && <NothingOpen />}
        {!showsSomething && !allClosed && <CantShow loading={loading} />}
      </main>
    </div>
  );
}
