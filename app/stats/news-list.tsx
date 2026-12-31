'use client';

// OUR OWN NEWS (job 3, OUR_NEWS_ENABLED on the API): short stories SharpFoxx writes from
// templates and stored data (news.service.ts) -- recaps, big performances, streaks, upsets,
// injuries and line moves -- each linking to where its facts come from. On the home page
// and on team and player pages. While the switch is off the API answers 404 and nothing
// renders: no heading, no empty box.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { etDateTime, getStatsNews, StatsNews, StatsStoryKind } from '../api';
import { useStatsHub } from './stats-data';

const KIND: Record<StatsStoryKind, string> = {
  recap: 'Recap', performance: 'Big game', upset: 'Upset', streak: 'Streak', injury: 'Injury report', 'line-move': 'Line move',
};

export function StatsNewsList({ team, player, sport, limit = 6, title = 'From the box scores', id }: {
  team?: string; player?: string; sport?: string; limit?: number; title?: string; id: string;
}) {
  const hub = useStatsHub();
  const [data, setData] = useState<StatsNews | null>(null);
  useEffect(() => {
    let live = true;
    setData(null);
    if (!hub) return;
    getStatsNews({ team, player, sport, limit }).then((r) => { if (live) setData(r); }).catch(() => { /* off, or failed: nothing */ });
    return () => { live = false; };
  }, [hub, team, player, sport, limit]);
  if (!data || data.stories.length === 0) return null;
  return (
    <section className="snews" aria-labelledby={id}>
      <h2 id={id} className="snews__h">{title}</h2>
      <ul className="snews__list">
        {data.stories.map((s) => (
          <li key={s.id} className={`snews__item snews__item--${s.kind}${s.streak === 'lost' ? ' snews__item--lost' : ''}`}>
            <span className="snews__kind">{KIND[s.kind]} · {s.sport.label.replace(/ \(Division I\)$/, '')} · {etDateTime(s.at, { month: 'short', day: 'numeric' })}</span>
            <h3 className="snews__head">{s.links[0] ? <Link href={s.links.find((l) => l.href.startsWith('/games/'))?.href ?? s.links[0].href}>{s.headline}</Link> : s.headline}</h3>
            <p className="snews__body">{s.body}</p>
            <p className="snews__links">{s.links.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}</p>
          </li>
        ))}
      </ul>
      <p className="snews__rule">{data.rule}</p>
    </section>
  );
}
