// CALL YOUR SHOT on the Play page (2026-12-31), beside the other game cards: what it is, and how
// many shots the fan has left today. The page shows it only while the API sends `callYourShot`
// (CALL_YOUR_SHOT_ENABLED on). `mine`: the fan's shots (GET /shots/mine), null signed out or
// unread, when the card says how many everyone gets.
import Link from 'next/link';
import { MyShots, ShotPromo } from '../api';
import { SHOT_HOW } from '../shot/featured-words';

// Six games as columns; the ones over the line are lit.
const BARS = [22, 40, 30, 54, 26, 47];
export function ShotDialArt() {
  return (
    <svg viewBox="0 0 120 72" className="pgame-art-svg" aria-hidden="true" focusable="false">
      {BARS.map((h, i) => <rect key={i} x={15 + i * 15.5} y={66 - h} width="12" height={h} rx="2" fill={h > 36 ? '#FE4805' : '#2F4066'} />)}
      <path d="M6 30 H114" stroke="#FFFFFF" strokeWidth="2" />
    </svg>
  );
}

export function ShotCard({ promo, mine }: { promo: ShotPromo; mine: MyShots | null }) {
  const none = promo.open === 0 && !promo.pending; const left = mine?.left ?? null;
  return (
    <article className={`pgame${none ? ' pgame--closed' : ''}`} aria-labelledby="pgame-shot">
      <div className="pgame-art"><ShotDialArt /></div>
      <div className="pgame-body">
        <h3 id="pgame-shot" className="pgame-name">Call Your Shot</h3>
        <p className="pgame-how">{SHOT_HOW}</p>
        <p className="pgame-cost">
          Free. <span className="pgame-closes">{left === null ? `${promo.aDay} shots a day.` : left === 0 ? `No shots left today. ${promo.aDay} more at midnight ET.` : `${left} ${left > promo.aDay ? 'shots' : `of ${promo.aDay} shots`} left today.`}</span>
        </p>
        <div className="pgame-foot">
          {none ? <p className="pgame-closed"><span className="pgame-closed-label">Closed right now.</span> New games open as they’re scheduled.</p>
            : <Link href="/shot" className="pubhome-btn-ghost pgame-btn">{left === 0 ? 'See my shots' : 'Play Call Your Shot'}</Link>}
        </div>
      </div>
    </article>
  );
}
