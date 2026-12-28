// Kerran tällä laitteella: jo tehtyjen suunnitelmien, muistiinpanojen ja korttien puuttuvat ä:n ja ö:n pisteet.
import { korjaaAakkoset, lataaSanat } from './aakkoset';
import { fixTexts } from './db';

const TEHTY = 'pollo.aakkoset';
let ajossa = false;

export async function korjaaVanhat() {
  try {
    if (ajossa || localStorage.getItem(TEHTY)) return;
    ajossa = true;
    const sanat = await lataaSanat();
    if (!sanat.size) return;
    fixTexts((t) => korjaaAakkoset(t, sanat));
    localStorage.setItem(TEHTY, '1');
  } catch {
    /* yritetään seuraavalla kerralla */
  } finally {
    ajossa = false;
  }
}
