// "Vie…": PDF (tulostusasettelu, selaimen "Tallenna PDF:nä") tai Markdown-tiedosto.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from '../App';
import { download, safeName, toMarkdown, type Doc } from '../lib/export';
import { filesIn, loadFiles } from '../lib/files';
import { hasMath, loadKatex } from '../lib/math';
import { MathText } from './MathText';
import { NoteView } from './NoteView';
import { pageTitle } from '../lib/title';

/** Avautuu valikosta: open ja onClose tulevat sivulta, joka pitää tämän paikallaan myös tulostuksen ajan. */
export function Export({ doc, open, onClose }: { doc: () => Doc; open: boolean; onClose: () => void }) {
  const [printing, setPrinting] = useState<Doc | null>(null);
  const [imgs, setImgs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const one = open ? doc().pages : [];
  const map = one.length === 1 && one[0].page.type === 'ajatuskartta' && one[0].page.body.trim() ? one[0].page : null;
  /** Kartta kuvana tiedostoksi. */
  const saveImage = async (kind: 'png' | 'svg') => {
    if (!map || busy) return;
    setBusy(kind);
    try {
      const k = await import('./karttaKuva');
      const blob = kind === 'png' ? await k.karttaPng(map.body) : await k.karttaSvg(map.body).then((s) => s && new Blob([s], { type: 'image/svg+xml' }));
      if (!blob) return toast('Kartta on tyhjä.');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = safeName(doc().file) + '.' + kind;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      onClose();
    } catch {
      toast('Kuvan teko ei onnistunut. Yritä uudelleen.');
    } finally {
      setBusy('');
    }
  };
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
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
      {open && (
        <div className="modal" onClick={() => onClose()}>
          <div className="dlg" role="dialog" aria-modal="true" aria-label="Vie" onClick={(e) => e.stopPropagation()}>
            <div className="spread">
              <h2 style={{ margin: 0 }}>Vie</h2>
              <button className="btn ghost" onClick={() => onClose()}>Sulje</button>
            </div>
            <p className="muted" style={{ marginTop: 0 }}>{map ? 'PDF:ään tulee kartta kuvana ja sen kortit.' : 'Mukaan tulevat muistiinpanot, tekstit ja kortit.'}</p>
            <button className="hit opt" onClick={async () => {
                const d = doc();
                onClose();
                await loadFiles(filesIn(JSON.stringify(d)));
                if (hasMath(JSON.stringify(d))) await loadKatex();
                // ajatuskartat kuvina
                const maps = d.pages.filter((x) => x.page.type === 'ajatuskartta' && x.page.body.trim());
                const out: Record<string, string> = {};
                if (maps.length) {
                  try {
                    const k = await import('./karttaKuva');
                    for (const { page } of maps) {
                      const svg = await k.karttaSvg(page.body);
                      if (!svg) continue;
                      const img = new Image();
                      img.src = out[page.id] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
                      await img.decode().catch(() => undefined);
                    }
                  } catch {
                    /* kuva ei onnistunut: kartta tulee tekstinä */
                  }
                }
                setImgs(out);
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
                onClose();
              }}
            >
              <b>Markdown (.md)</b>
              <span className="muted">Tekstitiedosto, joka aukeaa esimerkiksi Obsidianissa tai Notionissa.</span>
            </button>
            {map && (
              <>
                <button className="hit opt" disabled={!!busy} onClick={() => void saveImage('png')}>
                  <b>Kuva (PNG){busy === 'png' ? '…' : ''}</b>
                  <span className="muted">Kartta kuvana, esimerkiksi esitykseen tai viestiin.</span>
                </button>
                <button className="hit opt" disabled={!!busy} onClick={() => void saveImage('svg')}>
                  <b>Kuva (SVG){busy === 'svg' ? '…' : ''}</b>
                  <span className="muted">Terävä kuva, jota voi suurentaa ja muokata piirto-ohjelmassa.</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {printing && createPortal(<PrintDoc doc={printing} imgs={imgs} />, document.body)}
    </>
  );
}

function PrintDoc({ doc, imgs }: { doc: Doc; imgs: Record<string, string> }) {
  const single = doc.pages.length === 1 && doc.pages[0].page.title === doc.title;
  return (
    <article className="print-doc">
      {doc.sub && <div className="eyebrow">{doc.sub}</div>}
      <h1>{doc.title}</h1>
      {doc.pages.map(({ page, cards }) => (
        <section key={page.id}>
          {!single && <h2>{pageTitle(page)}</h2>}
          {imgs[page.id]
            ? <img className="print-map" src={imgs[page.id]} alt={'Ajatuskartta: ' + pageTitle(page)} />
            : page.type !== 'materiaali'
            ? <NoteView body={page.body} ink={page.ink} />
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
