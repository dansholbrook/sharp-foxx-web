// A bingo card as a pattern: which squares are lit, and nothing about what they say. lit is the
// API's number, bit i for square i, row by row; the middle one is free.
export function MiniCard({ lit, label }: { lit: number; label: string }) {
  return (
    <div className="pmini" role="img" aria-label={label}>
      {Array.from({ length: 25 }, (_, i) => <span key={i} className={lit & (1 << i) ? 'is-lit' : undefined}>{i === 12 ? '★' : ''}</span>)}
    </div>
  );
}
