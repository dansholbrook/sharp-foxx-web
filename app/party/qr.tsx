'use client';

// The party's QR code, drawn from the API's path so it stays sharp at any size. The host's alone.
import { useEffect, useState } from 'react';
import { getPartyQr } from '../api';

export interface Qr { url: string; size: number; path: string }
// path: the link now. A reset link has a new one, and so a new code.
export function useQr(token: string | null, id: string, path: string | null): Qr | null {
  const [qr, setQr] = useState<Qr | null>(null);
  useEffect(() => {
    if (!token || !path) { setQr(null); return; }
    let live = true; setQr(null);
    getPartyQr(token, id).then((q) => { if (live) setQr(q); }).catch(() => { /* the link is shown either way */ });
    return () => { live = false; };
  }, [token, id, path]);
  return qr;
}
export function QrCode({ qr, label }: { qr: Qr; label: string }) {
  return (
    <svg className="party-qr" viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label={label}>
      <rect width="100%" height="100%" fill="#fff" /><path d={qr.path} fill="#000" shapeRendering="crispEdges" />
    </svg>
  );
}
