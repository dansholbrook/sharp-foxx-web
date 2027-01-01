// The drawing on each game's card. Plain SVG with no 'use client', so a page drawn on the server can use
// them without loading the cards' code.
import type { GameKey } from './play-links';

// ---- the drawings --------------------------------------------------------------------
// 120 x 72 viewBox, centred on the dark panel. Navy #0B1426 / raised #1B2843 / line
// #2A3A5C, Blaze #FE4805, text white.
const NAVY = '#0B1426';
const RAISED = '#24345A';
const LINE = '#3A4C74';
const BLAZE = '#FE4805';
const PALE = '#E8EDF4';

function Jerseys() {
  const shirt = (x: number, fill: string, num: string, numFill: string) => (
    <g transform={`translate(${x} 8)`}>
      <path d="M10 0 L18 0 Q22 7 26 0 L34 0 L44 10 L38 18 L34 15 L34 56 L10 56 L10 15 L6 18 L0 10 Z" fill={fill} stroke={LINE} strokeWidth="1.5" strokeLinejoin="round" />
      <text x="22" y="40" textAnchor="middle" fontSize="16" fontWeight="800" fill={numFill} fontFamily="inherit">{num}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 120 72" className="pgame-art-svg" aria-hidden="true" focusable="false">
      {shirt(10, RAISED, '1', PALE)}
      {shirt(66, BLAZE, '2', NAVY)}
    </svg>
  );
}

function SquaresGrid() {
  const cells = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    cells.push(<rect key={`${r}-${c}`} x={36 + c * 19} y={13 + r * 15} width="17" height="13" rx="2.5" fill={r === 2 && c === 1 ? BLAZE : RAISED} />);
  }
  return (
    <svg viewBox="0 0 120 72" className="pgame-art-svg" aria-hidden="true" focusable="false">
      {[3, 7, 0, 5].map((d, i) => <text key={`t${i}`} x={44.5 + i * 19} y="9.5" textAnchor="middle" fontSize="9" fontWeight="700" fill={PALE}>{d}</text>)}
      {[1, 4, 8, 2].map((d, i) => <text key={`l${i}`} x="28" y={23 + i * 15} textAnchor="middle" fontSize="9" fontWeight="700" fill={PALE}>{d}</text>)}
      {cells}
    </svg>
  );
}

// Three games, two sides each; the picked side is Blaze with its check mark INSIDE the
// bar (2026-12-29: the marks used to sit outside, beside the bars).
function PickemBars() {
  const rows = [0, 1, 2].map((i) => {
    const y = 12 + i * 18;
    const left = i !== 1;
    const cx = left ? 39 : 81;
    return (
      <g key={i}>
        <rect x="18" y={y} width="40" height="12" rx="3" fill={left ? BLAZE : RAISED} />
        <rect x="62" y={y} width="40" height="12" rx="3" fill={left ? RAISED : BLAZE} />
        <path d={`M${cx - 4.5} ${y + 6.5} l3 3 l6 -7`} fill="none" stroke={NAVY} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    );
  });
  return <svg viewBox="0 0 120 72" className="pgame-art-svg" aria-hidden="true" focusable="false">{rows}</svg>;
}

function DrawBalls() {
  const ball = (cx: number, n: string, fill: string, text: string) => (
    <g key={n}>
      <circle cx={cx} cy="38" r="15" fill={fill} stroke={LINE} strokeWidth="1.5" />
      <circle cx={cx} cy="38" r="9" fill={PALE} />
      <text x={cx} y="41.5" textAnchor="middle" fontSize="10" fontWeight="800" fill={text}>{n}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 120 72" className="pgame-art-svg" aria-hidden="true" focusable="false">
      {ball(28, '7', RAISED, NAVY)}{ball(60, '22', BLAZE, NAVY)}{ball(92, '41', RAISED, NAVY)}
    </svg>
  );
}

function CrystalBall() {
  return (
    <svg viewBox="0 0 120 72" className="pgame-art-svg" aria-hidden="true" focusable="false">
      <circle cx="60" cy="32" r="22" fill={RAISED} stroke={LINE} strokeWidth="1.5" />
      <path d="M46 24 a16 16 0 0 1 10 -8" fill="none" stroke={PALE} strokeOpacity="0.5" strokeWidth="2.5" strokeLinecap="round" />
      <text x="60" y="40" textAnchor="middle" fontSize="22" fontWeight="900" fill={BLAZE}>?</text>
      <path d="M42 56 L78 56 L84 66 L36 66 Z" fill={BLAZE} />
    </svg>
  );
}

const ART: Record<GameKey, () => JSX.Element> = {
  predictions: Jerseys, squares: SquaresGrid, pickem: PickemBars, bingo: DrawBalls, oracle: CrystalBall,
};
export function GameArt({ game }: { game: GameKey }) {
  const A = ART[game];
  return <A />;
}
