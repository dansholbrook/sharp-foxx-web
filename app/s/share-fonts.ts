// The fonts every share picture is drawn with, read from disk once.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

let fonts: Promise<{ name: string; data: Buffer; weight: 500 | 700 | 800; style: 'normal' }[]> | null = null;
export const loadFonts = () => (fonts ??= Promise.all(([500, 700, 800] as const).map(async (w) => ({
  name: 'Inter', weight: w, style: 'normal' as const,
  data: await readFile(join(process.cwd(), 'app', 's', 'fonts', `inter-${w}.ttf`)),
}))));
