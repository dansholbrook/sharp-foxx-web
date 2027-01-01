'use client';

// /print/code/[code] -- A TRACKED CODE'S QR, to print or download (admin). The same page as
// /print/sign/[code] (a gym sign) for a code with no game on it, plus a PNG for a flyer or a slide.
import { useEffect, useState } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { getTrackingArtwork, TrackingArtwork } from '../../../api';
import { useAuth } from '../../../auth-context';
import { AccessDenied } from '../../../nav';
import { canAccess } from '../../../roles';
import { loginHrefHere } from '../../../safe-next';

const PNG_WIDTH = 2000;   // about 500 dots an inch at the sign's own 100 mm

function save(href: string, filename: string) {
  const a = document.createElement('a'); a.href = href; a.download = filename; a.click();
}

export default function PrintCodePage() {
  const { code } = useParams<{ code: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const { token, user } = useAuth();
  const allowed = canAccess(user?.roles ?? [], pathname);
  const [art, setArt] = useState<TrackingArtwork | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) { router.replace(loginHrefHere()); return; }
    if (!allowed) return;
    getTrackingArtwork(token, code).then(setArt, (e: unknown) => {
      const msg = e instanceof Error ? e.message : 'Could not load the code.';
      setError(msg.startsWith('404') ? 'No such code, or tracked links are off.' : msg);
    });
  }, [token, allowed, code, router]);

  if (!token) return null;
  if (!allowed) return <AccessDenied />;

  function svgUrl(a: TrackingArtwork) { return URL.createObjectURL(new Blob([a.svg], { type: 'image/svg+xml' })); }
  function downloadSvg() { if (!art) return; const u = svgUrl(art); save(u, art.filename); URL.revokeObjectURL(u); }
  async function downloadPng() {
    if (!art) return;
    const u = svgUrl(art);
    try {
      const img = new Image(); img.src = u; await img.decode();
      const c = document.createElement('canvas'); c.width = PNG_WIDTH; c.height = Math.round((PNG_WIDTH * img.naturalHeight) / img.naturalWidth);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      save(c.toDataURL('image/png'), art.filename.replace(/\.svg$/, '.png'));
    } catch { setError('This browser could not make the PNG. The SVG works everywhere.'); } finally { URL.revokeObjectURL(u); }
  }

  return (
    <main className="sign-print">
      <div className="sign-print__controls">
        <h1 className="sign-print__title">QR code {code.toUpperCase()}</h1>
        {error && <p className="error">{error}</p>}
        {art && (
          <>
            <div className="sign-print__actions">
              <button type="button" onClick={() => window.print()}>Print or save as PDF</button>
              <button type="button" onClick={downloadPng}>Download PNG</button>
              <button type="button" onClick={downloadSvg}>Download SVG</button>
            </div>
            <p className="sign-print__hint">PNG for a flyer or a slide, SVG for a print shop. It prints 100 mm wide at 100% scale.</p>
          </>
        )}
      </div>
      {art && <div className="sign-print__art" dangerouslySetInnerHTML={{ __html: art.svg.replace(/^<\?xml[^>]*>\s*/, '') }} />}
    </main>
  );
}
