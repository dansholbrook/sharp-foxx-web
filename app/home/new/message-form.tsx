'use client';

// THE HOME PAGE'S TWO SHORT FORMS, on /help-build and /work-with-us. They go to admins
// (/messages) and nowhere else. `website` is a box no person sees: a program that fills in every
// box gives itself away. What a person typed is never lost to an error.
import Link from 'next/link';
import { FormEvent, ReactNode, useRef, useState } from 'react';
import { ApplyValidationError, sendSiteMessage, WorkRole } from '../../api';
import { deviceId } from '../../device-id';
import { fanError } from '../../fan-error';
import { STATES } from './states';

export const WORK_ROLES: [WorkRole, string][] = [
  ['correspondent', 'Cover local games'], ['sales', 'Sell local ads'], ['school', 'Work with schools'], ['video', 'Video and streaming'], ['tech', 'Tech and design'], ['other', 'Something else'],
];
const MAX = 2000;

export function MessageForm({ kind }: { kind: 'feedback' | 'work' }) {
  const opened = useRef(Date.now()); const form = useRef<HTMLFormElement>(null);
  const [v, setV] = useState({ name: '', email: '', state: '', role: '' as WorkRole | '', likes: '', changes: '', website: '' });
  const [wrong, setWrong] = useState<Record<string, string>>({}); const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); const [sent, setSent] = useState(false);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => { setV((o) => ({ ...o, [k]: e.target.value })); setWrong(({ [k]: _, ...rest }) => rest); };

  const show = (w: Record<string, string>) => { setWrong(w); requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()); };

  async function send(e: FormEvent) {
    e.preventDefault(); setError(null);
    const w: Record<string, string> = {};
    if (kind === 'feedback') { if (!v.likes.trim() && !v.changes.trim()) w.likes = 'Write something in one of the boxes.'; } else {
      if (!v.name.trim()) w.name = 'Enter your name.';
      if (!/^\S+@\S+\.\S+$/.test(v.email.trim())) w.email = 'Enter a valid email address.';
      if (!v.state) w.state = 'Choose your state.';
      if (!v.role) w.role = 'Choose the role that interests you.';
    }
    if (Object.keys(w).length) { show(w); return; }
    setBusy(true);
    const guard = { device: deviceId(), website: v.website, tookMs: Date.now() - opened.current };
    try {
      await sendSiteMessage(kind === 'feedback' ? { kind, name: v.name, likes: v.likes, changes: v.changes, ...guard } : { kind, name: v.name, email: v.email, state: v.state, role: v.role, ...guard });
      setSent(true);
    } catch (err) {
      if (err instanceof ApplyValidationError) {
        const w2 = Object.fromEntries(Object.entries(err.fieldErrors).filter(([, m]) => m?.length).map(([k, m]) => [k, m[0]]));
        show(w2); if (!Object.keys(w2).length) setError(err.message);
      } else setError(err instanceof Error && err.message.startsWith('429 ') ? err.message.slice(4) : err instanceof Error && err.message.startsWith('404') ? 'This form isn’t open right now.' : fanError(err instanceof Error ? err.message : 'Something went wrong.'));
    } finally { setBusy(false); }
  }

  if (sent) return (
    <div className="nmsg-done" role="status"><h2>{kind === 'feedback' ? 'Thank you. We got it.' : 'Thanks. We have your details.'}</h2>
      <p>{kind === 'feedback' ? 'A person on our team reads these.' : 'If a role opens that fits, we may email you.'}</p><Link href="/" className="pubhome-btn-primary-lg">Back to home</Link></div>
  );
  const box = (k: 'name' | 'email' | 'likes' | 'changes', label: string, input: (p: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode) => (
    <div className="field"><label htmlFor={`nmsg-${k}`}>{label}</label>{input({ id: `nmsg-${k}`, 'aria-invalid': !!wrong[k], 'aria-describedby': wrong[k] ? `nmsg-${k}-e` : undefined })}{wrong[k] && <p className="nmsg-wrong" id={`nmsg-${k}-e`}>{wrong[k]}</p>}</div>
  );
  return (
    <form ref={form} onSubmit={send} className="nmsg" noValidate>
      {kind === 'feedback' ? <>
        {box('likes', 'What do you like?', (p) => <textarea {...p} rows={4} maxLength={MAX} value={v.likes} onChange={set('likes')} />)}
        {box('changes', 'What should we change?', (p) => <textarea {...p} rows={4} maxLength={MAX} value={v.changes} onChange={set('changes')} />)}
        {box('name', 'Your name (optional)', (p) => <input {...p} maxLength={80} autoComplete="name" value={v.name} onChange={set('name')} />)}
      </> : <>
        {box('name', 'Name', (p) => <input {...p} maxLength={80} autoComplete="name" value={v.name} onChange={set('name')} />)}
        {box('email', 'Email', (p) => <input {...p} type="email" inputMode="email" maxLength={254} autoComplete="email" value={v.email} onChange={set('email')} />)}
        <div className="field"><label htmlFor="nmsg-state">State</label>
          <select id="nmsg-state" aria-invalid={!!wrong.state} autoComplete="address-level1" value={v.state} onChange={set('state')}><option value="">Choose your state</option>{STATES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>{wrong.state && <p className="nmsg-wrong">{wrong.state}</p>}</div>
        <fieldset className="nmsg-roles"><legend>Which role interests you?</legend>
          {WORK_ROLES.map(([k, n]) => <label key={k}><input type="radio" name="role" value={k} checked={v.role === k} aria-invalid={!!wrong.role} onChange={set('role')} />{n}</label>)}{wrong.role && <p className="nmsg-wrong">{wrong.role}</p>}</fieldset>
      </>}
      <div className="nmsg-trap" aria-hidden="true"><label>Leave this empty<input tabIndex={-1} autoComplete="off" name="website" value={v.website} onChange={set('website')} /></label></div>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="pubhome-btn-primary-lg" disabled={busy}>{busy ? 'Sending…' : kind === 'feedback' ? 'Send it' : 'I’m interested'}</button>
    </form>
  );
}
