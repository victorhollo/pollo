// Text out of PDFs (pdf.js) and photos (Tesseract OCR), both in the browser. Loaded only when used.

export async function pdfText(file: File, onProgress: (done: number, total: number) => void): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    onProgress(i - 1, doc.numPages);
    const tc = await (await doc.getPage(i)).getTextContent();
    let line = '';
    let text = '';
    let lastY: number | null = null;
    for (const it of tc.items as { str: string; transform: number[]; hasEOL?: boolean }[]) {
      const y = it.transform[5];
      if (lastY !== null && Math.abs(y - lastY) > 14) text += line.trim() + '\n\n', (line = '');
      else if (lastY !== null && Math.abs(y - lastY) > 2) text += line.trim() + '\n', (line = '');
      line += it.str + (it.hasEOL ? ' ' : '');
      lastY = y;
    }
    pages.push((text + line).trim());
  }
  onProgress(doc.numPages, doc.numPages);
  return tidy(pages.join('\n\n'));
}

export async function imageText(files: (Blob | string)[], onProgress: (done: number, total: number) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker(['fin', 'eng']);
  const out: string[] = [];
  try {
    for (let i = 0; i < files.length; i++) {
      onProgress(i, files.length);
      const r = await worker.recognize(files[i]);
      out.push(r.data.text);
    }
  } finally {
    await worker.terminate();
  }
  onProgress(files.length, files.length);
  return tidy(out.join('\n\n'));
}

/** Skannatun PDF:n sivut kuviksi (JPEG, pidempi sivu enintään 1600 px), jotta ne voi lukea kuten valokuvat. */
export async function pdfImages(file: File, onProgress: (done: number, total: number) => void, max = 80): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const n = Math.min(doc.numPages, max);
  const out: string[] = [];
  for (let i = 1; i <= n; i++) {
    onProgress(i - 1, n);
    const page = await doc.getPage(i);
    const v1 = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(3, 1600 / Math.max(v1.width, v1.height)) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: g, viewport }).promise;
    out.push(canvas.toDataURL('image/jpeg', 0.85));
  }
  onProgress(n, n);
  return out;
}

/** Joins words split by hyphens at line ends and single line breaks inside paragraphs. */
export function tidy(t: string): string {
  return t
    .replace(/\r/g, '')
    .replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2')
    .replace(/([^\n.!?:;])\n(?=[\p{Ll}\d(])/gu, '$1 ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
