// THE SHARE PICTURE: the API draws a fan's bracket as an SVG (bracket-card.ts there); the phone
// turns it into a PNG and hands it to the share sheet, or downloads it where sharing files is
// not offered. No library: an <img> of the SVG drawn onto a canvas.
export async function svgToPng(svg: string, width = 1080, height = 1350): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((ok, fail) => { img.onload = () => ok(); img.onerror = () => fail(new Error('Could not draw the picture')); img.src = url; });
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    canvas.getContext('2d')!.drawImage(img, 0, 0, width, height);
    return await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Could not make the picture'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

// 'shared' | 'downloaded' | 'closed' (the fan dismissed the share sheet).
export async function sharePicture(png: Blob, filename: string, text: string): Promise<'shared' | 'downloaded' | 'closed'> {
  const file = new File([png], filename, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], text }); return 'shared'; } catch (e) {
      if ((e as Error).name === 'AbortError') return 'closed';
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(png); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return 'downloaded';
}
