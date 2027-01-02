'use client';

// /play/game/<slug> -- ONE GAME, EXPLAINED (2026-12-30). Where a closed tile goes (home's
// "Six ways to play", Play's "Play now"), so a tap is never a dead end: what the game is,
// how a round works, what it costs and pays (the real values, GET /arena/open-today and
// the bingo read), whether it is open now, and when it next opens. Open: the button to
// play. Closed: when it opens, and the way to every game. An unknown slug: the Play page.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { OpenToday } from '../../../api';
import { useAuth } from '../../../auth-context';
import { BingoDay, bingoDayGames, homeSource, pickBingoDay } from '../../../home/home-data';
import { useTipClock } from '../../cards-open';
import { BackLink } from '../../../back-link';
import { SIX_NAMES, SIX_ORDER, SixArt, sixCost, SixSlug, SixTile, sixTiles } from '../../six-games';

const n = (x: number) => x.toLocaleString('en-US');

// How a round works, three steps each, true of every day the game runs.
const STEPS: Record<SixSlug, string[]> = {
  bingo: [
    'Get a free card for a basketball game before it tips off. Its 24 squares are things that can happen in that game.',
    'Watch the game. Squares are checked against the final box score.',
    'Five in a row, the four corners, an X or the Foxx Trail wins points.',
  ],
  'who-wins': [
    'Pick which team wins a game, before it starts.',
    'Your pick costs points. Each game has its own question.',
    'Right, and you get double your points back after the final.',
  ],
  pickem: [
    'Each night with enough games, a slate opens at noon ET.',
    'Pick the winner of every game on it, free, before the first one tips off.',
    'The most right picks win. The top three get points.',
  ],
  oracle: [
    'Each day the Oracle picks one game and says how sure it is.',
    'Ride with the Oracle or fade it, before that game starts. One call a day.',
    'Right, and you get points. Keep a streak going for bonus points.',
  ],
  squares: [
    'A board is a 10 by 10 grid for one game. Each square is a pair of digits, one per team.',
    'Claim squares for points before tip-off. The digits are drawn when the board locks.',
    'The square matching the last digit of each team’s final score wins.',
  ],
  'nightly-draw': [
    'A new draw opens every day at midnight ET. Your first card is free.',
    'Numbers are drawn every 20 minutes from 7 PM ET.',
    'A line, four corners or a blackout wins points.',
  ],
};

// The points a game pays, in words, from the real values only.
function pointsLines(slug: SixSlug, open: OpenToday | null): string[] {
  const g = open?.games;
  const out: string[] = [];
  switch (slug) {
    case 'bingo': {
      const p = open?.squareBingo;
      out.push('Free to play.');
      if (p?.winPoints) out.push(`A winning card pays ${n(p.winPoints)} points, up to ${p.dailyPaidCards} paid cards a day.`);
      break;
    }
    case 'who-wins': {
      const s = g?.predictions.stake;
      if (s) out.push(s.min === s.max ? `A pick costs ${n(s.min)} points. Right pays ${n(s.min * 2)} back.` : `A pick costs ${n(s.min)} to ${n(s.max)} points. Right pays double back.`);
      break;
    }
    case 'pickem': {
      const p = g?.pickem.places;
      out.push('Free to enter.');
      if (p) out.push(`1st place gets ${n(p.first)} points, 2nd ${n(p.second)}, 3rd ${n(p.third)}.`);
      break;
    }
    case 'oracle': {
      out.push('Free. One call a day.');
      if (g?.oracle.winPoints) out.push(`A right call pays ${n(g.oracle.winPoints)} points.`);
      break;
    }
    case 'squares': {
      const sq = g?.squares;
      if (sq) out.push(`A square costs ${n(sq.squareCost)} points.${sq.finalPayout != null ? ` The final-score square wins ${n(sq.finalPayout)}.` : ''}`);
      break;
    }
    case 'nightly-draw': {
      const b = g?.bingo;
      out.push(b?.extraCardCost != null ? `Your first card is free. Extra cards cost ${n(b.extraCardCost)} points.` : 'Your first card is free.');
      if (b?.linePoints) out.push(`A line pays ${n(b.linePoints)} points${b.blackoutPoints ? `, a blackout ${n(b.blackoutPoints)}` : ''}.`);
      break;
    }
  }
  return out;
}

