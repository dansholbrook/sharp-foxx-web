'use client';

// ADVANCED STATS ON STATS PAGES (job 3, 2026-12-30). Shown only when the API's
// ADVANCED_STATS_ENABLED is on: the hub then sends each stat's name and one plain line
// (StatsHub.advanced), and every page here reads them from there, so the words are the
// same everywhere. A figure the box scores could not support comes as null and shows a
// dash, never an estimate.

import { useEffect, useState } from 'react';
import { getStatsPlayerAdvanced, StatsAdvancedDef, StatsAdvancedKey, StatsPlayerAdvancedView } from '../api';
import { one, pct, useStatsHub } from './stats-data';

export const defOf = (defs: StatsAdvancedDef[] | null | undefined, k: StatsAdvancedKey) => defs?.find((d) => d.key === k) ?? null;

// Pace and the ratings are per-possession numbers; the rest are percentages.
const PLAIN_NUMBER: StatsAdvancedKey[] = ['pace', 'offensiveRating', 'defensiveRating', 'netRating'];
export function advCell(k: StatsAdvancedKey, v: number | null | undefined): string {
  if (v === null || v === undefined) return '–';
  if (k === 'netRating') return `${v > 0 ? '+' : ''}${one(v)}`;
  return PLAIN_NUMBER.includes(k) ? one(v) : pct(v);
}

// The key under a table: each short name and its one line.
export function AdvancedKey({ defs, keys }: { defs: StatsAdvancedDef[]; keys: readonly StatsAdvancedKey[] }) {
  return (
    <dl className="adv-key">
      {keys.map((k) => { const d = defOf(defs, k); return d && (
        <div key={k}><dt>{d.short}</dt><dd>{d.plain}</dd></div>
      ); })}
    </dl>
  );
}

// A card's block: label, figure, plain line.
export function AdvancedGrid({ defs, keys, value, note }: {
  defs: StatsAdvancedDef[]; keys: readonly StatsAdvancedKey[]; value: (k: StatsAdvancedKey) => number | null | undefined; note?: string | null;
}) {
  return (
    <div className="adv-grid-wrap">
      <ul className="adv-grid">
        {keys.map((k) => { const d = defOf(defs, k); return d && (
          <li key={k} className="adv-grid__item">
            <span className="adv-grid__num">{advCell(k, value(k))}</span>
            <span className="adv-grid__lbl">{d.label}</span>
            <span className="adv-grid__plain">{d.plain}</span>
          </li>
        ); })}
      </ul>
      {note && <p className="adv-grid__note">{note}</p>}
    </div>
  );
}

// A player's rebound % and turnover % for the player page (GET /stats/players/:id/advanced),
// read only while the hub says advanced stats are on. null otherwise, and the page shows
// what it showed before.
export function useStatsPlayerAdvanced(playerId: string | null | undefined): StatsPlayerAdvancedView | null {
  const hub = useStatsHub();
  const [v, setV] = useState<StatsPlayerAdvancedView | null>(null);
  useEffect(() => {
    let live = true;
    setV(null);
    if (!playerId || !hub?.advanced) return;
    getStatsPlayerAdvanced(playerId).then((r) => { if (live) setV(r); }).catch(() => { /* not a Stats player, or off: nothing shown */ });
    return () => { live = false; };
  }, [playerId, hub?.advanced]);
  return v;
}
