// Vuodenaika pöllön ympärille. Oma tiedosto, jotta sivu voi kysyä sitä ilman 3D-kirjastoa.
export type Vuodenaika = 'talvi' | 'syksy' | null;
/** Joulu–helmikuu on talvi, syys–marraskuu syksy. Muulloin oksa on kuten ennen. */
export const vuodenaika = (d = new Date()): Vuodenaika => {
  const m = (import.meta.env.DEV ? (window as { __kk?: number }).__kk : undefined) ?? d.getMonth() + 1;
  return m === 12 || m <= 2 ? 'talvi' : m >= 9 && m <= 11 ? 'syksy' : null;
};
