'use client';

import { MakePictureButton } from '../../s/share-studio-on';
// The two compare pages' shared pieces (2026-12-30): the row with its mark, the share link
// and the Save button. A MARK SAYS WHICH NUMBER IS LARGER (or, for turnovers and points
// allowed, smaller) -- never who is better or who to pick.

import { ReactNode, useState } from 'react';
import { saveComparison, StatsAdvancedDef, StatsAdvancedKey } from '../../api';
import { advCell, defOf } from '../advanced-ui';
import { marked } from '../stats-data';

export function Row({ label, a, b, av, bv, lower = false, note }: {
  label: string; a: ReactNode; b: ReactNode; av: number | null | undefined; bv: number | null | undefined; lower?: boolean; note?: string;
}) {
  const m = marked(av, bv, lower);
  return (
    <tr>
      <td className={m === 'a' ? 'cmp-mark' : undefined}>{a}{m === 'a' && <span className="sr-only"> (marked)</span>}</td>
      <th scope="row">{label}{note && <span className="cmp-note">{note}</span>}</th>
      <td className={m === 'b' ? 'cmp-mark' : undefined}>{b}{m === 'b' && <span className="sr-only"> (marked)</span>}</td>
    </tr>
  );
}

export function GamesRow({ a, b, label = 'Games' }: { a: number; b: number; label?: string }) {
  return (
    <tr className="cmp-games">
      <td>{a}</td><th scope="row">{label}</th><td>{b}</td>
    </tr>
  );
}

export function ShareAndSave({ token, kind, a, b, title, sport }: { token: string | null; kind: 'players' | 'teams'; a: string; b: string; title: string; sport?: 'nfl' | 'nhl' }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const url = typeof window !== 'undefined' ? `${window.location.origin}/stats/compare/${kind}?${sport ? `sport=${sport}&` : ''}a=${a}&b=${b}` : '';
  const share = async () => {
    try {
      if (navigator.share) { await navigator.share({ title, url }); return; }
      await navigator.clipboard.writeText(url);
      setMsg('Link copied');
    } catch { /* closed the share sheet */ }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setMsg('Link copied'); } catch { setMsg(url); }
  };
  const save = () => {
    if (!token) return;
    saveComparison(token, kind, a, b).then(() => { setSaved(true); setMsg('Saved to Your Stats'); }).catch((e) => setMsg(String(e?.message ?? e)));
  };
  return (
    <div className="cmp-actions">
      <button type="button" className="stats-go" onClick={share}>Share</button>
      <button type="button" className="stats-linkbtn" onClick={copy}>Copy link</button>
      {token && <button type="button" className="stats-linkbtn" onClick={save} disabled={saved}>{saved ? 'Saved' : 'Save to Your Stats'}</button>}
      {/* Share Studio (SHARE_STUDIO_ENABLED): this pair as a picture fans can vote on. */}
      <MakePictureButton query={{ kind: kind === 'players' ? 'compare_players' : 'compare_teams', a, b }} label="Make a picture" className="stats-linkbtn" />
      {msg && <span className="stats-dim" role="status">{msg}</span>}
    </div>
  );
}

// Advanced rows (ADVANCED_STATS_ENABLED): one Row per stat, its plain line as the note, the
// mark the right way round for the ones where lower is better.
export function AdvancedRows({ defs, keys, a, b, games, gamesLabel }: {
  defs: StatsAdvancedDef[]; keys: readonly StatsAdvancedKey[];
  a: (k: StatsAdvancedKey) => number | null | undefined; b: (k: StatsAdvancedKey) => number | null | undefined;
  games?: { a: number; b: number }; gamesLabel?: string;
}) {
  return (
    <>
      {games && <GamesRow a={games.a} b={games.b} label={gamesLabel ?? 'Games in the advanced figures'} />}
      {keys.map((k) => { const d = defOf(defs, k); return d && (
        <Row key={k} label={d.label} a={advCell(k, a(k))} b={advCell(k, b(k))} av={a(k)} bv={b(k)} lower={d.better === 'lower'} note={d.plain} />
      ); })}
    </>
  );
}
