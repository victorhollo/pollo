// Versioiden vertailu: kappaleet rinnakkain (LCS) ja muuttuneen kappaleen sisällä sanat.

export type Seg = { t: 'same' | 'del' | 'add'; text: string };
export type Row = { t: 'same' | 'del' | 'add'; text: string } | { t: 'mod'; parts: Seg[] };

/** Pisin yhteinen alijono: palauttaa operaatiot järjestyksessä. */
export function lcs(a: string[], b: string[]): Seg[] {
  const n = a.length, m = b.length;
  // yhteinen alku ja loppu ensin, niin iso sivu pienellä muutoksella pysyy nopeana
  let s = 0;
  while (s < n && s < m && a[s] === b[s]) s++;
  let e = 0;
  while (e < n - s && e < m - s && a[n - 1 - e] === b[m - 1 - e]) e++;
  const A = a.slice(s, n - e), B = b.slice(s, m - e);
  const W = B.length + 1;
  const T = new Uint32Array((A.length + 1) * W);
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) T[i * W + j] = A[i] === B[j] ? T[(i + 1) * W + j + 1] + 1 : Math.max(T[(i + 1) * W + j], T[i * W + j + 1]);
  const out: Seg[] = a.slice(0, s).map((text) => ({ t: 'same', text }));
  let i = 0, j = 0;
  while (i < A.length && j < B.length) {
    if (A[i] === B[j]) (out.push({ t: 'same', text: A[i] }), i++, j++);
    else if (T[(i + 1) * W + j] >= T[i * W + j + 1]) out.push({ t: 'del', text: A[i++] });
    else out.push({ t: 'add', text: B[j++] });
  }
  while (i < A.length) out.push({ t: 'del', text: A[i++] });
  while (j < B.length) out.push({ t: 'add', text: B[j++] });
  return out.concat(a.slice(n - e).map((text) => ({ t: 'same' as const, text })));
}

/** Sanatason ero: peräkkäiset samanlaiset palat yhdistetään. */
export function wordDiff(a: string, b: string): Seg[] {
  const tok = (s: string) => s.split(/(\s+)/).filter(Boolean);
  const out: Seg[] = [];
  for (const x of lcs(tok(a), tok(b))) {
    const last = out[out.length - 1];
    if (last && last.t === x.t) last.text += x.text;
    else out.push({ ...x });
  }
  return out;
}

const words = (s: string) => new Set(s.toLowerCase().split(/\s+/).filter(Boolean));
/** Kuinka paljon kahdessa kappaleessa on samoja sanoja (0–1). */
function similar(a: string, b: string) {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / Math.max(A.size, B.size);
}

/** Kappaleiden ero; poistettu ja lisätty samankaltainen kappale näytetään yhtenä muutettuna. */
export function diffBlocks(oldB: string[], newB: string[]): Row[] {
  const ops = lcs(oldB, newB);
  const rows: Row[] = [];
  for (let k = 0; k < ops.length; ) {
    if (ops[k].t === 'same') {
      rows.push(ops[k++]);
      continue;
    }
    const dels: string[] = [], adds: string[] = [];
    while (k < ops.length && ops[k].t !== 'same') (ops[k].t === 'del' ? dels : adds).push(ops[k++].text);
    const used = new Set<number>();
    for (const d of dels) {
      const j = adds.findIndex((x, i) => !used.has(i) && similar(d, x) >= 0.4);
      if (j >= 0) {
        // lisätyt ennen paria omille riveilleen
        for (let i = 0; i < j; i++) if (!used.has(i)) (used.add(i), rows.push({ t: 'add', text: adds[i] }));
        used.add(j);
        rows.push({ t: 'mod', parts: wordDiff(d, adds[j]) });
      } else rows.push({ t: 'del', text: d });
    }
    adds.forEach((x, i) => !used.has(i) && rows.push({ t: 'add', text: x }));
  }
  return rows;
}

/** Sivun kappaleet tekstinä vertailua varten. Kaavat näkyvät LaTeXina. */
export function blocksOf(body: string, html: boolean): string[] {
  if (!html) return body.split(/\n\s*\n|\n/).map((s) => s.trim()).filter(Boolean);
  const doc = new DOMParser().parseFromString(body, 'text/html');
  doc.querySelectorAll('[data-latex]').forEach((x) => (x.textContent = `$${x.getAttribute('data-latex')}$`));
  return [...doc.querySelectorAll('h1,h2,h3,h4,h5,h6,p,pre,th,td,figcaption,summary,div[data-latex]')]
    .filter((x) => !x.parentElement?.closest('td,th,pre'))
    .map((x) => (x.textContent ?? '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}
