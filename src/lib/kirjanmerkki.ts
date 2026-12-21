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
  const len = (el: Element) => ((el as HTMLElement).innerText || '').length;
  /** Pääsisältö: mennään alaspäin niin kauan kuin yksi lapsi sisältää valtaosan tekstistä. */
  const main = (d: Document): Element | null => {
    const pref = d.querySelector('article,main,[role="main"]');
    let cur: Element = pref && len(pref) > len(d.body) * 0.5 ? pref : d.body;
    for (;;) {
      const total = len(cur);
      const kids = [...cur.children].filter((c) => !c.matches(SKIP) && vis(c));
      const best = kids.sort((a, b) => len(b) - len(a))[0];
      if (!best || len(best) < total * 0.8) return cur;
      cur = best;
    }
  };
  // valinta voittaa: jos käyttäjä on maalannut osan, otetaan vain se
  let html = '';
  let from = 'sivu';
  for (const d of docs) {
    const sel = d.getSelection();
    if (sel && sel.rangeCount && sel.toString().trim().length > 40) {
      const box = d.createElement('div');
      for (let i = 0; i < sel.rangeCount; i++) box.append(sel.getRangeAt(i).cloneContents());
      html = box.innerHTML;
      from = 'valinta';
      break;
    }
  }
  let doc: Document = document;
  if (!html) {
    let best: Element | null = null;
    for (const d of docs) {
      const m = main(d);
      if (m && (!best || len(m) > len(best))) ((best = m), (doc = d));
    }
    if (best) {
      const c = best.cloneNode(true) as Element;
      // piilotetut ja valikot pois; vertailu kloonin ja alkuperäisen välillä samassa järjestyksessä
      const orig = [...best.querySelectorAll('*')];
      const copy = [...c.querySelectorAll('*')];
      orig.forEach((o, i) => {
        if (copy[i] && (o.matches(SKIP) || !vis(o))) copy[i].setAttribute('data-pollo-pois', '');
      });
      c.querySelectorAll('[data-pollo-pois]').forEach((x) => x.remove());
      // lihavointi tyylinä (esim. span font-weight) talteen
      orig.forEach((o, i) => {
        const k = copy[i];
        if (!k) return;
        if (o.tagName === 'SPAN') {
          const w = o.ownerDocument.defaultView!.getComputedStyle(o);
          if (+w.fontWeight >= 600 && !o.closest('h1,h2,h3,h4,h5,h6,b,strong')) k.setAttribute('style', 'font-weight:700');
          else k.removeAttribute('style');
        }
      });
      html = c.innerHTML;
    }
  }
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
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
    const title = (doc.querySelector('h1,h2')?.textContent || doc.title || '').trim();
    const full = title && !text.trim().startsWith(title) ? `<h2>${title.replace(/</g, '&lt;')}</h2>` + html : html;
    const on = (e: ClipboardEvent) => {
      e.preventDefault();
      e.clipboardData!.setData('text/html', full);
      e.clipboardData!.setData('text/plain', text);
      copied = true;
    };
    document.addEventListener('copy', on, true);
    try { document.execCommand('copy'); } catch {}
    document.removeEventListener('copy', on, true);
    (window as any).__polloKirja = { html: full, text, words: n, from };
  }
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
  if (n >= 20) {
    p(`${copied ? 'Kopioitu' : 'Löytyi'} ${n} sanaa${from === 'valinta' ? ' (maalaamasi osa)' : ''}: ${heads} otsikkoa, ${bolds} lihavointia.`);
    p(copied ? 'Avaa Pöllö ja liitä (Ctrl+V) tekstikenttään.' : 'Kopiointi ei onnistunut. Kokeile painaa kirjanmerkkiä uudelleen.');
    if (blocked.length) p(`Huom: sivulla on ${blocked.length} kehys, johon ei päästy. Jos kappale puuttuu, avaa kehys alta.`);
  } else if (blocked.length) {
    p('Kirjan teksti on kehyksessä, johon kirjanmerkki ei ylety. Avaa kehys omaan välilehteen ja paina kirjanmerkkiä siellä.');
  } else if (imgs) {
    p('Tekstiä ei löytynyt: kirja näyttää olevan kuvina. Käytä kuvakaappausta (ShareX) ja liitä kuva Pöllöön.');
  } else {
    p('Tekstiä ei löytynyt tältä sivulta. Avaa kappale näkyviin ja kokeile uudelleen, tai maalaa teksti ensin.');
  }
  if (n >= 20) btn('Avaa Pöllö', () => window.open(appUrl, '_blank'), true);
  blocked.slice(0, 3).forEach((u, i) => btn(blocked.length > 1 ? `Avaa kehys ${i + 1}` : 'Avaa kehys', () => window.open(u, '_blank'), n < 20));
  btn('Sulje', () => box.remove());
  document.body.append(box);
}

/** Kirjanmerkin osoite (javascript:...), joka avaa Pöllön Uusi materiaali -sivun. */
export function kirjanmerkkiUrl(appUrl: string): string {
  return 'javascript:' + encodeURIComponent(`(${kirjanmerkki.toString()})(${JSON.stringify(appUrl)});void 0`);
}