export default function GameExplainerPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const { token } = useAuth();
  const slug = (SIX_ORDER as readonly string[]).includes(params.slug) ? (params.slug as SixSlug) : null;
  const [now, setNow] = useState(() => new Date());
  const [open, setOpen] = useState<OpenToday | null>(null);
  const [day, setDay] = useState<BingoDay | null>(null);
  useTipClock(now, setNow, bingoDayGames(day).map((g) => g.scheduledAt));
  const [loaded, setLoaded] = useState<{ open: boolean; bingo: boolean }>({ open: false, bingo: false });

  useEffect(() => { if (!slug) router.replace('/play'); }, [slug, router]);
  useEffect(() => {
    if (!slug) return;
    let live = true;
    homeSource().then((src) => {
      src.openToday().then((r) => { if (live) { setOpen(r.kind === 'ok' ? r.open : null); setLoaded((l) => ({ ...l, open: true })); } },
        () => { if (live) setLoaded((l) => ({ ...l, open: true })); });
      if (slug === 'bingo') {
        src.bingoGames(now, token).then((r) => { if (live) { setDay(r.kind === 'ok' ? pickBingoDay(r.items, now) : null); setLoaded((l) => ({ ...l, bingo: true })); } },
          () => { if (live) setLoaded((l) => ({ ...l, bingo: true })); });
      }
    });
    return () => { live = false; };
  }, [slug, now, token]);

  if (!slug) return null;
  const ready = loaded.open && (slug !== 'bingo' || loaded.bingo);
  const tile: SixTile | undefined = ready
    ? sixTiles({ open, day, bingoKnown: slug === 'bingo', now, signedIn: !!token }).find((t) => t.slug === slug)
    : undefined;
  const cost = sixCost(slug, open);

  return (
    <div className="pubhome play">
      <main className="pubhome-main game-explain">
        <BackLink fallbackHref="/play" fallbackLabel="every game" />
        <header className="game-explain-head">
          <div className="game-explain-art" aria-hidden="true"><SixArt slug={slug} /></div>
          <div>
            <h1 className="play-title">{SIX_NAMES[slug]}</h1>
            {cost && <p className="game-explain-cost">{cost}</p>}
          </div>
        </header>

        <section className="game-explain-now" aria-live="polite">
          {!ready && <p className="pubhome-muted">Checking when it’s open…</p>}
          {ready && tile?.state === 'open' && (
            <>
              <p className="game-explain-status game-explain-status--open">Open now.</p>
              <Link href={tile.href} className="pubhome-btn-primary-lg">{tile.cta}</Link>
            </>
          )}
          {ready && tile?.state === 'closed' && (
            <>
              <p className="game-explain-status">{tile.opens}</p>
              <Link href="/play" className="pubhome-btn-ghost game-explain-btn">See every game</Link>
            </>
          )}
          {ready && !tile && (
            <>
              <p className="game-explain-status">This game isn’t running right now.</p>
              <Link href="/play" className="pubhome-btn-ghost game-explain-btn">See every game</Link>
            </>
          )}
        </section>

        <section className="pubhome-section" aria-labelledby="how-title">
          <h2 id="how-title" className="pubhome-section-title pubhome-section-title--sm">How it works</h2>
          <ol className="game-explain-steps">{STEPS[slug].map((s) => <li key={s}>{slug === 'bingo' && bingoDayGames(day).some((g) => g.bingo?.league === 'nhl') ? s.replace('a basketball game before it tips off', 'a game before it starts') : s}</li>)}</ol>
          {slug === 'bingo' && bingoDayGames(day).some((g) => g.bingo?.league === 'nfl') && (
            <p className="pubhome-muted">NFL cards: overtime isn’t part of the fourth quarter. Every square that isn’t about a quarter counts it.</p>
          )}
          {slug === 'bingo' && bingoDayGames(day).some((g) => g.bingo?.league === 'nhl') && (
            <p className="pubhome-muted">NHL cards: a shootout win counts as one goal for the winning team, and for no player. Overtime isn’t part of the third period. Every square that isn’t about a period counts it.</p>
          )}
        </section>

        {ready && pointsLines(slug, open).length > 0 && (
          <section className="pubhome-section" aria-labelledby="pts-title">
            <h2 id="pts-title" className="pubhome-section-title pubhome-section-title--sm">Points</h2>
            <ul className="game-explain-points">{pointsLines(slug, open).map((s) => <li key={s}>{s}</li>)}</ul>
            <p className="pubhome-muted">Points have no cash value. 18 or older.</p>
          </section>
        )}
      </main>
    </div>
  );
}
