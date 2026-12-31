// THE SHARE STUDIO PICTURE (2026-12-30): one creation drawn for next/og (satori), square
// (1080x1080) or tall for stories (1080x1920). Server only; inline styles and flex boxes,
// which is all satori draws.
//
// ON EVERY PICTURE: the SharpFoxx wordmark, sharpfoxx.com, the date its stats are from and
// the fan's display name. Team colours, checked for reading (share-theme.ts). Big numbers.
// NO PLAYER PHOTOS AND NO TEAM LOGOS: we don't hold the rights to those files. Names and
// numbers only, every number a display string the server made (share-studio.service.ts).
import type { ShareCreation, ShareSnapshot } from '../api';
import { bandFor, accentOn, BRAND } from './share-theme';

export type ArtSize = 'square' | 'tall';
export const ART_PX: Record<ArtSize, { width: number; height: number }> = { square: { width: 1080, height: 1080 }, tall: { width: 1080, height: 1920 } };

const KIND_LABEL: Record<string, string> = {
  player: 'Player card', compare_players: 'Head to head', compare_teams: 'Head to head', top5: 'Top 5', starting5: 'Starting five',
  leaderboard: 'Custom leaderboard', brag_bingo: 'Score Bingo', brag_picks: 'Who Wins?', brag_puzzle: 'Guess the Player',
};

export function asOfWords(c: Pick<ShareCreation, 'statsAsOf' | 'kind'>): string {
  if (!c.statsAsOf) return '';
  const [y, m, d] = c.statsAsOf.split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return c.kind.startsWith('brag_') ? day : `Stats through ${day}`;
}

export function ShareArt({ c, size }: { c: ShareCreation; size: ArtSize }) {
  const s = c.snapshot;
  const tall = size === 'tall';
  const band = bandFor(s.colors);
  const pad = 64;
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: BRAND.navy, color: BRAND.white, fontFamily: 'Inter' }}>
      {/* the team band: title on the team's colour */}
      <div style={{ display: 'flex', flexDirection: 'column', background: band.bg, color: band.text, padding: `${tall ? 96 : 52}px ${pad}px ${tall ? 56 : 40}px` }}>
        <div style={{ display: 'flex', fontSize: tall ? 34 : 28, fontWeight: 700, letterSpacing: 3, textTransform: 'uppercase', opacity: 0.85 }}>
          {[KIND_LABEL[s.kind], s.sport?.label && s.sport.label.length < 14 ? s.sport.label : s.sport ? 'College' : null].filter(Boolean).join(' · ')}
        </div>
        <div style={{ display: 'flex', fontSize: tall ? 84 : 68, fontWeight: 800, lineHeight: 1.05, marginTop: 12 }}>{c.title}</div>
      </div>
      <div style={{ display: 'flex', height: 10, background: band.stripe }} />
      {/* the body */}
      <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, padding: `${tall ? 72 : 40}px ${pad}px 0`, justifyContent: tall ? 'center' : 'flex-start' }}>
        <Body s={s} tall={tall} />
      </div>
      {/* the footer: brand, site, stats date, maker */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', padding: `24px ${pad}px ${tall ? 96 : 48}px`, borderTop: `2px solid ${BRAND.line}`, margin: `0 ${pad}px`, paddingLeft: 0, paddingRight: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: tall ? 56 : 48, fontWeight: 800 }}>
            <span>Sharp</span><span style={{ color: BRAND.blaze }}>Foxx</span>
          </div>
          <div style={{ display: 'flex', fontSize: tall ? 30 : 26, fontWeight: 700, color: BRAND.muted, marginTop: 2 }}>sharpfoxx.com</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', fontSize: tall ? 28 : 24, fontWeight: 500, color: BRAND.muted }}>
          <div style={{ display: 'flex' }}>{asOfWords(c)}</div>
          <div style={{ display: 'flex', marginTop: 4 }}>{`Made by ${c.by}`}</div>
        </div>
      </div>
    </div>
  );
}

