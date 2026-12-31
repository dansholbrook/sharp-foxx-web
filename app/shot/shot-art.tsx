// THE PICTURE OF ONE CALLED SHOT (2026-12-31), for next/og: square (1080x1080) or tall for
// stories (1080x1920). Share Studio's rules and footer: names and numbers only, no photos and
// no logos, team colours only where they read. The number is the hero, as on the page, with the
// season's games behind it and the ones that reached it lit.
import type { ShotPage } from '../api';
import { ART_PX, ArtSize } from '../s/share-art';
import { BRAND, bandFor } from '../s/share-theme';
import { CHECKING, phaseOf, shotDay, verdict } from './shot-words';

export function ShotArt({ s, size }: { s: ShotPage; size: ArtSize }) {
  const tall = size === 'tall'; const pad = 64; const band = bandFor(s.team.colors);
  const wide = ART_PX[size].width - pad * 2; const h = tall ? 420 : 210; const top = Math.max(...s.values, s.number, s.value ?? 0, 1) * 1.08;
  const gap = s.values.length > 40 ? 3 : 6; const bar = Math.min(60, Math.floor((wide - gap * (s.values.length - 1)) / Math.max(1, s.values.length)));
  const num = String(s.number);
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: BRAND.navy, color: BRAND.white, fontFamily: 'Inter' }}>
      <div style={{ display: 'flex', flexDirection: 'column', background: band.bg, color: band.text, padding: `${tall ? 96 : 44}px ${pad}px ${tall ? 48 : 32}px` }}>
        <div style={{ display: 'flex', fontSize: tall ? 36 : 30, fontWeight: 700 }}>{`${s.by} called it`}</div>
        <div style={{ display: 'flex', fontSize: s.name.length > 20 ? (tall ? 72 : 58) : (tall ? 88 : 72), fontWeight: 800, lineHeight: 1.05, marginTop: 6 }}>{s.name}</div>
        <div style={{ display: 'flex', fontSize: tall ? 36 : 30, fontWeight: 500, marginTop: 8 }}>{`${s.home ? 'vs' : 'at'} ${s.opponent}, ${shotDay(s.at)}`}</div>
      </div>
      <div style={{ display: 'flex', height: 10, background: band.stripe }} />
      <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, justifyContent: 'center', padding: `0 ${pad}px` }}>
        <div style={{ display: 'flex', alignItems: 'flex-end' }}>
          <div style={{ display: 'flex', fontSize: tall ? 400 : (num.length > 2 ? 230 : 270), fontWeight: 800, lineHeight: 0.85, letterSpacing: -10 }}>{num}</div>
          <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 28, fontSize: tall ? 56 : 44, fontWeight: 700, color: BRAND.muted, lineHeight: 1.1 }}>
            <span>or more</span><span>{s.number === 1 ? s.one : s.noun}</span>
          </div>
        </div>
        <div style={{ display: 'flex', position: 'relative', alignItems: 'flex-end', height: h, marginTop: tall ? 80 : 32 }}>
          {s.values.map((v, i) => <div key={i} style={{ display: 'flex', width: bar, marginRight: i === s.values.length - 1 ? 0 : gap, height: Math.max(4, (v / top) * h), background: v >= s.number ? BRAND.blaze : '#2F4066' }} />)}
          <div style={{ display: 'flex', position: 'absolute', left: 0, width: wide, bottom: (s.number / top) * h, height: 4, background: BRAND.white }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: tall ? 48 : 24, fontSize: tall ? 44 : 34, fontWeight: 700, color: BRAND.muted }}>
          <div style={{ display: 'flex' }}><span style={{ color: BRAND.white, marginRight: 12 }}>{`${s.hits} of ${s.games}`}</span>games this season</div>
          {s.state === 'open' ? <div style={{ display: 'flex' }}>pays<span style={{ color: BRAND.blaze, marginLeft: 12 }}>{String(s.points)}</span></div>
            : <div style={{ display: 'flex', color: s.state === 'hit' ? BRAND.blaze : BRAND.white }}>{verdict(s)}</div>}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', padding: `24px 0 ${tall ? 96 : 44}px`, borderTop: `2px solid ${BRAND.line}`, margin: `0 ${pad}px` }}>
        <div style={{ display: 'flex', fontSize: tall ? 56 : 46, fontWeight: 800 }}><span>Sharp</span><span style={{ color: BRAND.blaze }}>Foxx</span></div>
        <div style={{ display: 'flex', fontSize: tall ? 34 : 28, fontWeight: 700, color: BRAND.muted }}>{phaseOf(s) === 'before' ? 'Think not? Say no way' : phaseOf(s) === 'on' ? 'Game on' : phaseOf(s) === 'checking' ? CHECKING.replace(/\.$/, '') : 'sharpfoxx.com'}</div>
      </div>
    </div>
  );
}
