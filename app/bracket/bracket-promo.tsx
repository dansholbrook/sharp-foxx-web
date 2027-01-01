'use client';

// THE PLAYOFF BRACKET CHALLENGE AROUND THE SITE, only while a bracket takes picks (open-today's
// `playoffBracket`: the bracket from the seeds until the first kickoff, then Second Chance from
// the last Wild Card final until the first Divisional kickoff). Absent, nothing here renders.
//   PlayoffBracketCard  the Play page, beside the other game cards. No fan data.
//   MyPlayoffBracket    My games (and home's My games band): one row, whether the fan's
//                       bracket is in, and a tap opens the page.
// The Play tile (play/six-games.tsx) and Today's games (play/today-checklist.tsx) read the
// same promo.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { etDateTime, getNflBracket, type NflBracket, type PlayoffBracketPromo } from '../api';
import { ComingArt } from '../play/coming-next';

const num = (n: number) => n.toLocaleString('en-US');
export const bracketCloseWords = (iso: string | null) =>
  iso ? `Picks close ${etDateTime(iso, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true })}.` : '';
export const bracketLine = (p: PlayoffBracketPromo) => (p.kind === 'second'
  ? `Second Chance: pick the last ${p.games} playoff games, from the Divisional round to the Big Game.`
  : `Pick all ${p.games} playoff games, from the Wild Card round to the Big Game.`);

export function PlayoffBracketCard({ promo }: { promo: PlayoffBracketPromo }) {
  return (
    <article className="pgame" aria-labelledby="pgame-bracket">
      <div className="pgame-art"><ComingArt k="brackets" /></div>
      <div className="pgame-body">
        <h3 id="pgame-bracket" className="pgame-name">{promo.kind === 'second' ? 'Playoff Bracket: Second Chance' : 'Playoff Bracket Challenge'}</h3>
        <p className="pgame-how">{bracketLine(promo)} Each round you get right is worth double the one before.</p>
        <p className="pgame-cost">Free. Up to {num(promo.maxPoints)} points. <span className="pgame-closes">{bracketCloseWords(promo.closesAt)}</span></p>
        <div className="pgame-foot">
          <Link href="/bracket" className="pubhome-btn-ghost pgame-btn">Make your picks</Link>
        </div>
      </div>
    </article>
  );
}

// Read only while `on` (open-today sent a promo). A failed read shows nothing.
// `inAny`: the fan has a bracket this season, open or not (so My games doesn't say "not in
// any games" to a fan whose first bracket is already playing while Second Chance is open).
export function useMyPlayoffBracket(token: string | null, on: boolean): { open: NflBracket | null; inAny: boolean } {
  const [b, setB] = useState<{ open: NflBracket | null; inAny: boolean }>({ open: null, inAny: false });
  useEffect(() => {
    if (!token || !on) { setB({ open: null, inAny: false }); return; }
    let live = true;
    getNflBracket(token).then((v) => {
      if (!live) return;
      // The one taking picks: Second Chance once it exists and is open, else the bracket.
      const open = [v.secondChance, v.bracket].find((x) => x?.status === 'open') ?? null;
      setB({ open, inAny: !!(v.bracket?.me || v.secondChance?.me) });
    }).catch(() => { /* the other games still show */ });
    return () => { live = false; };
  }, [token, on]);
  return b;
}

export function MyPlayoffBracket({ b }: { b: NflBracket }) {
  const me = b.me;
  const name = b.kind === 'second' ? 'Second Chance' : 'Playoff Bracket';
  const champ = me ? b.teams.find((t) => t.teamId === me.picks[13]) : undefined;
  const [head, line] = me
    ? [b.kind === 'second' ? 'Second Chance: your bracket is in' : 'Your bracket is in', `${champ ? `${champ.name} to win the Big Game. ` : ''}You can change it until the first kickoff.`]
    : [`Make your ${name === 'Playoff Bracket' ? 'playoff bracket' : 'Second Chance bracket'}`, bracketCloseWords(b.closesAt) || 'Picks close at the first kickoff.'];
  return (
    <section className="mygames-group" aria-label="Playoff Bracket">
      <h2 className="mygames-group-title">Playoff Bracket</h2>
      <Link href="/bracket" className={`surv-mine${me ? '' : ' surv-mine--due'}`}>
        <span><b>{head}</b><span>{line}</span></span>
        <span className="surv-mine__go" aria-hidden="true">→</span>
      </Link>
    </section>
  );
}