function Body({ s, tall }: { s: ShareSnapshot; tall: boolean }) {
  const headline = (
    <div style={{ display: 'flex', fontSize: tall ? 34 : 28, fontWeight: 500, color: BRAND.muted, marginBottom: tall ? 40 : 24 }}>{s.headline}</div>
  );
  if (s.player) {
    const p = s.player;
    const acc = accentOn(p.colors);
    return (
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', fontSize: tall ? 80 : 64, fontWeight: 800, lineHeight: 1.05 }}>{p.name}</div>
        <div style={{ display: 'flex', fontSize: tall ? 34 : 28, fontWeight: 500, color: BRAND.muted, marginTop: 8, marginBottom: tall ? 56 : 28 }}>{`${p.sub} · ${s.headline}`}</div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          {p.big.map((b) => (
            <div key={b.label} style={{ display: 'flex', flexDirection: 'column', width: '33%' }}>
              <div style={{ display: 'flex', fontSize: tall ? 128 : 108, fontWeight: 800, color: acc, lineHeight: 1, letterSpacing: -3 }}>{b.value}</div>
              <div style={{ display: 'flex', fontSize: tall ? 36 : 30, fontWeight: 700, color: BRAND.muted, marginTop: 6 }}>{b.label}</div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: tall ? 64 : 32 }}>
          {p.more.map((b) => (
            <div key={b.label} style={{ display: 'flex', flexDirection: 'column', width: '33%', marginBottom: tall ? 36 : 18 }}>
              <div style={{ display: 'flex', fontSize: tall ? 60 : 46, fontWeight: 800 }}>{b.value}</div>
              <div style={{ display: 'flex', fontSize: tall ? 28 : 24, fontWeight: 700, color: BRAND.muted }}>{b.label}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (s.compare) {
    const k = s.compare;
    const accA = accentOn(k.a.colors), accB = accentOn(k.b.colors, accA);
    const rows = tall ? k.rows : k.rows.slice(0, 6);
    return (
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: tall ? 40 : 18 }}>
          <div style={{ display: 'flex', flexDirection: 'column', width: '46%', borderLeft: `10px solid ${accA}`, paddingLeft: 18 }}>
            <div style={{ display: 'flex', fontSize: tall ? 50 : 40, fontWeight: 800, lineHeight: 1.05 }}>{k.a.name}</div>
            <div style={{ display: 'flex', fontSize: tall ? 26 : 22, fontWeight: 500, color: BRAND.muted, marginTop: 4 }}>{k.a.sub}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', width: '46%', alignItems: 'flex-end', borderRight: `10px solid ${accB}`, paddingRight: 18, textAlign: 'right' }}>
            <div style={{ display: 'flex', fontSize: tall ? 50 : 40, fontWeight: 800, lineHeight: 1.05, textAlign: 'right' }}>{k.b.name}</div>
            <div style={{ display: 'flex', fontSize: tall ? 26 : 22, fontWeight: 500, color: BRAND.muted, marginTop: 4 }}>{k.b.sub}</div>
          </div>
        </div>
        {rows.map((r) => (
          <div key={r.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: `${tall ? 16 : 7}px 0`, borderBottom: `1px solid ${BRAND.line}` }}>
            <div style={{ display: 'flex', width: '30%', fontSize: tall ? 64 : 48, fontWeight: 800, color: r.better === 'a' ? accA : BRAND.white }}>{r.a}</div>
            <div style={{ display: 'flex', width: '40%', justifyContent: 'center', fontSize: tall ? 28 : 24, fontWeight: 700, color: BRAND.muted, textAlign: 'center' }}>{r.label}</div>
            <div style={{ display: 'flex', width: '30%', justifyContent: 'flex-end', fontSize: tall ? 64 : 48, fontWeight: 800, color: r.better === 'b' ? accB : BRAND.white }}>{r.b}</div>
          </div>
        ))}
        <div style={{ display: 'flex', fontSize: tall ? 28 : 22, fontWeight: 500, color: BRAND.muted, marginTop: tall ? 28 : 12 }}>{k.note ?? `${s.headline}. Who's better? Vote at the link.`}</div>
      </div>
    );
  }
  if (s.list) {
    const l = s.list;
    const rows = tall ? l.rows : l.rows.slice(0, 5);
    return (
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {headline}
        {rows.map((r) => (
          <div key={r.id} style={{ display: 'flex', alignItems: 'center', padding: `${tall ? (l.rows.length > 5 ? 14 : 26) : 12}px 0`, borderBottom: `1px solid ${BRAND.line}` }}>
            <div style={{ display: 'flex', width: 90, fontSize: tall ? 60 : 52, fontWeight: 800, color: BRAND.blaze }}>{String(r.rank)}</div>
            <div style={{ display: 'flex', width: 10, height: tall ? 80 : 64, background: accentOn(r.colors), marginRight: 22, borderRadius: 4 }} />
            <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, width: 600 }}>
              <div style={{ display: 'flex', fontSize: tall ? 46 : 40, fontWeight: 800 }}>{r.name}</div>
              <div style={{ display: 'flex', fontSize: tall ? 26 : 22, fontWeight: 500, color: BRAND.muted }}>{r.sub}</div>
            </div>
            <div style={{ display: 'flex', fontSize: tall ? 64 : 56, fontWeight: 800 }}>{r.value}</div>
          </div>
        ))}
        <div style={{ display: 'flex', fontSize: tall ? 26 : 22, fontWeight: 500, color: BRAND.muted, marginTop: 14 }}>{`${l.statLabel}${s.kind === 'leaderboard' ? ', per game' : ''}${!tall && l.rows.length > 5 ? ` · top 5 of ${l.rows.length} shown` : ''}`}</div>
      </div>
    );
  }
  if (s.five) {
    const f = s.five;
    return (
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: tall ? 48 : 22 }}>
          {f.combined.slice(0, 3).map((b) => (
            <div key={b.label} style={{ display: 'flex', flexDirection: 'column', width: '31%' }}>
              <div style={{ display: 'flex', fontSize: tall ? 120 : 92, fontWeight: 800, color: BRAND.blaze, lineHeight: 1 }}>{b.value}</div>
              <div style={{ display: 'flex', fontSize: tall ? 30 : 24, fontWeight: 700, color: BRAND.muted, marginTop: 4 }}>{`${b.label} combined`}</div>
            </div>
          ))}
        </div>
        {f.players.map((p) => (
          <div key={p.id} style={{ display: 'flex', alignItems: 'center', padding: `${tall ? 22 : 8}px 0`, borderBottom: `1px solid ${BRAND.line}` }}>
            <div style={{ display: 'flex', width: 10, height: tall ? 76 : 50, background: accentOn(p.colors), marginRight: 22, borderRadius: 4 }} />
            <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
              <div style={{ display: 'flex', fontSize: tall ? 44 : 34, fontWeight: 800 }}>{p.name}</div>
              <div style={{ display: 'flex', fontSize: tall ? 28 : 22, fontWeight: 500, color: BRAND.muted }}>{p.line}</div>
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (s.brag) {
    const b = s.brag;
    const acc = accentOn(s.colors);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
        <div style={{ display: 'flex', fontSize: tall ? 40 : 32, fontWeight: 700, color: BRAND.muted, marginTop: tall ? 0 : 10 }}>{s.headline}</div>
        <div style={{ display: 'flex', fontSize: tall ? 260 : 210, fontWeight: 800, color: acc, lineHeight: 1, marginTop: tall ? 40 : 18 }}>{b.big}</div>
        <div style={{ display: 'flex', fontSize: tall ? 64 : 52, fontWeight: 800, marginTop: 12 }}>{b.bigLabel}</div>
        {b.marks && b.marks.length > 0 && (
          <div style={{ display: 'flex', marginTop: tall ? 48 : 26 }}>
            {b.marks.slice(0, 12).map((m, i) => (
              <div key={i} style={{ display: 'flex', width: tall ? 72 : 56, height: tall ? 72 : 56, borderRadius: 12, marginRight: 12, background: m === 'right' ? BRAND.green : BRAND.raised, border: `3px solid ${m === 'right' ? BRAND.green : BRAND.line}` }} />
            ))}
          </div>
        )}
        {b.lines.map((l) => (
          <div key={l} style={{ display: 'flex', fontSize: tall ? 36 : 28, fontWeight: 500, color: BRAND.muted, marginTop: tall ? 28 : 14 }}>{l}</div>
        ))}
      </div>
    );
  }
  return headline;
}
