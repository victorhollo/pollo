// Ääneen luku kielten korteissa selaimen omalla puheella. Kieli päätellään oppiaineen koodista (ENA → englanti).
const LANGS: [RegExp, string][] = [
  [/^EN/i, 'en-GB'],
  [/^RU/i, 'sv-SE'],
  [/^SA/i, 'de-DE'],
  [/^RA/i, 'fr-FR'],
  [/^ES/i, 'es-ES'],
  [/^IT/i, 'it-IT'],
  [/^VE/i, 'ru-RU'],
  [/^JA/i, 'ja-JP'],
  [/^KI/i, 'zh-CN'],
  [/^PO/i, 'pt-PT'],
  [/^S2/i, 'fi-FI'],
];

/** Oppiaineen kieli puhetta varten, tai tyhjä (esim. B2-kieli, jonka kieltä ei tiedä). */
export const langOf = (code = '') => (typeof speechSynthesis === 'undefined' ? '' : LANGS.find(([r]) => r.test(code))?.[1] ?? '');

const plain = (t: string) => t.replace(/\$\$?([^$]*)\$\$?/g, '$1').replace(/[*_`#>[\]]/g, '').replace(/\s+/g, ' ').trim();

/** Lukee tekstin ääneen. Palauttaa false, jos laitteessa ei ole kielen ääntä. */
export function speak(text: string, lang: string, o: { rate?: number; onEnd?: () => void } = {}): boolean {
  const s = window.speechSynthesis;
  if (!s || !text.trim()) return false;
  const voices = s.getVoices();
  const two = lang.slice(0, 2).toLowerCase();
  const fits = voices.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(two));
  if (voices.length && !fits.length) return false;
  const u = new SpeechSynthesisUtterance(plain(text));
  u.lang = lang;
  u.voice = fits.find((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase()) ?? fits[0] ?? null;
  u.rate = o.rate ?? 0.9;
  if (o.onEnd) u.onend = o.onEnd;
  s.cancel();
  s.speak(u);
  return true;
}
