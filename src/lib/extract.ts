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

export async function imageText(files: File[], onProgress: (done: number, total: number) => void): Promise<string> {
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
