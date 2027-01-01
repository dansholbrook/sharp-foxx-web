// SURVIVOR on the Play page, beside the other game cards. Shown only while the API sends
// `survivor` (SURVIVOR_WEEKLY_ENABLED on). No fan data: whose pick is due is in Today's games.
import Link from 'next/link';
import type { SurvivorPromo } from '../api';
import { ComingArt } from '../play/coming-next';
import { fans, num, startsWords, tipWords } from './survivor-words';

export function SurvivorCard({ promo }: { promo: SurvivorPromo }) {
  const between = promo.state === 'between';
  const note = promo.state === 'open' ? (promo.entryClosesAt ? `Join by ${tipWords(promo.entryClosesAt)}.` : '')
    : promo.state === 'playing' ? `Week ${promo.week ?? 1}. ${fans(promo.stillIn ?? 0)} still in.` : '';
  return (
    <article className="pgame" aria-labelledby="pgame-survivor">
      <div className="pgame-art"><ComingArt k="survivor" /></div>
      <div className="pgame-body">
        <h3 id="pgame-survivor" className="pgame-name">Survivor</h3>
        <p className="pgame-how">Pick one college team to win each week. Win and you stay in. You can use each team once.</p>
        <p className="pgame-cost">Free. {num(promo.points)} points to the winner. {note && <span className="pgame-closes">{note}</span>}</p>
        <div className="pgame-foot">
          {between && <p className="pgame-closed"><span className="pgame-closed-label">{startsWords(promo.nextStart)}</span></p>}
          <Link href="/survivor" className={between ? 'pgame-how-link' : 'pubhome-btn-ghost pgame-btn'}>
            {between ? <>How it works <span aria-hidden="true">→</span></> : promo.state === 'open' ? 'Pick a team' : 'See who’s still in'}
          </Link>
        </div>
      </div>
    </article>
  );
}
