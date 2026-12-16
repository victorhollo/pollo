// Kortin kuva. Kuva ladataan selaimen tietokannasta (tai Drivesta synkassa) ja näytetään, kun se on saatavilla.
import { useEffect, useState } from 'react';
import { fileUrl, loadFiles, onFiles, putFile, shrink } from '../lib/files';
import { toast } from '../App';

export function CardImg({ id, className, alt }: { id: string; className?: string; alt?: string }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const off = onFiles(() => tick((x) => x + 1));
    void loadFiles([id]);
    return off;
  }, [id]);
  const u = fileUrl(id);
  return u ? <img className={className ?? 'card-img'} src={u} alt={alt ?? 'Kortin kuva'} draggable={false} /> : <div className={(className ?? 'card-img') + ' wait'} aria-label="Kuva latautuu" />;
}

/** Tallentaa kuvan (pienennettynä) ja palauttaa tunnisteen; virheestä ilmoitus. */
export async function saveImage(f: Blob | null | undefined) {
  if (!f) return null;
  try {
    return await putFile(await shrink(f));
  } catch (e) {
    toast((e as Error).message);
    return null;
  }
}

/** Liitetty kuva leikepöydältä (Ctrl+V). */
export const pastedImage = (e: React.ClipboardEvent) => [...e.clipboardData.items].find((x) => x.kind === 'file' && x.type.startsWith('image/'))?.getAsFile();

/** Kuvan valinta tiedostoista. */
export function pickImage(set: (id: string | null) => void) {
  const i = document.createElement('input');
  i.type = 'file';
  i.accept = 'image/png,image/jpeg,image/webp,image/gif';
  i.onchange = async () => set(await saveImage(i.files?.[0]));
  i.click();
}
/** Kenttään liitetty kuva kortin kuvaksi. */
export const pasteImage = (set: (id: string | null) => void) => async (e: React.ClipboardEvent) => {
  const f = pastedImage(e);
  if (!f) return;
  e.preventDefault();
  set(await saveImage(f));
};
