// The header search's and /search's words for each match (2026-12-30). One place, so the
// box and the page say the same thing. A player always carries team and league, so two
// players with one name read differently.

import { etDateTime, SiteSearchGame, SiteSearchResult } from './api';

export interface SearchHit { key: string; href: string; title: string; sub: string | null }
export interface SearchGroup { kind: 'schools' | 'teams' | 'players' | 'games'; title: string; items: SearchHit[] }

const TIER: Record<string, string> = {
  ncaa_d1: 'NCAA Division I', ncaa_d2: 'NCAA Division II', ncaa_d3: 'NCAA Division III',
  naia: 'NAIA', juco: 'Junior college',
};
const SPORT: Record<string, string> = {
  basketball: 'basketball', football: 'football', baseball: 'baseball', hockey: 'hockey', soccer: 'soccer',
};

// A college team reads as its school and sport ("Duke men's basketball"), not the
// directory's "Duke University Basketball (M)"; the full school name goes underneath.
function teamWords(t: SiteSearchResult['teams'][number]): { title: string; sub: string } {
  if (t.level === 'pro' || !t.school) return { title: t.name, sub: t.league ?? `Pro ${SPORT[t.sport] ?? t.sport}` };
  const who = t.gender === 'mens' ? "Men's " : t.gender === 'womens' ? "Women's " : '';
  const sport = `${who}${SPORT[t.sport] ?? t.sport.replace(/_/g, ' ')}`;
  return { title: `${t.school.shortName ?? t.school.name} ${sport.toLowerCase()}`, sub: t.school.name };
}

export function gameTitle(g: SiteSearchGame): string {
  return `${g.away.name} at ${g.home.name}`;
}
export function gameSub(g: SiteSearchGame): string {
  const when = etDateTime(g.scheduledAt, g.startTimeTba ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) || '';
  if (g.status === 'final' && g.homeScore !== null && g.awayScore !== null) return `Final ${g.awayScore}–${g.homeScore} · ${when}`;
  if (g.status === 'live') return `Live now${g.homeScore !== null && g.awayScore !== null ? ` · ${g.awayScore}–${g.homeScore}` : ''}`;
  return g.startTimeTba ? `${when} · time to be announced` : when;
}

export function searchHits(r: SiteSearchResult): SearchGroup[] {
  const groups: SearchGroup[] = [
    {
      kind: 'schools', title: 'Schools',
      items: r.schools.map((s) => ({
        key: `s-${s.id}`, href: `/schools/${s.id}`, title: s.name,
        sub: [[s.city, s.state].filter(Boolean).join(', '), TIER[s.tier]].filter(Boolean).join(' · ') || null,
      })),
    },
    { kind: 'teams', title: 'Teams', items: r.teams.map((t) => ({ key: `t-${t.id}`, href: `/teams/${t.id}`, ...teamWords(t) })) },
    {
      kind: 'players', title: 'Players',
      items: r.players.enabled ? r.players.items.map((p) => ({
        key: `p-${p.id}`, href: p.league === 'nfl' || p.league === 'nhl' ? `/stats/${p.league}/players/${p.id}` : `/players/${p.id}`, title: p.name,
        sub: [p.position, p.school ?? p.team?.name ?? 'Team not known', p.leagueLabel].filter(Boolean).join(' · '),
      })) : [],
    },
    { kind: 'games', title: 'Games', items: r.games.map((g) => ({ key: `g-${g.id}`, href: `/games/${g.id}`, title: gameTitle(g), sub: gameSub(g) })) },
  ];
  return groups.filter((g) => g.items.length > 0);
}
