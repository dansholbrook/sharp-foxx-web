'use client';

// "PLAY THIS GAME" (2026-12-29) -- the game page's one place to play this matchup, near
// the top, under the score. Everything it offers comes from GET /events/:id/play
// (api.ts getEventPlay) and the other games from GET /arena/open-today: nothing guessed.
//
// BEFORE TIP-OFF, in this order:
//   Bingo         the white card (the Play page's .pbingo, its grid): "Get my free card"
//                 while the API says this game deals one. A fan who holds one sees
//                 "Your card is in." and "See my card" instead.
//   Who wins?     this game's open Who Wins? question: the two sides and the confirm
//                 button that spends its stake -- the shared pick (play/who-wins-pick.tsx,
//                 the same one "Your card is in" uses). Already picked: the pick, not the
//                 question. No question on this game: no box.
//   Score Squares only when this game has an open board: its price and "Pick my square";
//                 a fan holding squares sees how many and "See my squares".
//   More to play today  the other games open now (the Play page's rows), less Who Wins?
//                 and Score Squares when shown above, and less what the fan already
//                 played today. Nothing left: not shown.
// ONCE THE GAME STARTS nothing closed is offered: the block keeps only what the API still
// says is open on this game (a college halftime bingo card) and a fan's own card or pick;
// with none of those it is gone, and the rest of the page is as it was.
//
// SIGNED OUT, all of it shows, and every button goes to sign-up and then back here
// (playHref -> /join?next=/games/<id>; the card button straight on to the card).
// A failed read shows nothing (the page's own Bingo and Who Wins? entries below stay).
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { etDateTime, EventPlay, getEventPlay, getOpenToday, OpenToday } from '../../api';
import { startWord } from '../../start-words';
import { YourPlays } from './your-plays';
import { BingoGrid, gameCards, KeepPlayingRow } from '../../play/play-cards';
import { bingoCardHref, bingoCardPath, playHref } from '../../play/play-links';
import { playedToday, useTodayChecklist } from '../../play/today-checklist';
import { WhoWinsPick, WhoWinsPicked } from '../../play/who-wins-pick';

const pts = (n: number) => n.toLocaleString('en-US');
// "Sat, Jan 2 at 6:05 AM ET": when a game that is not open yet will be.
// Midnight ET is the day itself: "Fri, Jan 1", not "Fri, Jan 1 at 12:00 AM ET".
const opensWords = (iso: string) => {
  const day = etDateTime(iso, { weekday: 'short', month: 'short', day: 'numeric' });
  const time = etDateTime(iso, { hour: 'numeric', minute: '2-digit', zone: true });
  return time.startsWith('12:00 AM') ? day : `${day} at ${time}`;
};

