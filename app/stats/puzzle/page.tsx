'use client';
import { MakePictureButton } from '../../s/share-studio-on';

// /stats/puzzle -- GUESS THE PLAYER (job 3, GUESS_PLAYER_ENABLED on the API). One puzzle a
// day for everyone. The first clue is free; each wrong guess opens the next; six guesses.
// The answer stays on the server until the puzzle is solved or over (puzzle.service.ts).
// Progress is kept in this browser for today only (localStorage, keyed by the day), so a
// refresh does not lose it; nothing is sent anywhere but the guesses. No points.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStatsPuzzleToday, postStatsPuzzleGuess, StatsPuzzleClue, StatsPuzzleResult, StatsPuzzleToday } from '../../api';
import { useStatsHub } from '../stats-data';
import { PlayerPicker, StatsTrail } from '../stats-ui';

type Guess = { id: string; name: string };
const KEY = (day: string) => `sf-puzzle-${day}`;

export default function PuzzlePage() {
  const hub = useStatsHub();
  const [today, setToday] = useState<StatsPuzzleToday | null | undefined>(undefined);
  const [guesses, setGuesses] = useState<Guess[]>([]);
  const [result, setResult] = useState<StatsPuzzleResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!hub?.puzzle) return;
    let live = true;
    getStatsPuzzleToday().then(async (t) => {
      if (!live) return;
      setToday(t);
      if (!t.available) return;
      const saved: Guess[] = JSON.parse(localStorage.getItem(KEY(t.day)) ?? '[]');
      if (saved.length) {
        setGuesses(saved);
        try { const r = await postStatsPuzzleGuess(t.day, saved.map((g) => g.id)); if (live) setResult(r); } catch { /* yesterday's, or changed: start fresh */ }
      }
    }).catch(() => { if (live) setToday(null); });
    return () => { live = false; };
  }, [hub?.puzzle]);

  if (hub === null || hub?.puzzle === false || today === null) notFound();
  if (!hub || today === undefined) return <main className="stats-page"><p className="pubhome-muted">Loading…</p></main>;
  if (!today.available) return <main className="stats-page"><h1 className="stats-h1">Guess the Player</h1><p className="pubhome-muted">{today.note}</p></main>;

  const clues: StatsPuzzleClue[] = result?.clues ?? today.clues;
  const over = result?.over ?? false;
  const left = today.maxGuesses - guesses.length;

  async function guess(p: { id: string; name: string }) {
    if (!today || !today.available || over || busy || guesses.some((g) => g.id === p.id)) return;
    const next = [...guesses, { id: p.id, name: p.name }];
    setBusy(true); setErr(null);
    try {
      const r = await postStatsPuzzleGuess(today.day, next.map((g) => g.id));
      setGuesses(next); setResult(r);
      localStorage.setItem(KEY(today.day), JSON.stringify(next));
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  async function share() {
    if (!result?.share) return;
    const text = `${result.share}\n${location.origin}/stats/puzzle`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setCopied(true); }
    } catch { /* closed the share sheet */ }
  }

  const ansHref = result?.answer ? (today && today.available && (today.sport === 'nfl' || today.sport === 'nhl') ? `/stats/${today.sport}/players/${result.answer.id}` : `/players/${result.answer.id}`) : '#';
  return (
    <main className="stats-page puzzle-page">
      <StatsTrail crumbs={[{ href: '/stats', label: 'Stats' }, { label: 'Guess the Player' }]} />
      <header className="puzzle-head">
        <h1 className="stats-h1">Guess the Player</h1>
        <p className="puzzle-sub">#{today.number} · {new Date(`${today.day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })} · same puzzle for everyone today</p>
      </header>

      <ol className="puzzle-clues">
        {clues.map((c) => (
          <li key={c.n} className="puzzle-clue">
            <span className="puzzle-clue__n">Clue {c.n}</span>
            <span className="puzzle-clue__label">{c.label}</span>
            <p className="puzzle-clue__text">{c.text}</p>
          </li>
        ))}
        {!over && Array.from({ length: Math.max(0, 6 - clues.length) }, (_, i) => (
          <li key={`locked-${i}`} className="puzzle-clue puzzle-clue--locked" aria-label="Locked clue">
            <span className="puzzle-clue__n">Clue {clues.length + i + 1}</span><span className="puzzle-clue__label">Opens after a wrong guess</span>
          </li>
        ))}
      </ol>

      {guesses.length > 0 && (
        <ul className="puzzle-guesses" aria-label="Your guesses">
          {guesses.map((g, i) => {
            const ok = result?.results[i]?.correct;
            return <li key={g.id} className={ok ? 'puzzle-guess puzzle-guess--ok' : 'puzzle-guess'}>{ok ? '✓' : '✗'} {g.name}</li>;
          })}
        </ul>
      )}

      {!over && (
        <div className="puzzle-play">
          <PlayerPicker label={`Your guess (${left} left)`} chosen={null} onPick={(p) => guess({ id: p.id, name: p.name })} />
          {busy && <p className="pubhome-muted">Checking…</p>}
          {err && <p className="error">{err}</p>}
        </div>
      )}

      {/* NFL days (Mondays and Thursdays) and NHL days (Tuesdays and Saturdays), 2026-12-30: the answer's page is that league's. */}
      {over && result?.answer && (
        <section className={result.solved ? 'puzzle-end puzzle-end--won' : 'puzzle-end'}>
          <p className="puzzle-end__big">{result.solved ? `Got it in ${result.guessesUsed}!` : 'Out of guesses.'}</p>
          <p className="puzzle-end__ans">It was <Link href={ansHref}>{result.answer.name}</Link>{result.answer.team ? ` of ${result.answer.team.name}` : ''}.</p>
          <div className="puzzle-end__actions">
            <button type="button" className="pubhome-btn-primary" onClick={share}>{copied ? 'Copied' : 'Share your score'}</button>
            <Link href={ansHref} className="pubhome-btn-ghost">See the stats</Link>
            <MakePictureButton query={{ kind: 'brag_puzzle' }} label="Make a brag card" />
          </div>
          <p className="pubhome-muted">A new puzzle every day.</p>
        </section>
      )}
      <p className="stats-rule">{today.rule}</p>
    </main>
  );
}
