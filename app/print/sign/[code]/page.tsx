'use client';

// ============================================================================
// /print/sign/[code] -- THE STAFF PRINT PAGE for one join code (one school, one game).
//
// The sign at FULL SIZE (the API's SVG is sized in millimetres, so it prints at its
// true size at 100% scale), the URL underneath on screen, and two actions: Print,
// which opens the browser's own print dialogue (where "Save as PDF" lives -- no PDF
// library), and Download SVG, for a print shop.
//
// PRINT CSS (globals.css, .sign-print): only the artwork prints. Everything else on
// the page, the site header included, is hidden by the print rules.
//
// The SVG is the API's, inserted as markup: the API builds it from fixed parts and
// XML-escapes every name in it (qr-artwork.ts), and this page adds nothing to it.
// ============================================================================
import { useEffect, useState } from 'react';
import { useParams, usePathname } from 'next/navigation';
import { useAuth } from '../../../auth-context';
import { AccessDenied } from '../../../nav';
import { canAccess } from '../../../roles';
import { getJoinArtwork, JoinArtwork } from '../../../api';

export default function PrintSignPage() {
  const { code } = useParams<{ code: string }>();
  const pathname = usePathname();
  const { token, user } = useAuth();
  const allowed = canAccess(user?.roles ?? [], pathname);
  const [art, setArt] = useState<JoinArtwork | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (!token || !allowed) return;
    getJoinArtwork(token, code).then(setArt, (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Could not load the sign.';
      if (msg.startsWith('403')) setDenied(true);
      else if (msg.startsWith('410')) setError('This code has been revoked. A revoked code is never printed.');
      else if (msg.startsWith('404')) setError('No such code.');
      else setError(msg);
    });
  }, [token, allowed, code]);

  if (!token) return null;
  if (!allowed || denied) return <AccessDenied />;

  function download() {
    if (!art) return;
    const href = URL.createObjectURL(new Blob([art.svg], { type: 'image/svg+xml' }));
    const a = document.createElement('a');
    a.href = href; a.download = art.filename; a.click();
    URL.revokeObjectURL(href);
  }

  return (
    <main className="sign-print">
      <div className="sign-print__controls">
        <h1 className="sign-print__title">Print sign {code.toUpperCase()}</h1>
        {art && <p className="sign-print__meta">{art.school} &middot; {art.matchup} &middot; {art.when}</p>}
        {error && <p className="error">{error}</p>}
        {art && (
          <div className="sign-print__actions">
            <button type="button" onClick={() => window.print()}>Print or save as PDF</button>
            <button type="button" onClick={download}>Download SVG</button>
          </div>
        )}
        {art && <p className="sign-print__hint">Print at 100% scale (not &ldquo;fit to page&rdquo;): the sign is 100 mm wide.</p>}
      </div>
      {art && (
        <>
          <div className="sign-print__art" dangerouslySetInnerHTML={{ __html: art.svg.replace(/^<\?xml[^>]*>\s*/, '') }} />
          <p className="sign-print__url"><a href={art.url}>{art.displayUrl}</a></p>
        </>
      )}
    </main>
  );
}
