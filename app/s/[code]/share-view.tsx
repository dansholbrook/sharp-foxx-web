'use client';

// THE PUBLIC PAGE OF ONE CREATION (2026-12-30), behind SHARE_STUDIO_ENABLED (off: the API
// 404s and this shows "not found"). No account needed to see it. It shows the picture
// itself (so what was shared is exactly what is here), who made it (display name only), the
// date its stats are from, and "Make your own".
//
// SIGN-UPS COME BACK HERE: "Join free" goes to /join?next=/s/<code>?joined=1, and on landing
// back the page credits the sign-up to this creation (POST /share/c/:code/joined; the API
// counts it only for an account made in the last two hours, once per fan).
// Comparisons take votes: one per signed-in fan, and a fan may change sides.
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import {
  deleteShare, getShareCreation, joinedFromShare, reportShare, ShareCreation, ShareVotes, voteShare,
} from '../../api';
import { useAuth } from '../../auth-context';
import { deviceId } from '../../device-id';
import { joinHref, loginHref } from '../../safe-next';
import { asOfWords } from '../share-art';
import { imageUrl, ShareActions } from '../share-actions';

export function ShareView({ code }: { code: string }) {
  return <Suspense fallback={<main className="share-page"><p className="share-page__muted">Loading…</p></main>}><View code={code} /></Suspense>;
}

