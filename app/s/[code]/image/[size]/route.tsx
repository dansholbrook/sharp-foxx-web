// The picture of one Share Studio creation: /s/<code>/image/square (1080x1080) or
// /s/<code>/image/tall (1080x1920, for stories). The public page's link preview uses the
// square one. Reads the creation without counting an open (no ev/d), so a preview fetched
// by a messaging app or a social site is not counted as a visit.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { getShareCreation } from '../../../../api';
import { ART_PX, ArtSize, ShareArt } from '../../../share-art';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Never Next's data cache: a deleted or taken-down creation must stop showing at once.
export const fetchCache = 'force-no-store';

let fonts: Promise<{ name: string; data: Buffer; weight: 500 | 700 | 800; style: 'normal' }[]> | null = null;
const loadFonts = () => (fonts ??= Promise.all(([500, 700, 800] as const).map(async (w) => ({
  name: 'Inter', weight: w, style: 'normal' as const,
  data: await readFile(join(process.cwd(), 'app', 's', 'fonts', `inter-${w}.ttf`)),
}))));

export async function GET(_req: Request, { params }: { params: { code: string; size: string } }) {
  const size = params.size.replace(/\.png$/, '') as ArtSize;
  if (size !== 'square' && size !== 'tall') return new Response('Not found', { status: 404 });
  let c;
  try {
    c = await getShareCreation(params.code, null);
  } catch {
    return new Response('Not found', { status: 404 });
  }
  const res = new ImageResponse(<ShareArt c={c} size={size} />, { ...ART_PX[size], fonts: await loadFonts() });
  // A creation never changes once made; a take-down or delete must still reach phones and
  // link previews quickly, so browsers keep the picture one minute at most.
  res.headers.set('Cache-Control', 'public, max-age=60');
  return res;
}
