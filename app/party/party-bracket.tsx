'use client';

// THE PLAYOFF BRACKET INSIDE A PARTY (2027-01-01). A party is a private group of the Playoff
// Bracket Challenge (API: bracket.module.ts provides BRACKET_GROUPS from parties/party-groups.service.ts):
// the same brackets, narrowed to the party's guests. Nothing to join: a guest who has a bracket
// is in the party's standings already; one who hasn't gets "Make your picks".
//   PartyBracket    the "Playoff bracket" section of the party page, for both brackets.
//   PartyBracketTv  the host's TV screen, when the host switches it to the bracket.
// HIDDEN UNTIL THE LOCK, as everywhere: before the first kickoff the API sends a count and no rows.
// ONLY WHEN BOTH ARE ON: with NFL_BRACKET_ENABLED off GET /brackets/nfl is a 404; with parties off
// the fan has no groups. Either way, or any failed read, usePartyBracket gives null and nothing shows.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { etDateTime, getNflBracket, getNflBracketStandings, type NflBracket, type NflBracketStandings } from '../api';

const REFRESH_MS = 60_000;
const num = (n: number) => n.toLocaleString('en-US');
const when = (iso: string | null) => (iso ? etDateTime(iso, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true }) : 'the first kickoff');

export interface PartyBracketOne { b: NflBracket; s: NflBracketStandings }

// Both brackets this season, each with the party's own standings; null while off or unknown.
export function usePartyBracket(token: string | null, partyId: string): PartyBracketOne[] | null {
  const [v, setV] = useState<PartyBracketOne[] | null>(null);
  const load = useCallback(async () => {
    if (!token) { setV(null); return; }
    try {
      const view = await getNflBracket(token);
      const mine = [view.bracket, view.secondChance].filter((b): b is NflBracket => !!b && b.status !== 'draft' && b.groups.some((g) => g.id === partyId));
      const out = await Promise.all(mine.map(async (b) => ({ b, s: await getNflBracketStandings(token, b.id, { group: partyId }) })));
      setV(out.length ? out : null);
    } catch { setV(null); }   // switched off (404), not a member (404), or a blip: no section
  }, [token, partyId]);
  useEffect(() => {
    void load();
    const t = setInterval(() => { if (!document.hidden) void load(); }, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);
  return v;
}

const label = (b: NflBracket) => (b.kind === 'second' ? 'Second Chance' : 'Bracket');
const brackets = (n: number) => `${num(n)} ${n === 1 ? 'bracket' : 'brackets'}`;

export function PartyBracket({ token, partyId }: { token: string; partyId: string }) {
  const all = usePartyBracket(token, partyId);
  if (!all) return null;
  return (
    <section className="pubhome-section pbrk" aria-labelledby="pbracket">
      <h2 id="pbracket" className="pubhome-section-title">Playoff bracket</h2>
      <p className="surv-fine">Everyone here who makes a playoff bracket is in this party&rsquo;s standings. Nothing to join.</p>
      {all.map(({ b, s }) => <One key={b.id} b={b} s={s} />)}
    </section>
  );
}

function One({ b, s }: { b: NflBracket; s: NflBracketStandings }) {
  const champ = (id: string | null) => b.teams.find((t) => t.teamId === id)?.shortName ?? '—';
  return (
    <div className="party-card pbrk-one">
      <h3 className="party-h3">{label(b)} <small>{b.status === 'open' ? 'Taking picks' : b.status === 'final' ? 'Final' : 'Playing'}</small></h3>
      {!s.closed ? (
        <>
          <p>{s.entries === 0 ? 'Nobody here has made one yet.' : `${brackets(s.entries)} in this party.`} Picks are hidden until they close at the first {b.kind === 'second' ? 'Divisional ' : ''}kickoff, {when(b.closesAt)}.</p>
          {b.status === 'open' && (b.me
            ? <p className="pbrk-in">Your bracket is in. <Link href="/bracket">See or change it</Link></p>
            : <Link href="/bracket" className="pubhome-btn-primary-lg party-wide">Make your picks</Link>)}
        </>
      ) : s.rows.length === 0 ? <p>Nobody here made one.</p> : (
        <>
          <ul className="surv-rows">{s.rows.map((r) => (
            <li key={r.entryId}><span><b><span className="party-place">{r.place}</span>{r.displayName}{r.isMe && ' (you)'}</b><span>Big Game: {champ(r.champion)}</span></span>
              <span className="surv-mark">{num(r.score)}</span></li>))}</ul>
          <p className="surv-fine">{brackets(s.entries)} in this party. <Link href="/bracket">Everyone&rsquo;s standings</Link></p>
        </>
      )}
    </div>
  );
}

// The TV: each bracket side by side, big, the top of the party's standings.
export function PartyBracketTv({ all }: { all: PartyBracketOne[] }) {
  return (
    <main className="ptv-bracket">
      <h1>Playoff bracket</h1>
      <div className="ptv-bracket__cols">
        {all.map(({ b, s }) => (
          <section key={b.id} className="ptv-side">
            <h2 className="ptv-bingo-head">{label(b)}</h2>
            {!s.closed
              ? <><p className="ptv-who">{brackets(s.entries)}</p><p className="ptv-mid">in this party. Picks are hidden until the first {b.kind === 'second' ? 'Divisional ' : ''}kickoff, {when(b.closesAt)}.</p>
                {b.status === 'open' && <p className="ptv-big">Make yours: sharpfoxx.com/bracket</p>}</>
              : s.rows.length === 0 ? <p className="ptv-mid">Nobody here made one.</p>
                : <ul className="ptv-list">{s.rows.slice(0, 8).map((r) => <li key={r.entryId}><span>{r.place}</span><b>{r.displayName}</b><em>{num(r.score)}</em></li>)}</ul>}
          </section>
        ))}
      </div>
    </main>
  );
}
