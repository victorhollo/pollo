// Koulutaso: lukiossa jaksot, moduulit ja YO; muilla aineet ja kurssit ilman jaksoja.
import type { Data } from './db';

export type Taso = 'lukio' | 'peruskoulu' | 'ammattikoulu' | 'korkeakoulu' | 'muu';
export const TASOT: [Taso, string, string][] = [
  ['lukio', 'Lukio', 'Jaksot, moduulit, koeviikot ja YO-kirjoitukset'],
  ['peruskoulu', 'Peruskoulu', 'Aineet ja kokeet, esimerkiksi yläkoulussa'],
  ['ammattikoulu', 'Ammattikoulu', 'Tutkinnon osat ja yhteiset aineet'],
  ['korkeakoulu', 'Korkeakoulu', 'Yliopisto tai AMK: kurssit ja tentit'],
  ['muu', 'Jotain muuta', 'Itseopiskelu, kielikurssi, pääsykokeet …'],
];

export function tasoOf(d: Data): Taso | undefined {
  return d.settings.taso ?? (d.settings.startYear ? 'lukio' : undefined);
}
export const isLukio = (d: Data) => tasoOf(d) === 'lukio';

/** Sana kurssille: lukiossa moduuli, muualla kurssi. */
export const kurssi = (d: Data) => (isLukio(d) ? 'moduuli' : 'kurssi');