export function PlayThisGame({ token, eventId, away, home, sport, onRead, onPicked, finalGame, pastStart = false }: {
  token: string | null; eventId: string; away: string; home: string; sport: string;
  // The start time has passed by the page's clock (2026-12-30). The block reads again when this
  // turns true, so a page opened before the tip stops offering a pre-game card at the tip and
  // shows "Your plays" instead, as during a live game.
  pastStart?: boolean;
  finalGame?: boolean;   // the game is final: How you did shows the fan's plays
  // Told whether the block is on screen and what it shows, so the page can leave out its
  // own Bingo and Who Wins? entries rather than offer them twice.
  onRead?: (shown: { bingo: boolean; whoWins: boolean; questionId: string | null } | null) => void;
  onPicked?: (p: WhoWinsPicked) => void;
}) {
  const [play, setPlay] = useState<EventPlay | null>(null);
  const [open, setOpen] = useState<OpenToday | null>(null);
  const [now] = useState(() => new Date());
  // Signed in: what the fan already played today, to leave out of "More to play today".
  const checklist = useTodayChecklist(token);

  useEffect(() => {
    let live = true;
    getEventPlay(token, eventId)
      .then((r) => { if (live) setPlay(r); })
      .catch((err) => {
        if (process.env.NODE_ENV !== 'production') console.error('play this game: failed to load', err);
        if (live) setPlay(null);
      });
    getOpenToday()
      .then((r) => { if (live && r.kind === 'ok') setOpen(r.open); })
      .catch(() => { /* no "More to play today": nothing guessed */ });
    return () => { live = false; };
  }, [token, eventId, pastStart]);

  const signedIn = !!token;
  const here = `/games/${encodeURIComponent(eventId)}`;
  const mine = play?.mine ?? null;
  // ONCE THE GAME STARTS the fan's own plays are one block (YourPlays): the card, the pick,
  // the squares. A halftime card still open is offered there too. On a final the page's
  // "How you did" says it all, so this block is gone.
  const started = !!play?.started;
  const final = started && !!finalGame;
  const hasMine = !!mine && (mine.bingoCard || !!mine.pick || mine.squares > 0);
  const showBingo = !!play && !started && (!!play.bingo || !!mine?.bingoCard);
  const showWho = !!play && !play.started && (!!play.whoWins || !!mine?.pick || !!play.whoWinsOpensAt);
  // After tip-off the box stays for a fan holding squares: the way to their board and its digits.
  const showSquares = !!play && !play.started && (!!play.squares || !!play.squaresStart || !!play.squaresOpensAt || (mine?.squares ?? 0) > 0);
  const myBoard = play?.squares?.contestId ?? mine?.squaresContestId ?? null;
  const showPlays = !!play && started && !final && (hasMine || !!play.bingo);
  const any = showBingo || showWho || showSquares || showPlays;

  useEffect(() => {
    // questionId: the question this block asks (signed in), for the board below to leave out.
    // After tip-off: the fan's pick is shown here (live) or in How you did (final), so the
    // board below leaves that question out, and the old bingo line goes.
    const asked = signedIn && play?.whoWins ? play.whoWins.questionId : (started && mine?.pick?.questionId) || null;
    const covered = started && hasMine;
    onRead?.(play && (any || covered)
      ? { bingo: showBingo || (covered && !!mine?.bingoCard) || (showPlays && !!play?.bingo), whoWins: showWho || (covered && !!mine?.pick), questionId: asked }
      : null);
  }, [play, any, showBingo, showWho, showPlays, signedIn, onRead, started, hasMine, mine]);

  if (!play || !any) return null;
  if (showPlays) return <YourPlays token={token} eventId={eventId} play={play} away={away} home={home} />;

  // Hockey says "puck drop" only where NHL bingo is on; without it this page reads as it did.
  const starts = sport === 'hockey' && play.bingo?.league !== 'nhl' ? 'tip-off' : startWord(sport);
  const cardHref = bingoCardHref(eventId, signedIn);
  const winPoints = open?.squareBingo?.winPoints ?? 0;
  // "More to play today": the other games open now, less --
  //   Who Wins? and Score Squares whenever this game's own box for them is shown above,
  //   signed in or out (the box above IS that game, for this matchup), and
  //   anything the fan already played today (signed in; the checklist's own answer).
  // Signed in, it waits for that answer (a failed read leaves nothing out). Nothing left:
  // no section.
  const played = playedToday(checklist);
  const others = open && (!signedIn || checklist !== undefined)
    ? gameCards(open, now).filter((c) => c.state === 'open'
      && !played.has(c.key)
      && !(c.key === 'predictions' && showWho)
      && !(c.key === 'squares' && showSquares))
    : [];

  return (
    <section className="pthis" aria-labelledby="pthis-title">
      <h2 id="pthis-title" className="pthis-title">{play.started ? 'Your plays' : 'Play this game'}</h2>

      {showBingo && (
        mine?.bingoCard ? (
          <div className="pdealt-card">
            <BingoGrid size="sm" />
            <div>
              <p className="pdealt-match">Your card is in.</p>
              <p className="pdealt-when">{away} at {home}</p>
              <Link href={bingoCardPath(eventId)} className="pdealt-see">See my card</Link>
            </div>
          </div>
        ) : (
          <article className="pbingo pthis-bingo" aria-labelledby="pthis-bingo">
            <BingoGrid />
            <div className="pbingo-copy">
              <h3 id="pthis-bingo" className="pbingo-name">Bingo</h3>
              <p className="pbingo-how">
                {play.bingo?.window === 'halftime-open'
                  ? 'A card for the second half of this game. Hit five in a row and you’ve got bingo.'
                  : 'A card of 24 things that can happen in this game. Hit five in a row and you’ve got bingo.'}
              </p>
              <p className="pbingo-cost">
                {winPoints > 0 ? `Free. ${pts(winPoints)} points for a winning card.` : 'Free.'}{' '}
                <span className="pgame-closes">{play.bingo?.window === 'halftime-open' ? 'Cards close when the second half starts.' : `Cards close at ${starts}.`}</span>
              </p>
              <div className="pbingo-cta">
                <Link href={cardHref} className="pubhome-btn-primary-lg" aria-label={`Get my free card for ${away} at ${home}`}>
                  Get my free card
                </Link>
              </div>
            </div>
          </article>
        )
      )}

      {showWho && (
        signedIn && play.whoWins ? (
          <WhoWinsPick token={token!} eventId={eventId}
            question={{ id: play.whoWins.questionId, options: play.whoWins.options, stake: play.whoWins.stake }}
            picked={mine?.pick ? { label: mine.pick.label, stake: mine.pick.stake } : null}
            title="Who wins?" titleId="pthis-who" onPicked={onPicked}
            shortOffer={showBingo && !mine?.bingoCard
              ? <>Your bingo card is free. <Link href={cardHref}>Get my free card</Link></>
              : <>Bingo, Pick&rsquo;em and Beat the Oracle are free. <Link href="/play">See every game</Link></>} />
        ) : signedIn && mine?.pick ? (
          <div className="pdealt-pick" role="group" aria-labelledby="pthis-who">
            <h3 id="pthis-who" className="pdealt-pick-title">Who wins?</h3>
            <p className="pdealt-done" role="status">
              You picked {mine.pick.label} for {pts(mine.pick.stake)} points. Get {pts(mine.pick.stake * 2)} back if they win.
            </p>
          </div>
        ) : !play.whoWins && play.whoWinsOpensAt ? (
          <div className="pdealt-pick pthis-soon" role="group" aria-labelledby="pthis-who">
            <h3 id="pthis-who" className="pdealt-pick-title">Who wins?</h3>
            <p className="pdealt-pick-sub">Picks open {opensWords(play.whoWinsOpensAt)}. Come back then to pick a side.</p>
          </div>
        ) : play.whoWins ? (
          // Signed out: the same two sides; a tap goes to sign-up, then back to this game.
          <div className="pdealt-pick" role="group" aria-labelledby="pthis-who">
            <h3 id="pthis-who" className="pdealt-pick-title">Who wins?</h3>
            <p className="pdealt-pick-sub">
              Who Wins? costs {pts(play.whoWins.stake)} points a pick. Get {pts(play.whoWins.stake * 2)} back if you&rsquo;re right. New fans get 1,000 points.
            </p>
            <div className="pdealt-teams">
              {play.whoWins.options.map((o) => (
                <Link key={o.key} href={playHref(here, false)} className="pdealt-team pthis-team-link">{o.label}</Link>
              ))}
            </div>
          </div>
        ) : null
      )}

      {showSquares && (
        <div className="pdealt-pick pthis-squares" aria-labelledby="pthis-squares">
          <h3 id="pthis-squares" className="pdealt-pick-title">Score Squares</h3>
          {mine && mine.squares > 0 ? (
            <>
              <p className="pdealt-done">You have {mine.squares} square{mine.squares === 1 ? '' : 's'} on this game.</p>
              {myBoard && <Link href={`/contests/${encodeURIComponent(myBoard)}`} className="pkeep-link">See my squares <span aria-hidden="true">→</span></Link>}
            </>
          ) : !play.squares && !play.squaresStart && play.squaresOpensAt ? (
            <p className="pdealt-pick-sub">The board opens {opensWords(play.squaresOpensAt)}. Pick a square any time after that, up to {starts}.</p>
          ) : !play.squares && play.squaresStart ? (
            <>
              <p className="pdealt-pick-sub">
                Pick a square on the 10-by-10 board. The square that matches the final score wins points. Closes at {starts}.
              </p>
              <Link href={playHref(`/play/squares/game/${encodeURIComponent(eventId)}`, signedIn)} className="pubhome-btn-ghost pgame-btn pthis-btn">
                Pick my square
              </Link>
            </>
          ) : play.squares && (
            <>
              <p className="pdealt-pick-sub">
                {play.squares.squareCost != null ? `${pts(play.squares.squareCost)} points a square. ` : ''}
                {play.squares.finalPayout != null
                  ? `The square that matches the final score wins ${pts(play.squares.finalPayout)}.`
                  : 'The square that matches the final score wins points.'} Closes at {starts}.
              </p>
              <Link href={playHref(`/contests/${encodeURIComponent(play.squares.contestId)}`, signedIn)} className="pubhome-btn-ghost pgame-btn pthis-btn">
                Pick my square
              </Link>
            </>
          )}
        </div>
      )}

      {others.length > 0 && (
        <div>
          <h3 className="pkeep-title">More to play today</h3>
          <ul className="pkeep-list">
            {others.map((c) => <KeepPlayingRow key={c.key} card={c} href={(p) => playHref(p, signedIn)} />)}
          </ul>
        </div>
      )}
    </section>
  );
}
