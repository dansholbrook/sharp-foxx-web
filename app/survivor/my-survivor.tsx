// The fan's Survivor on My games: one row that says where they stand, and opens the game.
import Link from 'next/link';
import type { WeeklySurvivor } from '../api';
import { nextWords, pickWords, tipWords } from './survivor-words';

export function MySurvivor({ view }: { view: WeeklySurvivor }) {
  const run = view.run; const me = run?.me;
  if (!run || !me) return null;
  const [head, line] =
    me.state === 'out' ? ['You’re out', nextWords(view.nextStart)]
      : me.state === 'won' ? ['You made it to the end', me.points ? `${me.points.toLocaleString('en-US')} points added.` : 'Your points are on the way.']
        : me.state === 'ended' ? ['It’s over', nextWords(view.nextStart)]
          : me.pick ? [`Week ${run.week}: ${me.pick.team}`, pickWords(me.pick)]
            : me.needsPick ? [`Pick your week ${run.week} team`, run.lastTip ? `The last game tips off ${tipWords(run.lastTip)}.` : 'No pick means you’re out.']
              : ['You’re still in', `Week ${run.week} has no more games to pick.`];
  return (
    <section className="mygames-group" aria-label="Survivor">
      <h2 className="mygames-group-title">Survivor</h2>
      <Link href="/survivor" className={`surv-mine${me.state === 'in' && me.needsPick ? ' surv-mine--due' : ''}`}>
        <span><b>{head}</b><span>{line}</span></span>
        <span className="surv-mine__go" aria-hidden="true">→</span>
      </Link>
    </section>
  );
}
