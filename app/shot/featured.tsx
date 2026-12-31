'use client';

// ONE REAL SHOT FROM TODAY'S GAMES, on the home page (2026-12-31): the number, his season with the
// games that reached it lit, and what it pays. The whole block opens that dial on that number.
//
// It comes with GET /arena/open-today, which home already reads, so it adds no request. The API
// picks the player (call-your-shot.service.ts `featured`: the next game to start, its biggest
// name, nobody hurt) and sends one shot for each of the next start times; this shows the first
// game that hasn't started and moves on by itself. Nothing to show, or the switch off: nothing.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { etTime, ShotPromo } from '../api';
import { teamTheme, themeVars } from '../stats/stats-data';

export function FeaturedShot({ promo }: { promo: ShotPromo | null | undefined }) {
  const [now, setNow] = useState(() => Date.now());
  const s = promo?.shots.find((x) => Date.parse(x.at) > now) ?? null;
  useEffect(() => {
    if (!s) return;
    const t = setTimeout(() => setNow(Date.now()), Math.max(0, Date.parse(s.at) - Date.now()) + 250);
    return () => clearTimeout(t);
  }, [s]);
  if (!promo || !s) return null;
  const top = Math.max(...s.values, s.number) * 1.08;
  const verb = s.words.slice(0, s.words.indexOf(` ${s.number} `));
  return (
    <section className="pubhome-section" aria-labelledby="home-shot">
      <Link href={`/shot?event=${s.eventId}&who=${s.who}&stat=${s.stat}&n=${s.number}`} className="hshot" style={themeVars(teamTheme(s.team.colors))}>
        <div className="hshot-say">
          <h2 id="home-shot" className="hshot-name">{s.name} {verb}</h2>
          <span className={s.number > 99 ? 'hshot-num hshot-num--3' : 'hshot-num'}><b>{s.number}</b><span>or more<br />{s.number === 1 ? s.one : s.noun}</span></span>
          <span className="hshot-when">Today {s.home ? 'vs' : 'at'} {s.opponent}, <span className="hshot-time">{etTime(s.at, { zone: true })}</span></span>
        </div>
        <div className="hshot-proof">
          <span className="shot-cols hshot-cols" aria-hidden="true">
            {s.values.map((v, i) => <i key={i} className={v >= s.number ? 'on' : undefined} style={{ height: `${Math.max(1.5, (v / top) * 100)}%` }} />)}
            <span className="shot-line" style={{ bottom: `${(s.number / top) * 100}%` }} />
          </span>
          <span className="hshot-facts">
            <span><b>{s.hits}</b> of {s.values.length} games</span>
            <span className="hshot-pays">pays <b>{s.points}</b></span>
          </span>
          <span className="pubhome-btn-ghost hshot-btn">Call your shot</span>
          <span className="hshot-fine">{promo.aDay} free shots a day. A miss costs nothing.</span>
        </div>
      </Link>
    </section>
  );
}
