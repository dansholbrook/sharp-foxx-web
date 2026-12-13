// ============================================================================
// THE TWO BRAND FONTS, SELF-HOSTED by next/font (built into Next; not a dependency).
//
// Replaces the fonts.googleapis.com @import that sat on line 1 of globals.css. That
// import held up the whole stylesheet until Google answered (two third-party hosts,
// DNS + TLS each), on every page, including the QR landing page in a gym with weak
// signal. next/font downloads the files at BUILD time and serves them from our own
// origin, latin subset only, with a size-matched local fallback face (adjustFontFallback,
// on by default) so text does not shift when the real font arrives.
//
// preload: false, ON PURPOSE. Preloading would push both families to every page,
// including /g/[code], whose body is a system stack. Without it a browser fetches a
// font file only when a glyph on screen needs it, after first paint (display: swap).
//
// The CSS variables are consumed by --font-serif / --font-sans in globals.css :root.
// ============================================================================
import { Inter, Playfair_Display } from 'next/font/google';

export const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
  preload: false,
  variable: '--font-inter',
});

export const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  display: 'swap',
  preload: false,
  variable: '--font-playfair',
});
