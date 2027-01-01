// COMING NEXT (2026-12-30) -- the games built but not yet running by themselves, on the
// Play page under "Play now", and named on home under the six tiles. A smaller card each:
// a picture and one line on how the game works. NO BUTTON AND NO DATE: none of them opens
// on a schedule yet (notes/2026-12-30-other-contests-plan.md). A game that has something a
// fan can really enter belongs in "Play now" while it is open, not here.

export type ComingKey = 'survivor' | 'brackets' | 'trail' | 'clash' | 'overunder' | 'parlay' | 'call' | 'scout';

export const COMING: { key: ComingKey; name: string; how: string }[] = [
  { key: 'survivor', name: 'Survivor', how: 'Pick one team to win each week, and you can’t use a team twice. One wrong pick and you’re out.' },
  { key: 'brackets', name: 'Brackets', how: 'Fill out the whole bracket before tip-off. Each round you get right is worth double the one before.' },
  { key: 'trail', name: 'Foxx Trail', how: 'A road trip through small-college towns. Pick each day’s featured game to move the bus and collect pennants.' },
  { key: 'clash', name: 'Bureau Clash', how: 'Join your city’s bureau. Every point you earn that week helps your bureau beat its rival.' },
  { key: 'overunder', name: 'Over/under', how: 'Will tonight’s games score more or less than the line? Pick over or under on each one.' },
  { key: 'parlay', name: 'Parlay', how: 'Stack two to four picks on totals or spreads into one ticket. Hit more legs for more points.' },
  { key: 'call', name: 'Call', how: 'A local correspondent asks five questions about one game. Lock your answers before tip-off.' },
  { key: 'scout', name: 'Scout Book', how: 'Draft five small-college prospects. They earn you points every week as they play.' },
];

// The names for home's line: "Survivor, Brackets and Foxx Trail are next."
export function comingLine(count = 3, exclude: ComingKey[] = []): string {
  const names = COMING.filter((c) => !exclude.includes(c.key)).slice(0, count).map((c) => c.name);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return `${list} are next.`;
}

const RAISED = '#24345A';
const LINE = '#3A4C74';
const BLAZE = '#FE4805';
const PALE = '#E8EDF4';

function Art({ k }: { k: ComingKey }) {
  const box = (children: JSX.Element) => <svg viewBox="0 0 120 72" className="pgame-art-svg" aria-hidden="true" focusable="false">{children}</svg>;
  switch (k) {
    case 'survivor':
      return box(<>
        <path d="M60 8 L86 18 L86 38 Q86 56 60 66 Q34 56 34 38 L34 18 Z" fill={RAISED} stroke={LINE} strokeWidth="1.5" />
        <path d="M48 37 l8 8 l16 -18" fill="none" stroke={BLAZE} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </>);
    case 'brackets':
      return box(<g fill="none" stroke={PALE} strokeWidth="2.5" strokeLinecap="round">
        <path d="M18 14 H38 V26 H18 M18 46 H38 V58 H18 M38 20 H52 V52 H38 M52 36 H70" stroke={LINE} />
        <path d="M102 14 H82 V26 H102 M102 46 H82 V58 H102 M82 20 H68 V52 H82" stroke={LINE} />
        <circle cx="60" cy="36" r="9" fill={BLAZE} stroke="none" />
      </g>);
    case 'trail':
      return box(<>
        <path d="M14 60 C34 58 30 40 50 40 S70 22 90 22 S104 12 108 10" fill="none" stroke={LINE} strokeWidth="3" strokeDasharray="5 5" strokeLinecap="round" />
        <rect x="80" y="10" width="20" height="14" rx="2.5" fill={BLAZE} />
        <rect x="80" y="15" width="20" height="2.5" fill={RAISED} />
        <circle cx="14" cy="60" r="5" fill={PALE} />
      </>);
    case 'clash':
      return box(<>
        <path d="M14 12 H46 V48 L30 58 L14 48 Z" fill={RAISED} stroke={LINE} strokeWidth="1.5" />
        <path d="M74 12 H106 V48 L90 58 L74 48 Z" fill={BLAZE} />
        <text x="60" y="40" textAnchor="middle" fontSize="13" fontWeight="900" fill={PALE}>VS</text>
      </>);
    case 'overunder':
      return box(<>
        <path d="M60 8 L76 28 H44 Z" fill={BLAZE} />
        <rect x="26" y="33" width="68" height="6" rx="3" fill={PALE} />
        <path d="M60 64 L76 44 H44 Z" fill={RAISED} stroke={LINE} strokeWidth="1.5" />
      </>);
    case 'parlay':
      return box(<>
        {[0, 1, 2].map((i) => <circle key={i} cx={34 + i * 26} cy="36" r="11" fill={i === 2 ? BLAZE : RAISED} stroke={LINE} strokeWidth="1.5" />)}
        <path d="M45 36 H49 M71 36 H75" stroke={PALE} strokeWidth="3" strokeLinecap="round" />
      </>);
    case 'call':
      return box(<>
        <path d="M30 30 Q30 18 44 18 H78 L92 28 V40 H54 Q50 54 38 54 Q30 54 30 44 Z" fill={RAISED} stroke={LINE} strokeWidth="1.5" />
        <circle cx="44" cy="38" r="7" fill={BLAZE} />
        <path d="M92 32 L104 28 M92 38 L106 40" stroke={PALE} strokeWidth="2.5" strokeLinecap="round" />
      </>);
    case 'scout':
      return box(<>
        <rect x="34" y="10" width="52" height="54" rx="4" fill={RAISED} stroke={LINE} strokeWidth="1.5" />
        <rect x="34" y="10" width="8" height="54" fill={BLAZE} />
        <path d="M50 26 H78 M50 36 H78 M50 46 H68" stroke={PALE} strokeWidth="3" strokeLinecap="round" />
      </>);
  }
}

// `exclude`: a game that is open right now and so shown under "Play now" instead.
export function ComingArt({ k }: { k: ComingKey }) { return <Art k={k} />; }

export function ComingNextGrid({ exclude = [] }: { exclude?: ComingKey[] }) {
  return (
    <ul className="coming-grid">
      {COMING.filter((c) => !exclude.includes(c.key)).map((c) => (
        <li key={c.key} className="coming-card">
          <span className="coming-art" aria-hidden="true"><Art k={c.key} /></span>
          <span className="coming-body">
            <h3 className="coming-name">{c.name}</h3>
            <p className="coming-how">{c.how}</p>
          </span>
        </li>
      ))}
    </ul>
  );
}
