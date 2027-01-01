'use client';

// MESSAGES (admin, 2027-01-01): what people sent from the home page's two forms. Anything that
// looked like spam is under its own tab, never thrown away. Backend: /site-messages (admin only).
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { etDateTime, getSiteMessages, markSiteMessage, SiteMessage } from '../api';
import { useAuth } from '../auth-context';
import { WORK_ROLES } from '../home/new/message-form';
import { AccessDenied } from '../nav';
import { canAccess } from '../roles';
import { loginHrefHere } from '../safe-next';

const TABS = [['', 'All'], ['feedback', 'Help us build'], ['work', 'Work with us'], ['spam', 'Maybe spam']] as const;
type Tab = (typeof TABS)[number][0];

export default function MessagesPage() {
  const router = useRouter(); const pathname = usePathname(); const { token, user } = useAuth(); const allowed = canAccess(user?.roles ?? [], pathname);
  const [tab, setTab] = useState<Tab>(''); const [items, setItems] = useState<SiteMessage[] | null>(null); const [meta, setMeta] = useState({ more: false, unread: 0, suspect: 0 }); const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (before?: string) => {
    if (!token || !allowed) return;
    try {
      const r = await getSiteMessages(token, { kind: tab === 'spam' ? undefined : tab || undefined, suspect: tab === 'spam', before });
      setItems((had) => (before ? [...(had ?? []), ...r.items] : r.items)); setMeta(r); setError(null);
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load'); }
  }, [token, allowed, tab]);
  useEffect(() => { if (!token) router.replace(loginHrefHere()); }, [token, router]);
  useEffect(() => { setItems(null); void load(); }, [load]);
  async function mark(m: SiteMessage) {
    if (!token) return;
    try {
      const { read } = await markSiteMessage(token, m.id, !m.read);
      setItems((had) => had?.map((x) => (x.id === m.id ? { ...x, read } : x)) ?? null);
      if (tab !== 'spam') setMeta((o) => ({ ...o, unread: o.unread + (read ? -1 : 1) }));
    } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong'); }
  }

  if (!token) return null;
  if (!allowed) return <AccessDenied />;
  return (
    <main className="trk msgs">
      <h1>Messages</h1>
      <p className="muted">From the home page’s two forms. {meta.unread} unread.</p>
      {error && <div className="error">{error}</div>}
      <div className="msgs-tabs" role="group" aria-label="Which messages">{TABS.map(([k, n]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{n}{k === 'spam' && meta.suspect > 0 ? ` (${meta.suspect})` : ''}</button>)}</div>
      {!items && !error && <p className="muted">Loading…</p>}
      {items?.length === 0 && <p className="muted">Nothing here yet.</p>}
      <ul className="trk-rows">{items?.map((m) => (
        <li key={m.id} className={m.read ? 'is-read' : undefined}>
          <p className="trk-name"><b>{m.kind === 'work' ? 'Work with us' : 'Help us build'}</b> <span className="muted">{m.name ?? 'No name'} · {etDateTime(m.createdAt, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', zone: true })}</span></p>
          {m.kind === 'work' ? <p>{WORK_ROLES.find(([k]) => k === m.role)?.[1] ?? m.role}, {m.state}. <a href={`mailto:${m.email}`}>{m.email}</a></p>
            : <>{m.likes && <p className="msgs-text"><span className="muted">Likes: </span>{m.likes}</p>}{m.changes && <p className="msgs-text"><span className="muted">Change: </span>{m.changes}</p>}</>}
          <p className="trk-do"><button type="button" onClick={() => mark(m)}>{m.read ? 'Mark unread' : 'Mark read'}</button></p>
        </li>
      ))}</ul>
      {meta.more && items && <button type="button" onClick={() => load(items[items.length - 1].id)}>Show more</button>}
    </main>
  );
}
