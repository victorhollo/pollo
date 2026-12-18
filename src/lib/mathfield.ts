// Näkyvä kaavakenttä (MathLive), sama kirjoitustuntuma kuin Mathbookissa. Ladataan vasta, kun kaavaa muokataan.
// Kaava tallentuu edelleen LaTeXina; näkyvä kaava piirretään muualla KaTeXilla.
import { MathfieldElement } from 'mathlive';
import { SYMS } from './math';

// KaTeXin fontit tulevat jo katex.min.css:stä, äänet pois
MathfieldElement.fontsDirectory = null;
MathfieldElement.soundsDirectory = null;
MathfieldElement.decimalSeparator = ',';
MathfieldElement.locale = 'fi';

export type Field = MathfieldElement;

/** Kaavanapin LaTeX MathLiven muotoon: ensimmäiseen paikkaan maalattu kohta, muihin tyhjät paikat. */
export const snipFor = (snip: string) => snip.replace('{}', '{#@}').replaceAll('{}', '{#?}');

/** Kaavakenttä Mathbookin säädöin. */
export function field(latex: string, cls = ''): Field {
  const mf = new MathfieldElement();
  mf.className = cls;
  mf.mathVirtualKeyboardPolicy = 'manual';
  mf.smartFence = true;
  // potenssi pysyy auki numeron jälkeenkin (2^{2x+1}); siitä pois →-näppäimellä
  mf.smartSuperscript = false;
  mf.placeholder = '\\text{kaava}';
  mf.value = latex;

  let dead = false;
  mf.addEventListener(
    'compositionend',
    (e) => {
      if (!dead) return;
      dead = false;
      if (!e.data || e.data[0] !== '^') return;
      e.stopImmediatePropagation();
      e.composedPath()[0].dispatchEvent(new CompositionEvent('compositionend', { data: e.data.slice(1), bubbles: true, composed: true }));
    },
    true,
  );
  mf.addEventListener(
    'keydown',
    (e) => {
      if (mf.mode === 'latex' || e.metaKey || e.ctrlKey || e.altKey) return;
      // suomalainen näppäimistö: ^ on "kuollut" näppäin, joka odottaa seuraavaa. Aloitetaan potenssi heti.
      if (e.key === 'Dead' && e.code === 'BracketRight' && e.shiftKey) {
        e.preventDefault();
        e.stopImmediatePropagation();
        mf.executeCommand('moveToSuperscript');
        dead = true;
        return;
      }
      // selain lähettää ^-merkin vielä perään: pudotetaan se, ettei potenssi tuplaannu
      if (dead && e.key === '^') {
        e.preventDefault();
        e.stopImmediatePropagation();
        dead = false;
        return;
      }
      if (!['Shift', 'Dead', 'Process', 'Unidentified'].includes(e.key)) dead = false;
      // / maalatun kohdan kanssa: kasvatetaan valintaa kokonaisiin paloihin, ettei ^ katoa murtolukuun
      if (e.key !== '/' || mf.selectionIsCollapsed) return;
      const v0 = mf.value;
      const [a0, b0] = [...mf.selection.ranges[0]].sort((x, y) => x - y);
      const L = mf.lastOffset;
      const bad = (v: string) => /[\^_]\{\}|\\sqrt\{\}/.test(v.replace(/\\frac\{[^{}]*\}\{\\placeholder\{\}\}/, ''));
      for (let d = 0; d <= L; d++)
        for (const [a, b] of [[a0, b0 + d], [a0 - d, b0], [a0 - d, b0 + d]]) {
          if (a < 0 || b > L) continue;
          mf.value = v0;
          mf.selection = { ranges: [[a, b]] };
          mf.executeCommand(['insert', '\\frac{#@}{#?}']);
          if (!bad(mf.value)) {
            e.preventDefault();
            e.stopImmediatePropagation();
            mf.dispatchEvent(new Event('input', { bubbles: true }));
            return;
          }
        }
      mf.value = v0;
      mf.selection = { ranges: [[a0, b0]] };
    },
    true,
  );
  // \nthroot ja \cbrt eivät ole oikeita komentoja: juuriksi heti kun ne on kirjoitettu
  const ROOTS: Record<string, string> = { nthroot: '\\sqrt[#?]{#?}', cbrt: '\\sqrt[3]{#?}' };
  mf.addEventListener('input', () =>
    setTimeout(() => {
      if (mf.mode === 'latex') return;
      const m = /\\(nthroot|cbrt)$/.exec(mf.getValue(0, mf.position));
      if (!m) return;
      mf.executeCommand('deleteBackward');
      mf.insert(ROOTS[m[1]], { selectionMode: 'placeholder' });
    }, 0),
  );
  return mf;
}

/** Kentän LaTeX tallennettavaksi: kesken jäänyt \komento viimeistellään ensin, ettei se katoa. */
export function valueOf(mf: Field): string {
  if (mf.mode === 'latex') {
    try {
      mf.executeCommand('complete');
    } catch {
      /* ei kesken */
    }
  }
  return mf.value.replace(/\\placeholder\{\}/g, '').trim();
}

/** Merkkinapit kaavakentälle: painallus ei vie kohdistusta kentältä. */
export function symBar(mf: Field, cls = 'mf-bar'): HTMLDivElement {
  const bar = document.createElement('div');
  bar.className = cls;
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Kaavan merkit');
  for (const [label, snip, name] of SYMS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tb';
    b.textContent = label;
    b.title = snip.startsWith('^') ? `${name} (pois →-näppäimellä)` : name;
    b.setAttribute('aria-label', `${label}: ${name}`);
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => {
      if (!mf.hasFocus()) mf.focus();
      mf.insert(snipFor(snip), { selectionMode: 'placeholder', focus: true });
      mf.dispatchEvent(new Event('input', { bubbles: true }));
    });
    bar.append(b);
  }
  return bar;
}
