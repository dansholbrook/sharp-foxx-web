'use client';

// SHARE STUDIO, THE MAKING PAGE (2026-12-30), behind SHARE_STUDIO_ENABLED. A signed-in fan
// picks what to make, the players or teams, a short title and (for a leaderboard) their own
// weights. The preview is the server's: POST /share/preview builds the same snapshot the
// picture will print, from stored stats or the fan's own settled results. "Make it" saves it
// and opens its public page, where the Share menu, Copy link and Save picture are.
//
// Opened from a Share button with the subject already in: ?kind=player&player=<id>,
// ?kind=compare_players&a=&b=, ?kind=compare_teams&a=&b=, ?kind=leaderboard&sport=,
// ?kind=brag_bingo&card=, ?kind=brag_picks&date=, ?kind=brag_puzzle.
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { createShare, getShareBragOptions, previewShare, ShareBragOptions, ShareKind, ShareSnapshot, ShareSpec } from '../../api';
import { useAuth } from '../../auth-context';
import { joinHref, loginHref } from '../../safe-next';
import { PlayerPicker, TeamPicker } from '../../stats/stats-ui';
import { useShareStudioOn } from '../../s/share-studio-on';
import { asOfWords } from '../../s/share-art';

const TITLE_MAX = 40;
const KINDS: { kind: ShareKind | 'brag'; label: string; what: string }[] = [
  { kind: 'player', label: 'Player card', what: 'One player\'s season in big numbers.' },
  { kind: 'compare_players', label: 'Two players', what: 'Head to head, and fans vote.' },
  { kind: 'compare_teams', label: 'Two teams', what: 'Head to head, and fans vote.' },
  { kind: 'top5', label: 'Top 5', what: 'Your five, in your order.' },
  { kind: 'starting5', label: 'Starting five', what: 'Five players and their combined stats.' },
  { kind: 'leaderboard', label: 'Leaderboard', what: 'Rank players by your own stat weights.' },
  { kind: 'brag', label: 'Brag card', what: 'A bingo win, a night of picks or a puzzle score.' },
];
const STATS = [
  ['points', 'Points'], ['rebounds', 'Rebounds'], ['assists', 'Assists'], ['steals', 'Steals'], ['blocks', 'Blocks'],
  ['threes', 'Threes made'], ['fgPct', 'Field goal %'], ['threePct', 'Three-point %'], ['tsPct', 'True shooting %'],
] as const;
type WeightKey = 'points' | 'rebounds' | 'assists' | 'steals' | 'blocks' | 'threes' | 'turnovers';
const WEIGHTS: [WeightKey, string][] = [['points', 'Points'], ['rebounds', 'Rebounds'], ['assists', 'Assists'], ['steals', 'Steals'], ['blocks', 'Blocks'], ['threes', 'Threes'], ['turnovers', 'Turnovers']];
type Pick = { id: string; name: string };

export default function Page() {
  return <Suspense fallback={<main className="share-studio"><p className="share-page__muted">Loading…</p></main>}><Studio /></Suspense>;
}

