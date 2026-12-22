// Pöllö-kirjanmerkki: painetaan kirjan sivulla (esim. Nova, Kampus). Se etsii sivun pääsisällön,
// kopioi sen muotoiluineen leikepöydälle ja kertoo, jos teksti ei ole saatavilla (kuvina tai vieraassa kehyksessä).
// Toimii itsenäisesti toisella sivulla: ei tuonteja, ei ulkoisia tiedostoja.

/* eslint-disable */
function kirjanmerkki(appUrl: string) {
  const ID = 'pollo-kirjanmerkki';
  document.getElementById(ID)?.remove();
  const SKIP = 'script,style,noscript,template,svg,canvas,video,audio,iframe,button,input,select,textarea,nav,footer,aside,form,[aria-hidden="true"],[hidden],#' + ID;
  const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
  const docs: Document[] = [];
  const blocked: string[] = [];
  const walk = (d: Document) => {
    docs.push(d);
    d.querySelectorAll('iframe,frame').forEach((f: any) => {
      try {
        const cd = f.contentDocument;
        if (cd && cd.body) walk(cd);
        else if (f.src && !/^about:|^javascript:/.test(f.src)) blocked.push(f.src);
      } catch {
        if (f.src) blocked.push(f.src);
      }
    });
  };
  walk(document);
  const vis = (el: Element) => {
    const w = el.ownerDocument.defaultView!;
    const s = w.getComputedStyle(el);
    return s.display !== 'none' && s.visibility !== 'hidden';
  };
  // Novan sanataulukko: solussa on teksti ja sen tilalla näytettävä "?". Teksti otetaan, vaikka sarake olisi piilotettu.
  const SHOWN = '.table-shown-block';
  const MASK = '.table-hidden-block';
  const lenT = (el: Node) => (el.textContent || '').replace(/\s+/g, ' ').trim().length;
  const BLOCKED = new Set<string>();
  const INLINE = /^(inline|inline-block|contents)$/;
  const KEEP = /^(P|H[1-6]|UL|OL|LI|TABLE|THEAD|TBODY|TR|TD|TH|BLOCKQUOTE|PRE|CODE|B|STRONG|I|EM|MARK|SUB|SUP|A|BR|HR|SPAN|DIV|SECTION|ARTICLE|MAIN|HEADER|FIGURE|FIGCAPTION|DL|DT|DD|S)$/;
  /** Litistetty kopio: avoimet varjo-osat (shadow DOM), slotit ja saman osoitteen kehykset mukaan, piilotetut ja valikot pois. */
  const flat = (n: Node): Node | null => {
    if (n.nodeType === 3) return document.createTextNode(n.textContent || '');
    if (n.nodeType !== 1) return null;
    const el = n as Element;
    if (el.tagName === 'IFRAME' || el.tagName === 'FRAME') {
      let cd: Document | null = null;
      try { cd = (el as HTMLIFrameElement).contentDocument; } catch {}
      if (cd && cd.body) return flat(cd.body);
      const src = (el as HTMLIFrameElement).src;
      if (src && !/^about:|^javascript:/.test(src)) BLOCKED.add(src);
      return null;
    }
    // otsikko voi olla kokonaan nappina (Studeon avattava laatikko): sen teksti säilyy
    const h = el.tagName === 'BUTTON' ? el.closest('h1,h2,h3,h4,h5,h6') : null;
    const headBtn = !!h && lenT(h) === lenT(el);
    if ((el.matches(SKIP) && !headBtn) || el.matches(MASK + ',td [role="button"],th [role="button"]') || (!vis(el) && !el.matches(SHOWN))) return null;
    const st = el.ownerDocument.defaultView!.getComputedStyle(el);
    const tag = el.tagName;
    let name = KEEP.test(tag) ? tag : headBtn || INLINE.test(st.display) ? 'SPAN' : 'DIV';
    if (name === 'SPAN' && !headBtn && +st.fontWeight >= 600) name = 'STRONG';
    else if (name === 'SPAN' && st.fontStyle === 'italic') name = 'EM';
    const out = document.createElement(name);
    if (tag === 'A' && (el as HTMLAnchorElement).href) out.setAttribute('href', (el as HTMLAnchorElement).href);
    for (const a of ['colspan', 'rowspan', 'data-latex']) if (el.hasAttribute(a)) out.setAttribute(a, el.getAttribute(a)!);
    const kids: Node[] = [];
    const add = (list: Iterable<Node>) => {
      for (const k of list) {
        if (k instanceof Element && k.tagName === 'SLOT') {
          const as = (k as HTMLSlotElement).assignedNodes({ flatten: true });
          add(as.length ? as : k.childNodes);
        } else kids.push(k);
      }
    };
    add((el.shadowRoot ?? el).childNodes);
    for (const k of kids) { const f = flat(k); if (f) out.append(f); }
    return out;
  };
  /** Pääsisältö: mennään alaspäin niin kauan kuin yksi lapsi sisältää valtaosan tekstistä. */
  const main = (root: Element): Element => {
    let cur = root;
    for (;;) {
      const total = lenT(cur);
      const best = [...cur.children].sort((a, b) => lenT(b) - lenT(a))[0];
      // taulukkoa tai luetteloa ei avata: muuten rivit hajoavat irtotekstiksi
      if (!best || lenT(best) < total * 0.8 || /^(TABLE|DL|UL|OL)$/.test(best.tagName)) return cur;
      cur = best;
    }
  };
  /** Sanaluettelon (dl) parit: [sanat, käännökset]. */
  const dlPairs = (dl: Element): Element[][][] => {
    const out: Element[][][] = [];
    dl.querySelectorAll('dt,dd').forEach((x) => {
      if (x.closest('dl') !== dl) return;
      const last = out[out.length - 1];
      if (x.tagName === 'DD') last?.[1].push(x);
      else if (last && !last[1].length) last[0].push(x);
      else out.push([[x], []]);
    });
    return out;
  };
  const pairsOf = (all: string[][]) => {
    const rows = all.map((r) => r.filter(Boolean)).filter((r) => r.length);
    const two = rows.filter((r) => r.length === 2 && r[0].length <= 80 && r[1].length <= 120);
    return two.length >= 3 && two.length >= rows.length * 0.8 ? two : [];
  };
  // valinta voittaa: jos käyttäjä on maalannut osan, otetaan vain se
  let html = '';
  let from = 'sivu';
  for (const d of docs) {
    const sel = d.getSelection();
    if (sel && sel.rangeCount && sel.toString().trim().length > 40) {
      const box = d.createElement('div');
      for (let i = 0; i < sel.rangeCount; i++) {
        const range = sel.getRangeAt(i);
        let part: Node = range.cloneContents();
        // pelkät rivit maalattu: taulukon tai luettelon kuori takaisin ympärille
        const c = range.commonAncestorContainer;
        let a: Element | null = c.nodeType === 1 ? (c as Element) : c.parentElement;
        const shell = a?.closest('table,dl');
        while (shell && a) {
          const w = a.cloneNode(false);
          w.appendChild(part);
          part = w;
          a = a === shell ? null : a.parentElement;
        }
        box.append(part);
      }
      box.querySelectorAll(MASK + ',td button,th button,td [role="button"],th [role="button"],[style*="display: none"]:not(' + SHOWN + '),[style*="display:none"]:not(' + SHOWN + ')').forEach((x) => x.remove());
      html = box.innerHTML;
      from = 'valinta';
      break;
    }
  }
  let doc: Document = document;
  let top: Element | null = null;
  if (!html) {
    const root = (top = flat(document.body) as Element | null);
    if (root) {
      const m = main(root);
      html = m.innerHTML;
    }
  }
  blocked.forEach((u) => BLOCKED.add(u));
  blocked.length = 0;
  BLOCKED.forEach((u) => blocked.push(u));
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  tmp.querySelectorAll('tr').forEach((x) => { if (!lenT(x) && !x.querySelector('img')) x.remove(); });
  tmp.querySelectorAll<HTMLElement>(SHOWN).forEach((x) => x.removeAttribute('style'));
  // sanaluettelo (dl) taulukoksi, jotta sana ja käännös pysyvät samalla rivillä
  tmp.querySelectorAll('dl').forEach((dl) => {
    const g = dlPairs(dl);
    if (!pairsOf(g.map((r) => r.map((c) => c.map((x) => x.textContent || '').join(', ').trim()))).length) return;
    const t = document.createElement('table');
    const put = (tag: string, cells: Node[][]) => {
      const tr = t.insertRow();
      cells.forEach((c) => {
        const td = document.createElement(tag);
        c.forEach((x, i) => { if (i) td.append(', '); td.append(...x.childNodes); });
        tr.append(td);
      });
    };
    put('th', [[document.createElement('b')], [document.createElement('b')]]);
    t.rows[0].cells[0].textContent = 'Sana';
    t.rows[0].cells[1].textContent = 'Käännös';
    g.forEach((x) => put('td', x));
    dl.replaceWith(t);
  });
  html = tmp.innerHTML;
  // innerText tarvitsee sivulla olevan elementin, jotta rivinvaihdot tulevat oikein
  tmp.setAttribute('style', 'position:fixed;left:-99999px;top:0;width:800px');
  document.body.append(tmp);
  const text = tmp.innerText || tmp.textContent || '';
  tmp.remove();
  const n = words(text);
  const heads = tmp.querySelectorAll('h1,h2,h3,h4').length;
  const bolds = tmp.querySelectorAll('b,strong,[style*="font-weight"]').length;
  const imgs = [...document.querySelectorAll('img,canvas')].filter((x) => (x as HTMLElement).offsetWidth > 300 && (x as HTMLElement).offsetHeight > 300).length;
  let copied = false;
  if (n >= 20) {
    // sivun pääotsikko (h1) alkuun, jos valittu sisältö ei sitä sisällä
    const h1 = ((top ?? doc).querySelector('h1')?.textContent || '').replace(/\s+/g, ' ').trim();
    const title = h1 && !tmp.querySelector('h1') && !text.includes(h1) ? h1 : '';
    const plain = title ? title + '\n\n' + text : text;
    const full = title ? `<h1>${title.replace(/</g, '&lt;')}</h1>` + html : html;
    const on = (e: ClipboardEvent) => {
      e.preventDefault();
      e.clipboardData!.setData('text/html', full);
      e.clipboardData!.setData('text/plain', plain);
      copied = true;
    };
    document.addEventListener('copy', on, true);
    try { document.execCommand('copy'); } catch {}
    document.removeEventListener('copy', on, true);
    (window as any).__polloKirja = { html: full, text: plain, words: n, from };
  }
  // sanastot (esim. Studeon "Glossary: …"): kaksipalstaiset taulukot myös varjo-osista ja saman osoitteen kehyksistä
  const tidyT = (x: string) => x.replace(/\s+/g, ' ').trim();
  const gone = (el: Element) => !el.matches(SHOWN) && el.ownerDocument.defaultView!.getComputedStyle(el).display === 'none';
  const cellT = (el: Element): string => {
    let t = '';
    const eat = (node: Node) => {
      if (node.nodeType === 3) t += node.textContent;
      else if (node.nodeType === 1 && !(node as Element).matches('button,svg,script,style,[role="button"],' + MASK) && !gone(node as Element)) {
        const gap = /^(P|DIV|BR|LI|UL|OL)$/.test((node as Element).tagName) ? ' ' : '';
        t += gap;
        ((node as Element).shadowRoot ?? node).childNodes.forEach(eat);
        t += gap;
      }
    };
    el.childNodes.forEach(eat);
    return tidyT(t);
  };
  const GLOS = /^(glossary|vocabulary|key ?words|word ?list|sanasto|sanat|ordlista|ordförråd|glosor|wortschatz|vokabeln|vocabulaire|vocabulario)\b/i;
  const tables: Element[] = [];
  const blocks: Element[] = [];
  const dig = (root: ParentNode) => {
    root.querySelectorAll('*').forEach((el) => {
      if (el.id === ID) return;
      if (el.tagName === 'TABLE' || el.tagName === 'DL') tables.push(el);
      else if (el.childElementCount >= 3 && /^(DIV|UL|OL|SECTION|DL)$/.test(el.tagName) && !el.closest('nav,header,footer,table')) blocks.push(el);
      if (el.shadowRoot) dig(el.shadowRoot);
    });
  };
  docs.forEach((d) => dig(d));
  const rowsOf = (list: Element[]) => pairsOf(list.map((r) => [...r.children].map(cellT)));
  const rowsIn = (t: Element) =>
    t.tagName === 'DL' ? pairsOf(dlPairs(t).map((r) => r.map((c) => c.map(cellT).filter(Boolean).join(', ')))) : rowsOf([...(t as HTMLTableElement).rows]);
  const up = (el: Element): Element | null => el.parentElement ?? ((el.getRootNode() as ShadowRoot).host || null);
  const titleOf = (el: Element) => {
    let c: Element | null = el;
    for (let i = 0; c && i < 7; i++, c = up(c))
      for (let prevEl = c.previousElementSibling; prevEl; prevEl = prevEl.previousElementSibling) {
        const t = tidyT(prevEl.textContent || '');
        if (t) return t.length <= 80 ? t : '';
      }
    return '';
  };
  const shown = (el: Element) => el.getClientRects().length > 0;
  let found = tables.map((t) => ({ el: t, title: titleOf(t), rows: rowsIn(t) })).filter((x) => x.rows.length);
  // taulukko voi olla tehty tavallisista laatikoista
  if (!found.length) found = blocks.map((t) => ({ el: t, title: titleOf(t), rows: rowsOf([...t.children]) })).filter((x) => x.rows.length && GLOS.test(x.title));
  // suljettu laatikko kelpaa, jos se on nimetty sanastoksi
  const open = found.filter((x) => shown(x.el) || GLOS.test(x.title));
  const gloss = open.length ? open : found;
  const wordsN = gloss.reduce((k, x) => k + x.rows.length, 0);
  const wordsText = gloss.map((x) => (x.title ? `# ${x.title}\n` : '') + x.rows.map((r) => r.join('\t')).join('\n')).join('\n\n');
  (window as any).__polloSanat = wordsText;
  // tulos näkyviin
  const box = document.createElement('div');
  box.id = ID;
  box.setAttribute('style', 'position:fixed;z-index:2147483647;right:16px;bottom:16px;max-width:380px;padding:18px 20px;border-radius:18px;background:#fff;color:#0B2E40;box-shadow:0 12px 40px rgba(0,0,0,.25);font:15px/1.45 system-ui,sans-serif');
  const p = (t: string, b = false) => { const e = document.createElement(b ? 'b' : 'p'); e.textContent = t; e.setAttribute('style', 'display:block;margin:0 0 8px'); box.append(e); };
  const btn = (t: string, f: () => void, main = false) => {
    const e = document.createElement('button');
    e.textContent = t;
    e.setAttribute('style', `margin:4px 8px 0 0;padding:8px 14px;border:0;border-radius:99px;cursor:pointer;font:inherit;font-weight:600;background:${main ? '#0B2E40' : '#E8EEF1'};color:${main ? '#fff' : '#0B2E40'}`);
    e.onclick = f;
    box.append(e);
  };
  p('🦉 Pöllö', true);
  if (wordsN) {
    p(`Sanasto löytyi: ${wordsN} sanaa.`, true);
    gloss.slice(0, 6).forEach((x) => p(`${x.title || 'Sanasto'} (${x.rows.length})`));
    btn('Vie sanat Pöllöön', () => window.open(appUrl.split('#')[0] + '#/sanasto?sanat=' + encodeURIComponent(wordsText), '_blank'), true);
    btn('Kopioi sanat', () => {
      navigator.clipboard.writeText(wordsText).then(
        () => p('Sanat kopioitu. Liitä ne Pöllössä kohtaan Uusi sanasto.'),
        () => p('Kopiointi ei onnistunut. Käytä nappia Vie sanat Pöllöön.'),
      );
    });
    const hr = document.createElement('div');
    hr.setAttribute('style', 'height:14px');
    box.append(hr);
  }
  if (n >= 20) {
    p(`${copied ? 'Kopioitu' : 'Löytyi'} ${n} sanaa${from === 'valinta' ? ' (maalaamasi osa)' : ''}: ${heads} otsikkoa, ${bolds} lihavointia.`);
    p(copied ? (wordsN ? 'Koko sivu muistiinpanoiksi: avaa Pöllö ja liitä (Ctrl+V).' : 'Avaa Pöllö ja liitä (Ctrl+V) tekstikenttään.') : 'Kopiointi ei onnistunut. Kokeile painaa kirjanmerkkiä uudelleen.');
    if (blocked.length) p(`Huom: sivulla on ${blocked.length} kehys, johon ei päästy. Jos kappale puuttuu, avaa kehys alta.`);
  } else if (wordsN) {
    // pelkkä sanasto riittää
  } else if (blocked.length) {
    p('Kirjan teksti on kehyksessä, johon kirjanmerkki ei ylety. Avaa kehys omaan välilehteen ja paina kirjanmerkkiä siellä.');
  } else if (imgs) {
    p('Tekstiä ei löytynyt: kirja näyttää olevan kuvina. Käytä kuvakaappausta (ShareX) ja liitä kuva Pöllöön.');
  } else {
    p('Tekstiä ei löytynyt tältä sivulta. Avaa kappale näkyviin ja kokeile uudelleen, tai maalaa teksti ensin.');
  }
  if (n >= 20) btn('Avaa Pöllö', () => window.open(appUrl, '_blank'), !wordsN);
  blocked.slice(0, 3).forEach((u, i) => btn(blocked.length > 1 ? `Avaa kehys ${i + 1}` : 'Avaa kehys', () => window.open(u, '_blank'), n < 20));
  btn('Sulje', () => box.remove());
  document.body.append(box);
}

/** Kirjanmerkin osoite (javascript:...), joka avaa Pöllön Uusi materiaali -sivun. */
export function kirjanmerkkiUrl(appUrl: string): string {
  return 'javascript:' + encodeURIComponent(`(${kirjanmerkki.toString()})(${JSON.stringify(appUrl)});void 0`);
}