function View({ code }: { code: string }) {
  const { token } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const [c, setC] = useState<ShareCreation | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [welcome, setWelcome] = useState(false);
  const counted = useRef(false);

  useEffect(() => {
    let off = false;
    const d = deviceId();
    // The first read counts the open (once per device per day); later reads (after sign-in) don't.
    const track = !counted.current && d ? { ev: 'open' as const, d } : undefined;
    counted.current = true;
    getShareCreation(code, token, track).then((x) => { if (!off) setC(x); }, (e: Error) => { if (!off) setErr(e.message); });
    return () => { off = true; };
  }, [code, token]);

  // Back from /join: credit the sign-up, then drop ?joined=1 from the address.
  useEffect(() => {
    if (!token || params.get('joined') !== '1') return;
    joinedFromShare(token, code).then((r) => setWelcome(r.credited)).catch(() => {});
    router.replace(`/s/${code}`, { scroll: false });
  }, [token, params, code, router]);

  if (err) {
    const gone = err.startsWith('410');
    return (
      <main className="share-page">
        <h1 className="share-page__title">{gone ? 'This was taken down' : 'Nothing here'}</h1>
        <p className="share-page__muted">{gone ? 'It broke our rules for what fans can post.' : 'This creation was deleted, or the link is wrong.'}</p>
        <Link href={token ? '/share/new' : joinHref('/share/new')} className="pubhome-btn-primary">Make your own</Link>
      </main>
    );
  }
  if (!c) return <main className="share-page"><p className="share-page__muted">Loading…</p></main>;

  const made = new Date(c.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const back = `/s/${c.code}`;
  return (
    <main className="share-page">
      {welcome && (
        <div className="share-page__welcome" role="status">
          <strong>Welcome to SharpFoxx.</strong> Make your own card, comparison or top 5 in a minute.
          <Link href="/share/new" className="pubhome-btn-primary">Make your own</Link>
        </div>
      )}
      <div className="share-page__grid">
        <div className="share-page__art">
          {/* eslint-disable-next-line @next/next/no-img-element -- the server-drawn picture, as shared */}
          <img src={imageUrl(c.code, 'square')} width={1080} height={1080} alt={`${c.title}: ${c.snapshot.headline}`} />
        </div>
        <div className="share-page__side">
          <h1 className="share-page__title">{c.title}</h1>
          <p className="share-page__meta">
            Made by <strong>{c.by}</strong> · {made}
            {c.statsAsOf && <><br />{asOfWords(c)}</>}
          </p>
          {c.votes && c.snapshot.compare && (
            <Vote code={c.code} token={token} votes={c.votes} a={c.snapshot.compare.a.name} b={c.snapshot.compare.b.name} back={back} />
          )}
          <ShareActions code={c.code} title={c.title} token={token} />
          <div className="share-page__make">
            <p><strong>Make your own.</strong> Player cards, head to heads, top 5s, starting fives and leaderboards with your own weights. Free.</p>
            <Link href={token ? '/share/new' : joinHref(`${back}?joined=1`)} className="pubhome-btn-primary">
              {token ? 'Make your own' : 'Join free and make your own'}
            </Link>
            {c.snapshot.link && <Link href={c.snapshot.link} className="pubhome-btn-ghost">See the stats</Link>}
          </div>
          <p className="share-page__fine">
            {c.kind.startsWith('brag_')
              ? 'A real result from this fan\'s own SharpFoxx account. Points have no cash value.'
              : 'Every number is from the box scores SharpFoxx holds; the fan picked the players, the title and any weights.'}
          </p>
          <Owner c={c} token={token} back={back} />
        </div>
      </div>
    </main>
  );
}

function Vote({ code, token, votes, a, b, back }: { code: string; token: string | null; votes: ShareVotes; a: string; b: string; back: string }) {
  const [v, setV] = useState(votes);
  const [err, setErr] = useState<string | null>(null);
  const total = v.a + v.b;
  const pctOf = (n: number) => (total ? Math.round((100 * n) / total) : 0);
  const router = useRouter();
  async function cast(side: 'a' | 'b') {
    if (!token) { router.push(loginHref(back)); return; }
    setErr(null);
    try { setV(await voteShare(token, code, side)); } catch (e) { setErr((e as Error).message); }
  }
  const shown = v.mine !== null;
  return (
    <section className="share-vote" aria-label="Vote">
      <h2 className="share-vote__q">Who&apos;s better?</h2>
      <div className="share-vote__opts">
        {(['a', 'b'] as const).map((s) => (
          <button key={s} type="button" aria-pressed={v.mine === s}
            className={`share-vote__opt${v.mine === s ? ' share-vote__opt--mine' : ''}`} onClick={() => cast(s)}>
            <span className="share-vote__name">{s === 'a' ? a : b}</span>
            {shown && <span className="share-vote__pct">{pctOf(v[s])}%</span>}
            {shown && <span className="share-vote__bar" style={{ width: `${pctOf(v[s])}%` }} aria-hidden />}
          </button>
        ))}
      </div>
      <p className="share-vote__note">
        {!token
          ? <><Link href={loginHref(back)}>Log in</Link> or <Link href={joinHref(`${back}?joined=1`)}>join free</Link> to vote and see the results. One vote per fan.</>
          : shown ? `${total} vote${total === 1 ? '' : 's'} · one per fan; tap the other to change yours.` : 'Tap one to vote and see the results. One vote per fan.'}
      </p>
      {err && <p className="error">{err}</p>}
    </section>
  );
}

// The fan's own: delete. Anyone else signed in: report. Signed out: log in to report.
function Owner({ c, token, back }: { c: ShareCreation; token: string | null; back: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<'offensive' | 'wrong' | 'spam' | 'other'>('offensive');
  const [done, setDone] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (c.mine && token) {
    return (
      <div className="share-page__owner">
        <button type="button" className="share-page__link" onClick={async () => {
          if (!window.confirm('Delete this for good? The link will stop working.')) return;
          try {
            if (c.ownId) await deleteShare(token, c.ownId);
            router.push('/stats#my-creations');
          } catch (e) { setErr((e as Error).message); }
        }}>Delete this</button>
        {err && <p className="error">{err}</p>}
      </div>
    );
  }
  if (!token) return <div className="share-page__owner"><Link className="share-page__link" href={loginHref(back)}>Report</Link></div>;
  if (done) return <p className="share-page__fine" role="status">{done}</p>;
  return (
    <div className="share-page__owner">
      {!open ? (
        <button type="button" className="share-page__link" onClick={() => setOpen(true)}>Report</button>
      ) : (
        <form className="share-report" onSubmit={async (e) => {
          e.preventDefault();
          try { await reportShare(token, c.code, reason); setDone('Thanks. Our team will look at it.'); } catch (x) { setErr((x as Error).message); }
        }}>
          <label htmlFor="share-reason">What&apos;s wrong with it?</label>
          <select id="share-reason" value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>
            <option value="offensive">Offensive or hateful</option>
            <option value="wrong">Wrong or misleading</option>
            <option value="spam">Spam</option>
            <option value="other">Something else</option>
          </select>
          <button type="submit" className="pubhome-btn-ghost">Send report</button>
          <button type="button" className="share-page__link" onClick={() => setOpen(false)}>Cancel</button>
          {err && <p className="error">{err}</p>}
        </form>
      )}
    </div>
  );
}
