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
//   Play now              2026-12-30: the bingo card and the five game cards (play-cards.tsx),
//                         open ones first; a closed card stays bright, says when it opens
//                         (open-today's nextOpensAt, a week ahead) and links its explainer.
//                         Call Your Shot (2026-12-31, shot-card.tsx) sits with them while the API
//                         sends `callYourShot`, with the fan's shots left today.
//   Coming next           the games built but not running by themselves (coming-next.tsx):
//                         a picture and one line each, no button, no date.
// When a read is missing or fails, what it would have shown is hidden and the page
// says today's games can't be shown: never a guess.
//
// CARDS THE FAN HOLDS (2026-12-30): signed in, the bingo games carry the fan's chips
// (include=chips). A game they hold a card for says "Card in" and goes after the games they
// can still get one for; the button is for the next game they hold no card on (the home
// hero's rule, nextBingoGame). Holding all of them: "See my card" for the first.
//
// THE BINGO RULES ARE THE HOME PAGE'S (pickBingoDay, dayWord, bingoWhen), not a copy:
// college games first, NBA only on a day with no college game left, and today /
// tonight / a weekday by the first game's start. NFL games have their own list under the
// basketball one (BingoDay.others), as do NHL games, and the button goes to them only after every basketball
// game in the list is carded.
//
// Buttons: play/play-links.ts. Signed out, sign-up and then on to the game; signed in,
// straight to it. On localhost, ?mock=<scenario> shows every state (home/home-mock.ts).

import { Fragment, useEffect, useState } from 'react';
import Link from 'next/link';
import { EventListItem, OpenToday, teamLabel } from '../api';
import { useAuth } from '../auth-context';
import { BingoDay, bingoDayGames, BingoSport, bingoSportOf, bingoWhen, dayWord, homeSource, pickBingoDay } from '../home/home-data';
import { startWord } from '../start-words';
import { useTipClock } from './cards-open';
import { bingoCardPath, playHref } from './play-links';
import { BingoGrid, GameGrid } from './play-cards';
import { TodayChecklist, useTodayChecklist } from './today-checklist';
import { ShotCard } from './shot-card';
import { PartyBand } from '../party/party-band';
import { SurvivorCard } from '../survivor/survivor-card';
import { ChallengeCard } from '../challenge/challenge-card';
import { PlayoffBracketCard } from '../bracket/bracket-promo';
import { sixTiles } from './six-games';
import { COMING, ComingArt, ComingNextGrid } from './coming-next';
import { etDateTime, getMyShots, MyShots } from '../api';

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

function usePlayData(now: Date, token: string | null) {
  const [bingo, setBingo] = useState<Load<BingoDay | null>>({ state: 'loading' });
  const [open, setOpen] = useState<Load<OpenToday>>({ state: 'loading' });
  useEffect(() => {
    let live = true;
    homeSource().then((src) => {
      src.bingoGames(now, token)
        .then((r) => { if (live) setBingo(r.kind === 'missing' ? { state: 'missing' } : { state: 'ok', value: pickBingoDay(r.items, now) }); })
        .catch((err) => { logDev('bingo games failed to load', err); if (live) setBingo({ state: 'error' }); });
      src.openToday()
        .then((r) => { if (live) setOpen(r.kind === 'missing' ? { state: 'missing' } : { state: 'ok', value: r.open }); })
        .catch((err) => { logDev('open today failed to load', err); if (live) setOpen({ state: 'error' }); });
    });
    return () => { live = false; };
  }, [now, token]);
  return { bingo, open };
}

function possessive(word: string): string {
  return word === 'Today' || word === 'Tonight' ? `${word.toLowerCase()}’s` : `${word}’s`;
}

function matchup(e: EventListItem): string {
  return `${e.gameLabel ? `${e.gameLabel.word}: ` : ''}${teamLabel(e.awayInstitution, e.awayTeam) || 'Away team'} ${e.neutralSite ? 'vs' : 'at'} ${teamLabel(e.homeInstitution, e.homeTeam) || 'Home team'}`;
}

