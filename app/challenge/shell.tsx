'use client';

// What My Challenge, the standings and the rules share: the title, its dates, and the way between them.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import type { ChallengeRun } from '../api';
import { useAuth } from '../auth-context';
import { fanError } from '../fan-error';
import { ChallengeDevice } from './challenge-card';
import { addDays, CHECK_DAYS, dates, monthDay, PRIZES, TITLE } from './words';

const TABS = [['/challenge', 'My Challenge'], ['/challenge/standings', 'Standings'], ['/challenge/rules', 'Rules']] as const;

export function whenWords(run: ChallengeRun | null, next: ChallengeRun | null): string {
  const soon = next ? `The next one starts Monday, ${monthDay(next.startsOn)}.` : '';
  if (!run) return next ? `Starts Monday, ${monthDay(next.startsOn)}, and runs four weeks.` : 'The start date isn’t set yet.';
  if (run.state === 'on') return `Week ${run.week} of 4. ${dates(run)}.`;
  if (run.state === 'checking') return `The last day was ${monthDay(run.endsOn)}. Scores can still change until ${monthDay(addDays(run.endsOn, CHECK_DAYS))} if a result is corrected. ${soon}`;
  return `${dates(run)}. These standings are final. ${soon}`;
}

export function ChallengeShell({ title, when, children }: { title: string; when?: string; children: ReactNode }) {
  const pathname = usePathname(); const { token } = useAuth();
  return (
    <div className="pubhome play surv chal">
      <main className="pubhome-main">
        <header className="play-head">
          {title !== TITLE && <p className="chal-over">{TITLE}</p>}
          <h1 className="play-title">{title}</h1>
          {when && <p className="pubhome-hero-sub">{when}</p>}
        </header>
        <nav className="chal-tabs" aria-label={TITLE}>
          {TABS.map(([href, label]) => <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>{href === '/challenge' && !token ? 'How it works' : label}</Link>)}
        </nav>
        {children}
        {pathname !== '/challenge/rules' && <p className="surv-fine chal-prizes">{PRIZES}</p>}
      </main>
      <ChallengeDevice />
    </div>
  );
}

// One read, again every minute while the page is looked at. `off`: the API says 404, the switch is off.
export function useChallengeRead<T>(read: () => Promise<T>): { data: T | null; failed: string | null; off: boolean; again: () => void } {
  const [data, setData] = useState<T | null>(null); const [failed, setFailed] = useState<string | null>(null); const [off, setOff] = useState(false);
  const asked = useRef(0);
  const load = useCallback(async () => {
    const mine = ++asked.current;
    try { const d = await read(); if (mine === asked.current) { setData(d); setFailed(null); } } catch (e) {
      if (mine !== asked.current) return;
      const m = e instanceof Error ? e.message : String(e);
      if (/^404\b/.test(m)) setOff(true); else setFailed(m);
    }
  }, [read]);
  useEffect(() => {
    void load();
    const go = () => { if (!document.hidden) void load(); };
    const t = setInterval(go, 60_000); document.addEventListener('visibilitychange', go);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', go); };
  }, [load]);
  return { data, failed, off, again: () => void load() };
}

export const Loading = ({ failed, again }: { failed: string | null; again: () => void }) => (failed
  ? <div className="surv-stand"><p className="error" role="alert">{fanError(failed)}</p><button type="button" className="pubhome-btn-ghost" onClick={again}>Try again</button></div>
  : <p className="pubhome-muted" aria-live="polite">Loading…</p>);
