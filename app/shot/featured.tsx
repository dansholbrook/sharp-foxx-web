'use client';

// ONE REAL SHOT FROM TODAY'S GAMES, on the home page (2026-12-31): the game's name, the shot as a
// question, his season with the games that reached it lit, and what it wins (the words:
// featured-words.ts). The whole block opens that dial on that number, except "Pick someone else".
//
// It comes with GET /arena/open-today, which home already reads, so it adds no request. The API
// picks the player (call-your-shot.service.ts `featured`: the next game to start, its biggest
// name, nobody hurt) and sends one shot for each of the next start times; this shows the first
// game that hasn't started and moves on by itself. Nothing to show, or the switch off: nothing.
//
// NOT READY YET (`pending`, the API just restarted): an invitation to play, in a box as tall as the
// tallest shot (.hshot--late). The page asks again (home-page.tsx) and the shot fills the same box,
// so nothing below it moves. If no shot comes, the invitation stays.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { etTime, ShotPromo } from '../api';
import { ShotDialArt } from '../play/shot-card';
import { chartLabel, doneIt, question, SHOT_HOW, winWords } from './featured-words';
import { teamTheme, themeVars } from '../stats/stats-data';

export function FeaturedShot({ promo }: { promo: ShotPromo | null | undefined }) {
  const [now, setNow] = useState(() => Date.now());
  const s = promo?.shots.find((x) => Date.parse(x.at) > now) ?? null;
  useEffect(() => {
    if (!s) return;
    const t = setTimeout(() => setNow(Date.now()), Math.max(0, Date.parse(s.at) - Date.now()) + 250);
    return () => clearTimeout(t);
  }, [s]);
  const [late, setLate] = useState(false);
  if (promo?.pending && !late) setLate(true);
  if (promo && !s && late) {
    return (
      <section className="pubhome-section" aria-labelledby="home-shot">
        <div className="hshot hshot--late">
          <div className="hshot-say">
            <h2 id="home-shot" className="hshot-name">Call Your Shot</h2>
            <p className="hshot-how">{SHOT_HOW}</p>
          </div>
          <div className="hshot-proof">
            <span className="hshot-art"><ShotDialArt /></span>
            <Link href="/shot" className="pubhome-btn-ghost hshot-btn">Play Call Your Shot</Link>
            <p className="hshot-fine">{promo.aDay} free shots a day. A miss costs nothing.</p>
          </div>
        </div>
      </section>
    );
  }
  if (!promo || !s) return null;
  const top = Math.max(...s.values, s.number) * 1.08;
  const q = question(s, now);
  return (
    <section className="pubhome-section" aria-labelledby="home-shot">
      <div className={late ? 'hshot hshot--late' : 'hshot'} style={themeVars(teamTheme(s.team.colors))}>
        <div className="hshot-say">
          <h2 id="home-shot" className="hshot-name">Call Your Shot</h2>
          <p className="hshot-q">{q.before}<b>{q.number}</b>{q.after}</p>
          <p className="hshot-when">{s.home ? 'vs' : 'at'} {s.opponent}, <span className="hshot-time">{etTime(s.at, { zone: true })}</span></p>
          <p className="hshot-how">{SHOT_HOW}</p>
        </div>
        <div className="hshot-proof">
          <p className="hshot-label">{chartLabel(s)}</p>
          <span className="shot-cols hshot-cols" aria-hidden="true">
            {s.values.map((v, i) => <i key={i} className={v >= s.number ? 'on' : undefined} style={{ height: `${Math.max(1.5, (v / top) * 100)}%` }} />)}
            <span className="shot-line" style={{ bottom: `${(s.number / top) * 100}%` }} />
          </span>
          <p className="hshot-facts"><span>{doneIt(s)}</span><b>{winWords(s.points)}</b></p>
          {/* Opens the dial on this player, stat and number. Its tap area is the whole box (globals.css). */}
          <Link href={`/shot?event=${s.eventId}&who=${s.who}&stat=${s.stat}&n=${s.number}`} className="pubhome-btn-ghost hshot-btn">Call this shot</Link>
          <p className="hshot-fine">{promo.aDay} free shots a day. A miss costs nothing. <Link href="/shot" className="hshot-else">Pick someone else</Link></p>
        </div>
      </div>
    </section>
  );
}
