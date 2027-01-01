// THE PLAYOFF BRACKET'S RULES ON THE PHONE, so a pick fills the next round at once with no trip to
// the server. The API holds the same rules (sharp-foxx-api src/modules/bracket/bracket-format.ts,
// nflFormat and nfl8Format) and checks every save against them, so a difference here can only make the page
// offer a pick the server refuses, never store a wrong one. Keep the two the same.
//
// Slots: AFC Wild Card 1-3 (2 v 7, 3 v 6, 4 v 5), NFC Wild Card 4-6, AFC Divisional 7-8,
// NFC Divisional 9-10, AFC Championship 11, NFC Championship 12, Big Game 13.
// RESEEDING: after the Wild Card round, seed 1 plays the lowest seed left and the other two
// play each other, better seed at home. So your Divisional games follow from your own picks.
// SECOND CHANCE uses slots 7-13 only: its 8 teams are the ones really left after the Wild
// Card round, keeping their seeds, so its Divisional games are the real ones. `slots` below is
// always the bracket's own list (b.slots), so the same code runs both.
import type { NflBracketTeam } from '../api';

export type Pair = [string | null, string | null];
export type Picks = Record<number, string>;
export const BIG_GAME = 13;
const LAYOUT = {
  AFC: { wc: [1, 2, 3], div: [7, 8], conf: 11 },
  NFC: { wc: [4, 5, 6], div: [9, 10], conf: 12 },
} as const;

export function matchups(teams: NflBracketTeam[], picks: Picks, slots: readonly number[] = ALL): Map<number, Pair> {
  const second = !slots.includes(1);
  const at = (region: 'AFC' | 'NFC', seed: number) => teams.find((t) => t.region === region && t.seed === seed)?.teamId ?? null;
  const seedOf = new Map(teams.map((t) => [t.teamId, t.seed]));
  const out = new Map<number, Pair>();
  const fits = (slot: number) => { const w = picks[slot]; return w && out.get(slot)!.includes(w) ? w : null; };
  const champs: (string | null)[] = [];
  for (const region of ['AFC', 'NFC'] as const) {
    const L = LAYOUT[region];
    let wc: (string | null)[];
    if (second) wc = teams.filter((t) => t.region === region && t.seed !== 1).map((t) => t.teamId);
    else {
      out.set(L.wc[0], [at(region, 2), at(region, 7)]);
      out.set(L.wc[1], [at(region, 3), at(region, 6)]);
      out.set(L.wc[2], [at(region, 4), at(region, 5)]);
      wc = L.wc.map(fits);
    }
    if (wc.length === 3 && wc.every(Boolean)) {
      const left = [at(region, 1), ...wc].filter((t): t is string => !!t).sort((a, b) => (seedOf.get(a) ?? 99) - (seedOf.get(b) ?? 99));
      out.set(L.div[0], [left[0], left[3] ?? null]);
      out.set(L.div[1], [left[1] ?? null, left[2] ?? null]);
    } else {
      out.set(L.div[0], [at(region, 1), null]);
      out.set(L.div[1], [null, null]);
    }
    const [a, b] = L.div.map(fits);
    out.set(L.conf, a && b ? ((seedOf.get(a) ?? 99) <= (seedOf.get(b) ?? 99) ? [a, b] : [b, a]) : [a ?? b, null]);
    champs.push(fits(L.conf));
  }
  out.set(BIG_GAME, [champs[0], champs[1]]);
  return out;
}

// After a change, keep every pick that still fits and drop the rest (and any slot not in
// this bracket).
export function prune(teams: NflBracketTeam[], picks: Picks, slots: readonly number[] = ALL): Picks {
  const kept: Picks = {};
  for (const slot of [...slots].sort((a, b) => a - b)) {
    const mine = picks[slot];
    if (mine && matchups(teams, kept, slots).get(slot)!.includes(mine)) kept[slot] = mine;
  }
  return kept;
}

export const ROUND_OF: Record<number, number> = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 2, 8: 2, 9: 2, 10: 2, 11: 3, 12: 3, 13: 4 };
const ALL = Object.keys(ROUND_OF).map(Number);
export const slotsIn = (round: number, slots: readonly number[] = ALL) => slots.filter((s) => ROUND_OF[s] === round);
export const complete = (picks: Picks, slots: readonly number[] = ALL) => slots.every((s) => !!picks[s]);
export const pickedCount = (picks: Picks, slots: readonly number[] = ALL) => slots.filter((s) => !!picks[s]).length;