const holds = (e: EventListItem) => (e as EventListItem & { chips?: { bingo?: { state?: string } | null } | null }).chips?.bingo?.state === 'in';
// The next game the fan holds no card on: the home hero's rule (games in start order).
export function nextBingoGame(day: BingoDay | null): EventListItem | null {
  return bingoDayGames(day).find((g) => !holds(g)) ?? null;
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
          <p className="pgame-closed"><span className="pgame-closed-label">No bingo games on the schedule this week.</span></p>
          <Link href="/play/game/bingo" className="pgame-how-link">How it works <span aria-hidden="true">→</span></Link>
        </div>
      </article>
    );
  }
  const first = day.games[0];
  const word = dayWord(first, day.day, now);
  // Games the fan can still get a card for first, then the ones they hold ("Card in").
  const next = nextBingoGame(day);
  const target = next ?? first;
  const joined = (xs: string[], word: string, comma = '') => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')}${comma} ${word} ${xs[xs.length - 1]}`);
  const words = joined([day.league === 'cbb' ? 'college' : day.league.toUpperCase(), ...day.others.filter((o) => o.day === day.day).map((o) => o.name)], 'and');
  const closes = joined([startWord(first.sport), ...day.others.map((o) => `${startWord(o.sport)} for the ${o.name}`)], 'or', ',');
  const list = (all: EventListItem[], sport: BingoSport) => {
    const shown = [...all.filter((g) => !holds(g)), ...all.filter(holds)].slice(0, BINGO_GAMES);
    const more = all.length - shown.length;
    return (
      <>
        <ul className="play-bingo-list">
          {shown.map((e) => {
            const name = matchup(e);
            const held = holds(e);
            return (
              <li key={e.id}>
                <Link href={href(bingoCardPath(e.id))} className={`play-bingo-game${held ? ' play-bingo-game--held' : ''}`}
                  aria-label={`${held ? 'See my card for' : 'Get my card for'} ${name}, ${bingoWhen(e, now)}`}>
                  <span className="play-bingo-name">{name}</span>
                  <span className="play-bingo-when">
                    {held && <span className="play-bingo-held">Card in</span>}
                    {bingoWhen(e, now)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        {more > 0 && (
          <Link href={`/games?sport=${sport}`} className="play-bingo-more">
            {more} more bingo game{more === 1 ? '' : 's'} <span aria-hidden="true">→</span>
          </Link>
        )}
      </>
    );
  };
  return (
    <article className="pbingo" aria-labelledby="play-bingo">
      <BingoGrid />
      <div className="pbingo-copy">
        <h2 id="play-bingo" className="pbingo-name">Bingo</h2>
        <p className="pbingo-how">
          A card for one of {possessive(word)} {words} games. Each square is something that could happen in it. Hit five in a row and you&rsquo;ve got bingo.
        </p>
        <p className="pbingo-cost">{cost} <span className="pgame-closes">Cards close at {closes}.</span></p>
        {list(day.games, bingoSportOf(day.league))}
        {day.others.map((o) => (
          <Fragment key={o.league}>
            <p className="play-bingo-sub">{o.name}</p>
            {list(o.games, o.sport)}
          </Fragment>
        ))}
        <div className="pbingo-cta">
          {next
            ? <Link href={href(`${bingoCardPath(next.id)}?deal=1`)} className="pubhome-btn-primary-lg" aria-label={`Get my free card for ${matchup(next)}`}>Get my free card</Link>
            : <Link href={href(bingoCardPath(target.id))} className="pubhome-btn-ghost" aria-label={`See my card for ${matchup(target)}`}>See my card</Link>}
        </div>
        <div className="pbingo-for">
          <p className="pubhome-hero-fine">{next ? 'For' : 'Your card for'} {matchup(target)}, {bingoWhen(target, now)}.</p>
        </div>
      </div>
    </article>
  );
}

// BUREAU CLASH, while a week is live (open-today's clashWeek): joining a bureau is open, so it
// sits in "Play now" with the other open games; between weeks it is a "Coming next" card.
function ClashCard({ endsAt, href }: { endsAt: string; href: (path: string) => string }) {
  // A week ends at an ET midnight: say "Sunday at midnight ET", not "Monday 12:00 AM ET".
  const midnight = Number(etDateTime(endsAt, { hour: 'numeric', hourCycle: 'h23' } as Intl.DateTimeFormatOptions)) % 24 === 0 && new Date(endsAt).getUTCMinutes() === 0;
  const ends = midnight
    ? `${etDateTime(new Date(new Date(endsAt).getTime() - 60_000).toISOString(), { weekday: 'long' })} at midnight ET`
    : etDateTime(endsAt, { weekday: 'long', hour: 'numeric', minute: '2-digit', zone: true });
  return (
    <article className="pgame" aria-labelledby="pgame-clash">
      <div className="pgame-art"><ComingArt k="clash" /></div>
      <div className="pgame-body">
        <h3 id="pgame-clash" className="pgame-name">Bureau Clash</h3>
        <p className="pgame-how">{COMING.find((c) => c.key === 'clash')!.how}</p>
        <p className="pgame-cost">Free to join. <span className="pgame-closes">This week ends {ends}.</span></p>
        <div className="pgame-foot">
          <Link href={href('/arena/clash')} className="pubhome-btn-ghost pgame-btn">Join a bureau</Link>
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
  const [now, setNow] = useState(() => new Date());
  const { bingo, open } = usePlayData(now, token);
  // At the next bingo game's tip the reads run again (play/cards-open.ts).
  useTipClock(now, setNow, bingo.state === 'ok' ? bingoDayGames(bingo.value).map((g) => g.scheduledAt) : []);
  const checklist = useTodayChecklist(token);
  const href = (path: string) => playHref(path, !!token);

  const day = bingo.state === 'ok' ? bingo.value : null;
  const flags = open.state === 'ok' ? open.value : null;
  // Shots left today: read only for a signed-in fan, and only while the game is on.
  const shotsOn = !!flags?.callYourShot;
  const [myShots, setMyShots] = useState<MyShots | null>(null);
  useEffect(() => {
    if (!token || !shotsOn) { setMyShots(null); return; }
    let live = true;
    getMyShots(token).then((m) => { if (live) setMyShots(m); }).catch((err) => logDev('shots left failed to load', err));
    return () => { live = false; };
  }, [token, shotsOn]);
  const loading = bingo.state === 'loading' || open.state === 'loading';
  // What the page shows: the bingo card (whenever its read worked) and every game card.
  // The same list home's tiles come from, so the two pages always give the same number.
  const shown = loading ? null : sixTiles({ open: flags, day, bingoKnown: bingo.state === 'ok', now, signedIn: !!token }).length;

  return (
    <div className="pubhome play">
      <main className="pubhome-main">
        <header className="play-head">
          <h1 className="play-title">{playTitle(shown)}</h1>
          <p className="pubhome-hero-sub">
            Start with bingo. It&rsquo;s free. New fans get 1,000 points for the games that cost points. Points have no cash value. 18 or older.
          </p>
        </header>
        {flags?.challenge && <ChallengeCard promo={flags.challenge} />}
        <TodayChecklist list={checklist} open={flags} bingoNext={nextBingoGame(day)?.id ?? null} />
        {/* PLAY NOW (2026-12-30): the six games that run themselves, open ones first.
            Bingo's big card leads while it has games; with none it follows the others. */}
        <section className="pubhome-section play-now" aria-labelledby="play-now">
          <h2 id="play-now" className="pubhome-section-title">Play now</h2>
          {bingo.state === 'ok' && day && <BingoCard day={day} now={now} href={href} points={flags?.squareBingo ?? null} />}
          {flags && (
            <div className="play-now-grid">
              <GameGrid open={flags} now={now} href={href} headingLevel={3}
                openExtra={[
                  ...(flags.callYourShot ? [<ShotCard key="shot" promo={flags.callYourShot} mine={myShots} />] : []),
                  ...(flags.playoffBracket ? [<PlayoffBracketCard key="bracket" promo={flags.playoffBracket} />] : []),
                  ...(flags.survivor ? [<SurvivorCard key="survivor" promo={flags.survivor} />] : []),
                  ...(flags.clashWeek ? [<ClashCard key="clash" endsAt={flags.clashWeek.endsAt} href={href} />] : []),
                ]} />
            </div>
          )}
          {bingo.state === 'ok' && !day && <div className="play-now-grid"><BingoCard day={null} now={now} href={href} points={flags?.squareBingo ?? null} /></div>}
        </section>
        <PartyBand signedIn={!!token} />
        {/* COMING NEXT: built, not yet running by themselves. No button, no date. */}
        <section className="pubhome-section play-coming" aria-labelledby="play-coming">
          <h2 id="play-coming" className="pubhome-section-title">Coming next</h2>
          <ComingNextGrid exclude={[...(flags?.clashWeek ? ['clash' as const] : []), ...(flags?.survivor ? ['survivor' as const] : []), ...(flags?.playoffBracket ? ['brackets' as const] : [])]} />
        </section>
        {(!flags || bingo.state !== 'ok') && (loading || bingo.state === 'error' || bingo.state === 'missing' || open.state === 'error' || open.state === 'missing') && (
          <CantShow loading={loading} />
        )}
      </main>
    </div>
  );
}
