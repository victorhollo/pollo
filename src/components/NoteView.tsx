// Muistiinpano luettavana (historia, tulostus). Sisältö puhdistetaan, koska se voi tulla varmuuskopiosta tai Drivesta.
import { useMemo } from 'react';
import { cleanHtml, noteHtml } from '../lib/note';

export function NoteView({ body }: { body: string }) {
  const html = useMemo(() => cleanHtml(noteHtml(body)), [body]);
  return <div className="ed-doc read" dangerouslySetInnerHTML={{ __html: html }} />;
}
