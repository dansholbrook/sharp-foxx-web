'use client';

// /games/mine -- MY GAMES (2026-12-29). Every game the fan is in -- a bingo card, a Who
// Wins? pick, a square or a called shot -- grouped Live now, Coming up and Finished, each as the one
// game card. One read (GET /events/mine). Signed out, it sends the visitor to log in and
// back. (/my-games is the field reps' workspace and stays theirs.)
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getMyGames, getOpenToday, getWeeklySurvivor, MyGames, WeeklySurvivor } from '../../api';
import { MySurvivor } from '../../survivor/my-survivor';
import { MyPlayoffBracket, useMyPlayoffBracket } from '../../bracket/bracket-promo';
import { useAuth } from '../../auth-context';
import { fanError } from '../../fan-error';
import { loginHrefHere } from '../../safe-next';
import { MyGamesSections } from '../../my-games-sections';
import { useShotRefresh } from '../../shot/use-shot-refresh';

export default function MyGamesPage() {
  const router = useRouter();
  const { token } = useAuth();
  const [data, setData] = useState<MyGames | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => new Date());

  useEffect(() => {
    if (!token) { router.replace(loginHrefHere()); return; }
    let live = true;
    getMyGames(token)
      .then((d) => { if (live) setData(d); })
      .catch((e: unknown) => { if (live) setError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, [token, router]);

  // Weekly Survivor: asked for only when open-today says it is on. A failed read shows nothing.
  // The Playoff Bracket the same way: only while open-today says one takes picks.
  const [survivor, setSurvivor] = useState<WeeklySurvivor | null>(null);
  const [bracketOn, setBracketOn] = useState(false);
  const { open: bracket, inAny: inBracket } = useMyPlayoffBracket(token, bracketOn);
  useEffect(() => {
    if (!token) return;
    let live = true;
    getOpenToday()
      .then((r) => { if (live && r.kind === 'ok') setBracketOn(!!r.open.playoffBracket); return r; })
      .then((r) => (r.kind === 'ok' && r.open.survivor ? getWeeklySurvivor(token) : null))
      .then((s) => { if (live) setSurvivor(s); })
      .catch(() => { /* the other games still show */ });
    return () => { live = false; };
  }, [token]);

  useShotRefresh(data?.shots ?? [], () => { if (token) getMyGames(token).then(setData).catch(() => { /* the last read stays up */ }); }, 60_000);

  if (!token) return null;
  return (
    <div className="pubhome play">
      <main className="pubhome-main">
        <header className="play-head">
          <h1 className="play-title">My games</h1>
          <p className="pubhome-hero-sub">Every game you have a card, a pick{data?.shots ? ', a square or a shot' : ' or a square'} on.</p>
        </header>
        <section className="pubhome-section">
          {!data && !error && <p className="pubhome-muted" aria-live="polite">Loading your games…</p>}
          {error && <p className="error" role="alert">{fanError(error)}</p>}
          {bracket && <MyPlayoffBracket b={bracket} />}
          {survivor?.run?.me && <MySurvivor view={survivor} />}
          {data && <MyGamesSections data={data} now={now} inSurvivor={!!survivor?.run?.me || inBracket} />}
        </section>
      </main>
    </div>
  );
}
