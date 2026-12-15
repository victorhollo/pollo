// "Vie…": PDF (tulostusasettelu, selaimen "Tallenna PDF:nä") tai Markdown-tiedosto.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { download, safeName, toMarkdown, type Doc } from '../lib/export';
import { filesIn, loadFiles } from '../lib/files';
import { hasMath, loadKatex } from '../lib/math';
import { MathText } from './MathText';
import { NoteView } from './NoteView';
import { pageTitle } from '../lib/title';

export function Export({ doc }: { doc: () => Doc }) {
  const [open, setOpen] = useState(false);
  const [printing, setPrinting] = useState<Doc | null>(null);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [open]);
  useEffect(() => {
    if (!printing) return;
    const prev = document.title;
    document.title = safeName(printing.file);
    document.body.classList.add('printing');
    const done = () => {
      document.body.classList.remove('printing');
      document.title = prev;
      setPrinting(null);
    };
    const t = setTimeout(() => (print(), done()), 50);
    return () => clearTimeout(t);
  }, [printing]);
  return (
    <>
      <button className="btn ghost" onClick={() => setOpen(true)}>Vie…</button>
      {open && (
        <div className="modal" onClick={() => setOpen(false)}>
          <div className="dlg" role="dialog" aria-modal="true" aria-label="Vie" onClick={(e) => e.stopPropagation()}>
            <div className="spread">
              <h2 style={{ margin: 0 }}>Vie</h2>
              <button className="btn ghost" onClick={() => setOpen(false)}>Sulje</button>
            </div>
            <p className="muted" style={{ marginTop: 0 }}>Mukaan tulevat muistiinpanot, tekstit ja kortit.</p>
            <button className="hit opt" onClick={async () => {
                const d = doc();
                setOpen(false);
                await loadFiles(filesIn(JSON.stringify(d)));
                if (hasMath(JSON.stringify(d))) await loadKatex();
                setPrinting(d);
              }}>
              <b>PDF</b>
              <span className="muted">Avaa tulostuksen. Valitse kohteeksi "Tallenna PDF:nä".</span>
            </button>
            <button
              className="hit opt"
              onClick={() => {
                const d = doc();
                download(safeName(d.file) + '.md', toMarkdown(d));
                setOpen(false);
              }}
            >
              <b>Markdown (.md)</b>
              <span className="muted">Tekstitiedosto, joka aukeaa esimerkiksi Obsidianissa tai Notionissa.</span>
            </button>
          </div>
        </div>
      )}
      {printing && createPortal(<PrintDoc doc={printing} />, document.body)}
    </>
  );
}

function PrintDoc({ doc }: { doc: Doc }) {
  const single = doc.pages.length === 1 && doc.pages[0].page.title === doc.title;
  return (
    <article className="print-doc">
      {doc.sub && <div className="eyebrow">{doc.sub}</div>}
      <h1>{doc.title}</h1>
      {doc.pages.map(({ page, cards }) => (
        <section key={page.id}>
          {!single && <h2>{pageTitle(page)}</h2>}
          {page.type !== 'materiaali'
            ? <NoteView body={page.body} />
            : page.body.trim() && <p style={{ whiteSpace: 'pre-wrap' }}>{page.body.trim()}</p>}
          {cards.length > 0 && (
            <>
              <h3>Kortit</h3>
              <table>
                <tbody>
                  {cards.map((c) => (
                    <tr key={c.id}>
                      <th><MathText text={c.front} /></th>
                      <td><MathText text={c.back} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>
      ))}
    </article>
  );
}
