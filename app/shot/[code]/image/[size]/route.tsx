// The picture of one called shot: /shot/<code>/image/square or /tall. Drawn once for each state
// (open, then settled) and kept in Share Studio's picture cache; the shot is read every time.
import { ImageResponse } from 'next/og';
import { getShotPage } from '../../../../api';
import { ART_PX, ArtSize } from '../../../../s/share-art';
import { loadFonts } from '../../../../s/share-fonts';
import { cachedPicture, forgetPictures, pictureKey } from '../../../../s/[code]/image/picture-cache';
import { ShotArt } from '../../../shot-art';
import { phaseOf } from '../../../shot-words';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export async function GET(_req: Request, { params }: { params: { code: string; size: string } }) {
  const size = params.size.replace(/\.png$/, '') as ArtSize;
  if (size !== 'square' && size !== 'tall') return new Response('Not found', { status: 404 });
  let s;
  try { s = await getShotPage(params.code, null); }
  catch { forgetPictures(`shot-${params.code}`); return new Response('Not found', { status: 404 }); }
  // Everything ShotArt draws, and nothing else.
  const key = pictureKey(`shot-${s.code}`, size, [s.by, s.name, s.team, s.opponent, s.home, s.at, s.number, s.noun, s.values, s.hits, s.games, s.points, s.state, s.value, phaseOf(s)]);
  const { bytes } = await cachedPicture(key, async () => new ImageResponse(<ShotArt s={s} size={size} />, { ...ART_PX[size], fonts: await loadFonts() }).arrayBuffer());
  return new Response(bytes, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=60' } });
}
