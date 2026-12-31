'use client';

// SHARE, COPY LINK, SAVE PICTURE (2026-12-30): the three ways a creation leaves SharpFoxx.
// Share opens the phone's own share menu (navigator.share), with the picture attached where
// the phone can take a file (so it goes straight into a story) and the link always. Where
// there is no share menu (most desktops), Copy link and Save picture are the ways out.
// Each use is counted once per device per day (GET /share/c/:code?ev=...).
import { useState } from 'react';
import { getShareCreation } from '../api';
import { deviceId } from '../device-id';

export const shareUrl = (code: string) => `${window.location.origin}/s/${code}`;
export const imageUrl = (code: string, size: 'square' | 'tall') => `/s/${code}/image/${size}`;

function count(code: string, token: string | null, ev: 'share' | 'copy' | 'save') {
  const d = deviceId();
  if (d) getShareCreation(code, token, { ev, d }).catch(() => { /* a count is never worth an error */ });
}

export function ShareActions({ code, title, token, primary = true }: { code: string; title: string; token: string | null; primary?: boolean }) {
  const [note, setNote] = useState<string | null>(null);
  const flash = (t: string) => { setNote(t); window.setTimeout(() => setNote(null), 2500); };

  async function share() {
    const url = shareUrl(code);
    if (!navigator.share) { await copy(); return; }
    try {
      let files: File[] | undefined;
      try {
        const blob = await (await fetch(imageUrl(code, 'tall'))).blob();
        const f = new File([blob], `sharpfoxx-${code}.png`, { type: 'image/png' });
        if (navigator.canShare?.({ files: [f] })) files = [f];
      } catch { /* the link alone is fine */ }
      await navigator.share(files ? { title, text: `${title} · SharpFoxx`, url, files } : { title, text: `${title} · SharpFoxx`, url });
      count(code, token, 'share');
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') flash('Could not open the share menu. Try Copy link.');
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl(code));
      count(code, token, 'copy');
      flash('Link copied');
    } catch {
      flash(shareUrl(code));
    }
  }
  function save(size: 'square' | 'tall') {
    const a = document.createElement('a');
    a.href = imageUrl(code, size);
    a.download = `sharpfoxx-${code}-${size}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    count(code, token, 'save');
  }

  return (
    <div className="share-actions">
      <button type="button" className={primary ? 'pubhome-btn-primary' : 'pubhome-btn-ghost'} onClick={share}>Share</button>
      <button type="button" className="pubhome-btn-ghost" onClick={copy}>Copy link</button>
      <button type="button" className="pubhome-btn-ghost" onClick={() => save('square')}>Save picture</button>
      <button type="button" className="pubhome-btn-ghost share-actions__quiet" onClick={() => save('tall')}>Story size</button>
      <span className="share-actions__note" role="status" aria-live="polite">{note}</span>
    </div>
  );
}
