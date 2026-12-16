// ============================================================================
// THE TWO BRAND FONTS, SELF-HOSTED from files in this repo (app/fonts/).
//
// next/font/local, NOT next/font/google (2026-12-15). The Google loader downloads
// its CSS from fonts.googleapis.com DURING THE BUILD, and Render's build container
// cannot reach it: the parse came back null and the build failed. A deploy must
// not depend on reaching an outside host, so the files live here and the build
// reads them from disk. Same exports, same CSS variables, nothing else changed.
//
// THE FILES: the latin subset, normal style, at exactly the weights this site uses
// -- Inter 400/500/600/700/800, Playfair Display 500/600/700 -- taken from the @fontsource
// npm packages (@fontsource/inter 5.3.2, @fontsource/playfair-display 5.3.1), which
// repackage the Google Fonts files. Both fonts are SIL OFL 1.1; the licence texts
// sit beside them (OFL-*.txt) and must stay with the files. To add a weight, take
// the matching files/<family>-latin-<weight>-normal.woff2 from the same package
// and add a src entry below. Nothing downloads at build time.
//
// Kept from before: served from our own origin (no third-party host on any page),
// display: swap, and a size-matched local fallback face so text does not shift
// when the real font arrives (adjustFontFallback; the Google loader picked the
// fallback itself, the local one is told: Arial for Inter, Times New Roman for
// Playfair).
//
// preload: false, ON PURPOSE. Preloading would push both families to every page,
// including /g/[code], whose body is a system stack. Without it a browser fetches a
// font file only when a glyph on screen needs it, after first paint (display: swap).
//
// The CSS variables are consumed by --font-serif / --font-sans in globals.css :root.
// ============================================================================
import localFont from 'next/font/local';

export const inter = localFont({
  src: [
    { path: './fonts/inter-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/inter-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: './fonts/inter-latin-600-normal.woff2', weight: '600', style: 'normal' },
    // 700/800: the home page's headings (2026-12-16), same package, same version.
    { path: './fonts/inter-latin-700-normal.woff2', weight: '700', style: 'normal' },
    { path: './fonts/inter-latin-800-normal.woff2', weight: '800', style: 'normal' },
  ],
  display: 'swap',
  preload: false,
  adjustFontFallback: 'Arial',
  variable: '--font-inter',
});

export const playfair = localFont({
  src: [
    { path: './fonts/playfair-display-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: './fonts/playfair-display-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: './fonts/playfair-display-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap',
  preload: false,
  adjustFontFallback: 'Times New Roman',
  variable: '--font-playfair',
});
