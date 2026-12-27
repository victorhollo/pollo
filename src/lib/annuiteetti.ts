// Annuiteettilaina: joka erä on yhtä suuri, korko-osuus pienenee ja lyhennys kasvaa. Kaikki rahat sentteinä (kokonaislukuja).

export interface Era {
  nro: number;
  /** laina ennen erää */
  ennen: number;
  korko: number;
  lyhennys: number;
  /** korko + lyhennys */
  era: number;
  /** laina erän jälkeen */
  jalkeen: number;
}

export interface Laina {
  /** laina sentteinä */
  K: number;
  /** korko yhdeltä jaksolta, esim. 0,005 = 0,5 % */
  i: number;
  /** tasaerä A sentteinä; viimeinen erä voi poiketa pyöristyksen takia */
  A: number;
  erat: Era[];
  /** korot yhteensä = erät yhteensä − laina */
  korot: number;
  /** erät yhteensä */
  yhteensa: number;
}

export const MAX_ERAT = 600;

/** `K` euroina, `vuosikorko` prosentteina, `n` erää, `vuodessa` erää vuodessa. Virheellisillä luvuilla null. */
export function annuiteetti(K: number, vuosikorko: number, n: number, vuodessa: number): Laina | null {
  if (!Number.isFinite(K) || !Number.isFinite(vuosikorko) || !Number.isInteger(n) || !Number.isInteger(vuodessa)) return null;
  const K0 = Math.round(K * 100);
  if (K0 < 1 || vuosikorko < 0 || vuosikorko > 100 || n < 1 || n > MAX_ERAT || vuodessa < 1 || vuodessa > 12) return null;
  const i = vuosikorko / 100 / vuodessa;
  const A = Math.round(i === 0 ? K0 / n : (K0 * i) / (1 - (1 + i) ** -n));
  const erat: Era[] = [];
  let R = K0, korot = 0;
  for (let nro = 1; nro <= n; nro++) {
    const korko = Math.round(R * i);
    // viimeinen erä maksaa lainan loppuun täsmälleen
    const lyhennys = nro === n ? R : Math.min(R, Math.max(0, A - korko));
    erat.push({ nro, ennen: R, korko, lyhennys, era: korko + lyhennys, jalkeen: R - lyhennys });
    R -= lyhennys;
    korot += korko;
  }
  return { K: K0, i, A, erat, korot, yhteensa: K0 + korot };
}

/** Montako erää yhteen pylvääseen: kaikki erät erikseen, jos niitä on enintään `max`, muuten kokonaiset vuodet. */
export function ryhma(n: number, vuodessa: number, max = 36): number {
  if (n <= max) return 1;
  let g = Math.max(1, vuodessa);
  while (Math.ceil(n / g) > max) g += Math.max(1, vuodessa);
  return g;
}

export interface Pylvas {
  /** ensimmäinen ja viimeinen erä (1-alkuiset) */
  from: number;
  to: number;
  korko: number;
  lyhennys: number;
}

/** Erät pylväiksi, `g` erää kussakin. */
export function pylvaat(erat: Era[], g: number): Pylvas[] {
  const out: Pylvas[] = [];
  for (let a = 0; a < erat.length; a += g) {
    const osa = erat.slice(a, a + g);
    out.push({ from: osa[0].nro, to: osa[osa.length - 1].nro, korko: osa.reduce((s, e) => s + e.korko, 0), lyhennys: osa.reduce((s, e) => s + e.lyhennys, 0) });
  }
  return out;
}

/** "3,5" tai "3.5" → 3.5; tyhjä tai virheellinen → NaN. */
export const luku = (s: string) => (s.trim() ? Number(s.replace(/\s/g, '').replace(',', '.')) : NaN);
