// Viimeksi avatut sivut ja moduulit pikahakua varten. Vain tällä laitteella (ei synkata).
const KEY = 'pollo.recent';
export interface Recent {
  k: 'sivu' | 'moduuli';
  id: string;
}
export function recentOpened(): Recent[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
export function noteOpened(k: Recent['k'], id: string) {
  const list = [{ k, id }, ...recentOpened().filter((r) => !(r.k === k && r.id === id))].slice(0, 20);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* täysi tai estetty: ei haittaa */
  }
}