function Studio() {
  const on = useShareStudioOn();
  const { token } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const first = (params.get('kind') ?? 'player') as ShareKind;
  const [kind, setKind] = useState<ShareKind | 'brag'>(first.startsWith('brag_') ? 'brag' : first);
  const [title, setTitle] = useState('');
  const [one, setOne] = useState<Pick | null>(params.get('player') ? { id: params.get('player')!, name: '' } : null);
  const [a, setA] = useState<Pick | null>(params.get('a') ? { id: params.get('a')!, name: '' } : null);
  const [b, setB] = useState<Pick | null>(params.get('b') ? { id: params.get('b')!, name: '' } : null);
  const [list, setList] = useState<Pick[]>([]);
  const [stat, setStat] = useState<string>('points');
  const [sport, setSport] = useState(params.get('sport') ?? 'nba');
  const [weights, setWeights] = useState<Record<WeightKey, number>>({ points: 1, rebounds: 1, assists: 1, steals: 0, blocks: 0, threes: 0, turnovers: 0 });
  const [brag, setBrag] = useState<ShareSpec | null>(null);
  const [options, setOptions] = useState<ShareBragOptions | null>(null);
  const [preview, setPreview] = useState<{ snapshot: ShareSnapshot; statsAsOf: string | null; titleProblem: string | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // A brag needs the fan's own results; the puzzle's guesses are in this browser.
  useEffect(() => {
    if (!token || kind !== 'brag') return;
    getShareBragOptions(token).then((o) => {
      setOptions(o);
      if (brag) return;
      const card = params.get('card'), date = params.get('date');
      if (first === 'brag_bingo' && card) setBrag({ kind: 'brag_bingo', cardId: card });
      else if (first === 'brag_picks' && date) setBrag({ kind: 'brag_picks', date });
      else if (first === 'brag_puzzle' && o.puzzle) { const g = puzzleGuesses(o.puzzle.day); if (g) setBrag({ kind: 'brag_puzzle', day: o.puzzle.day, guesses: g }); }
    }).catch((e) => setErr(e.message));
  }, [token, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const spec: ShareSpec | null = useMemo(() => {
    switch (kind) {
      case 'player': return one ? { kind, playerId: one.id } : null;
      case 'compare_players': case 'compare_teams': return a && b && a.id !== b.id ? { kind, a: a.id, b: b.id } : null;
      case 'top5': return list.length === 5 ? { kind, stat, playerIds: list.map((p) => p.id) } : null;
      case 'starting5': return list.length === 5 ? { kind, playerIds: list.map((p) => p.id) } : null;
      case 'leaderboard': return { kind, sport, weights };
      case 'brag': return brag;
      default: return null;
    }
  }, [kind, one, a, b, list, stat, sport, weights, brag]);

  // The server's preview, a moment after the last change.
  useEffect(() => {
    setPreview(null); setErr(null);
    if (!token || !spec) return;
    const t = setTimeout(() => {
      previewShare(token, title || 'Preview', spec).then((p) => {
        setPreview({ ...p, titleProblem: title ? p.titleProblem : null });
        // A player or pair that came in the link has no name yet: take it from the server's preview.
        const sn = p.snapshot;
        if (sn.player) setOne((o) => (o && !o.name ? { id: o.id, name: sn.player!.name } : o));
        if (sn.compare) {
          setA((o) => (o && !o.name ? { id: o.id, name: sn.compare!.a.name } : o));
          setB((o) => (o && !o.name ? { id: o.id, name: sn.compare!.b.name } : o));
        }
      }, (e: Error) => setErr(e.message));
    }, 350);
    return () => clearTimeout(t);
  }, [token, spec, title]);

  if (on === false) return <main className="share-studio"><h1 className="share-page__title">Share Studio isn&apos;t open yet</h1></main>;
  if (!token) {
    const here = typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/share/new';
    return (
      <main className="share-studio">
        <h1 className="share-page__title">Make something to share</h1>
        <p className="share-page__muted">Player cards, head to heads, top 5s and more. Free with a SharpFoxx account.</p>
        <div className="share-actions">
          <Link href={joinHref(here)} className="pubhome-btn-primary">Join free</Link>
          <Link href={loginHref(here)} className="pubhome-btn-ghost">Log in</Link>
        </div>
      </main>
    );
  }

  const make = async () => {
    if (!spec) return;
    setBusy(true); setErr(null);
    try {
      const r = await createShare(token, title, spec);
      router.push(`/s/${r.code}`);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const addTo = (p: Pick) => setList((l) => (l.some((x) => x.id === p.id) || l.length >= 5 ? l : [...l, p]));
  const move = (i: number, d: -1 | 1) => setList((l) => { const n = [...l]; const j = i + d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const titleLeft = TITLE_MAX - title.length;

  return (
    <main className="share-studio">
      <h1 className="share-page__title">Make something to share</h1>
      <p className="share-page__muted">Pick what to make. The numbers come from this season&apos;s box scores; you pick the players, the title and any weights.</p>
      <div className="share-kinds" role="tablist" aria-label="What to make">
        {KINDS.map((k) => (
          <button key={k.kind} type="button" role="tab" aria-selected={kind === k.kind} className={`share-kind${kind === k.kind ? ' share-kind--on' : ''}`}
            onClick={() => { setKind(k.kind); setList([]); setBrag(null); }}>
            <strong>{k.label}</strong><span>{k.what}</span>
          </button>
        ))}
      </div>

      <div className="share-studio__grid">
        <section className="share-studio__form" aria-label="Details">
          {kind === 'player' && <PlayerPicker label="Player" chosen={one} onPick={(p) => setOne({ id: p.id, name: p.name })} />}
          {kind === 'compare_players' && <>
            <PlayerPicker label="First player" chosen={a} onPick={(p) => setA({ id: p.id, name: p.name })} />
            <PlayerPicker label="Second player" chosen={b} onPick={(p) => setB({ id: p.id, name: p.name })} />
          </>}
          {kind === 'compare_teams' && <>
            <TeamPicker label="First team" chosen={a} onPick={(t) => setA({ id: t.id, name: t.name })} />
            <TeamPicker label="Second team" chosen={b} onPick={(t) => setB({ id: t.id, name: t.name })} />
          </>}
          {(kind === 'top5' || kind === 'starting5') && <>
            {kind === 'top5' && (
              <label className="share-field"><span>Number shown</span>
                <select value={stat} onChange={(e) => setStat(e.target.value)}>{STATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              </label>
            )}
            {list.length < 5 && <PlayerPicker label={`Add player ${list.length + 1} of 5${kind === 'starting5' ? ' (one league)' : ''}`} chosen={null} onPick={(p) => addTo({ id: p.id, name: p.name })} />}
            <ol className="share-five">
              {list.map((p, i) => (
                <li key={p.id}>
                  <span>{p.name}</span>
                  {kind === 'top5' && <>
                    <button type="button" aria-label={`Move ${p.name} up`} onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
                    <button type="button" aria-label={`Move ${p.name} down`} onClick={() => move(i, 1)} disabled={i === list.length - 1}>↓</button>
                  </>}
                  <button type="button" aria-label={`Remove ${p.name}`} onClick={() => setList((l) => l.filter((x) => x.id !== p.id))}>✕</button>
                </li>
              ))}
            </ol>
          </>}
          {kind === 'leaderboard' && <>
            <label className="share-field"><span>League</span>
              <select value={sport} onChange={(e) => setSport(e.target.value)}>
                <option value="nba">NBA</option><option value="mens-college-basketball">Men&apos;s college (Division I)</option>
              </select>
            </label>
            <fieldset className="share-weights">
              <legend>Your weights (per game; minus counts against)</legend>
              {WEIGHTS.map(([k, l]) => (
                <label key={k}>
                  <span>{l}</span>
                  <input type="range" min={-3} max={3} step={0.5} value={weights[k]} onChange={(e) => setWeights((w) => ({ ...w, [k]: Number(e.target.value) }))} />
                  <output>{weights[k] > 0 ? `+${weights[k]}` : weights[k]}</output>
                </label>
              ))}
            </fieldset>
          </>}
          {kind === 'brag' && <BragChoices options={options} chosen={brag} onChoose={setBrag} />}

          <label className="share-field">
            <span>Title <em className={titleLeft < 0 ? 'share-over' : ''}>{titleLeft} left</em></span>
            <input type="text" value={title} maxLength={TITLE_MAX + 10} placeholder="Short and clean, like “Wemby is him”" onChange={(e) => setTitle(e.target.value)} />
          </label>
          {preview?.titleProblem && <p className="error">{preview.titleProblem}</p>}
          {err && <p className="error">{err}</p>}
          <button type="button" className="pubhome-btn-primary share-studio__make" disabled={!spec || !preview || !title.trim() || titleLeft < 0 || !!preview?.titleProblem || busy} onClick={make}>
            {busy ? 'Making…' : 'Make it'}
          </button>
          <p className="share-page__fine">Your display name goes on it, never your email. Anyone with the link can see it; you can delete it any time from Your Stats.</p>
        </section>
        <section className="share-studio__preview" aria-label="Preview" aria-live="polite">
          {preview ? <Preview title={title || 'Your title'} s={preview.snapshot} asOf={preview.statsAsOf} /> : <p className="share-page__muted">{spec ? 'Building the preview…' : 'Pick the details and the preview shows here.'}</p>}
        </section>
      </div>
    </main>
  );
}

function puzzleGuesses(day: string): string[] | null {
  try {
    const g: { id: string }[] = JSON.parse(localStorage.getItem(`sf-puzzle-${day}`) ?? '[]');
    return g.length ? g.map((x) => x.id) : null;
  } catch { return null; }
}

function BragChoices({ options, chosen, onChoose }: { options: ShareBragOptions | null; chosen: ShareSpec | null; onChoose: (s: ShareSpec) => void }) {
  if (!options) return <p className="share-page__muted">Looking up your results…</p>;
  const g = options.puzzle ? puzzleGuesses(options.puzzle.day) : null;
  const is = (s: ShareSpec) => JSON.stringify(s) === JSON.stringify(chosen);
  const none = !options.bingo.length && !options.picks.length && !g;
  return (
    <div className="share-brags">
      <p className="share-page__fine">Brag cards show real results from your own account only.</p>
      {none && <p className="share-page__muted">Nothing to brag about yet. Win a bingo card, finish a night of Who Wins? picks, or play today&apos;s Guess the Player.</p>}
      {options.bingo.map((x) => { const s: ShareSpec = { kind: 'brag_bingo', cardId: x.cardId }; return (
        <button key={x.cardId} type="button" className={`share-brag${is(s) ? ' share-brag--on' : ''}`} onClick={() => onChoose(s)}>
          <strong>Bingo · +{x.points} pts</strong><span>{x.game} · {x.day}</span>
        </button>); })}
      {options.picks.map((x) => { const s: ShareSpec = { kind: 'brag_picks', date: x.date }; return (
        <button key={x.date} type="button" className={`share-brag${is(s) ? ' share-brag--on' : ''}`} onClick={() => onChoose(s)}>
          <strong>Who Wins? · {x.right} of {x.total} right</strong><span>{x.date}</span>
        </button>); })}
      {g && options.puzzle && (() => { const s: ShareSpec = { kind: 'brag_puzzle', day: options.puzzle.day, guesses: g }; return (
        <button type="button" className={`share-brag${is(s) ? ' share-brag--on' : ''}`} onClick={() => onChoose(s)}>
          <strong>Guess the Player · today</strong><span>{options.puzzle.day}</span>
        </button>); })()}
    </div>
  );
}

// The preview: the same snapshot the picture prints, as a page block.
function Preview({ title, s, asOf }: { title: string; s: ShareSnapshot; asOf: string | null }) {
  return (
    <div className="share-preview">
      <div className="share-preview__title">{title}</div>
      <div className="share-preview__head">{s.headline}</div>
      {s.player && <>
        <div className="share-preview__name">{s.player.name}</div>
        <div className="share-preview__big">{s.player.big.map((x) => <span key={x.label}><b>{x.value}</b>{x.label}</span>)}</div>
        <div className="share-preview__more">{s.player.more.map((x) => <span key={x.label}><b>{x.value}</b>{x.label}</span>)}</div>
      </>}
      {s.compare && <table className="share-preview__cmp"><thead><tr><th>{s.compare.a.name}</th><th /><th>{s.compare.b.name}</th></tr></thead>
        <tbody>{s.compare.rows.map((r) => <tr key={r.label}><td className={r.better === 'a' ? 'is-better' : ''}>{r.a}</td><th scope="row">{r.label}</th><td className={r.better === 'b' ? 'is-better' : ''}>{r.b}</td></tr>)}</tbody></table>}
      {s.list && <ol className="share-preview__list">{s.list.rows.map((r) => <li key={r.id}><span>{r.name}</span><b>{r.value}</b></li>)}</ol>}
      {s.five && <>
        <div className="share-preview__big">{s.five.combined.slice(0, 3).map((x) => <span key={x.label}><b>{x.value}</b>{x.label} combined</span>)}</div>
        <ol className="share-preview__list">{s.five.players.map((p) => <li key={p.id}><span>{p.name}</span><small>{p.line}</small></li>)}</ol>
      </>}
      {s.brag && <div className="share-preview__brag"><b>{s.brag.big}</b><span>{s.brag.bigLabel}</span>{s.brag.lines.map((l) => <small key={l}>{l}</small>)}</div>}
      {(s.list?.note || s.five?.note || s.compare?.note) && <p className="share-page__fine">{s.list?.note ?? s.five?.note ?? s.compare?.note}</p>}
      {asOf && <p className="share-page__fine">{asOfWords({ statsAsOf: asOf, kind: s.kind })}</p>}
    </div>
  );
}
