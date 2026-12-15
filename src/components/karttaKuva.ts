// Ajatuskartta kuvaksi (PDF-vienti, PNG- ja SVG-tallennus). Ladataan Excalidrawin mukana vasta tarvittaessa.
import './excalidrawPath';
import { exportToBlob, exportToSvg } from '@excalidraw/excalidraw';
import type { BinaryFileData, BinaryFiles } from '@excalidraw/excalidraw/types';
import { fileUrl, loadFiles } from '../lib/files';
import { readKartta, type KFile } from '../lib/kartta';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** Pöllön kuvat Excalidrawin tiedostoiksi. */
export async function binaries(files: Record<string, KFile>): Promise<BinaryFileData[]> {
  await loadFiles(Object.values(files).map((f) => f.pf));
  return Object.entries(files).flatMap(([id, f]) => {
    const u = fileUrl(f.pf);
    return u ? [{ id, dataURL: u, mimeType: (f.mime || 'image/png') as BinaryFileData['mimeType'], created: Date.now() } as BinaryFileData] : [];
  });
}

async function scene(body: string) {
  const d = readKartta(body);
  const elements = d.elements.filter((e) => !e.isDeleted) as Any[];
  if (!elements.length) return null;
  const files: BinaryFiles = Object.fromEntries((await binaries(d.files)).map((f) => [f.id, f]));
  return { elements, files, appState: { exportBackground: true, viewBackgroundColor: d.bg ?? '#ffffff', exportPadding: 24 } as Any };
}

/** Kartta SVG-tekstinä (fontit mukana), tai null jos kartta on tyhjä. */
export async function karttaSvg(body: string): Promise<string | null> {
  const s = await scene(body);
  if (!s) return null;
  const svg = await exportToSvg({ ...s, exportPadding: 24 });
  return new XMLSerializer().serializeToString(svg);
}

/** Kartta PNG-kuvana (kaksinkertainen tarkkuus), tai null jos kartta on tyhjä. */
export async function karttaPng(body: string): Promise<Blob | null> {
  const s = await scene(body);
  if (!s) return null;
  return exportToBlob({ ...s, mimeType: 'image/png', exportPadding: 24, getDimensions: (w: number, h: number) => ({ width: w * 2, height: h * 2, scale: 2 }) });
}
