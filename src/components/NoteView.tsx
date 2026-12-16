// Muistiinpano luettavana (historia, tulostus). Sisältö puhdistetaan, koska se voi tulla varmuuskopiosta tai Drivesta.
import { useEffect, useMemo, useState } from 'react';
import { fileUrl, filesIn, loadFiles, onFiles } from '../lib/files';
import { hasMath, useMath, withMath } from '../lib/math';
import { cleanHtml, noteHtml } from '../lib/note';
import { InkLayer, inkSvgString, parseInk, type Ink } from './Ink';

/** Piirtoalueet kuviksi. */
export const withDrawings = (html: string) => {
  if (!html.includes('data-type="piirros"')) return html;
  const t = document.createElement('template');
  t.innerHTML = html;
  t.content.querySelectorAll('div[data-type="piirros"]').forEach((el) => {
    el.className = 'ed-draw read';
    el.innerHTML = inkSvgString(parseInk(el.getAttribute('data-ink')));
    el.removeAttribute('data-ink');
  });
  return t.innerHTML;
};

/** Kuvaviitteisiin kuvat näkyviin (kuvat ovat omina tiedostoinaan). */
export const withImages = (html: string) =>
  html.replace(/<img data-file="([a-z0-9]+)"[^>]*>/g, (m, id: string) => {
    const u = fileUrl(id);
    return u ? m.replace('<img ', `<img src="${u}" `) : '<p class="img-miss">Kuva ei ole vielä tällä laitteella. Se tulee synkan mukana.</p>';
  });

export function NoteView({ body, ink }: { body: string; ink?: Ink }) {
  const html = useMemo(() => withDrawings(cleanHtml(noteHtml(body))), [body]);
  const ids = useMemo(() => filesIn(html), [html]);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!ids.length) return;
    const off = onFiles(() => tick((x) => x + 1));
    void loadFiles(ids);
    return off;
  }, [ids]);
  const math = useMath(useMemo(() => hasMath(html), [html]));
  const shown = useMemo(() => (math ? withMath(html) : html), [html, math]);
  const doc = <div className="ed-doc read" dangerouslySetInnerHTML={{ __html: ids.length ? withImages(shown) : shown }} />;
  // käsin piirretyt merkinnät tekstin päällä
  return ink?.strokes.length ? <div className="ed-inkwrap">{doc}<InkLayer ink={ink} pen={null} onChange={() => {}} /></div> : doc;
}
