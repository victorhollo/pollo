// Kortin kuva. Kuva ladataan selaimen tietokannasta (tai Drivesta synkassa) ja näytetään, kun se on saatavilla.
import { useEffect, useState } from 'react';
import { fileUrl, loadFiles, onFiles, putFile, shrink } from '../lib/files';
import { toast } from '../App';

export function CardImg({ id, className }: { id: string; className?: string }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const off = onFiles(() => tick((x) => x + 1));
    void loadFiles([id]);
    return off;
  }, [id]);
  const u = fileUrl(id);
  return u ? <img className={className ?? 'card-img'} src={u} alt="Kortin kuva" /> : <div className={(className ?? 'card-img') + ' wait'} aria-label="Kuva latautuu" />;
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
