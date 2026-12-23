// Ajatuskartta: Excalidraw-piirros, jossa on lisäksi karttanäppäimet (Tab = uusi haara, Enter = seuraava haara)
// ja oma työkalurivi. Jokainen muutos tallentuu sivulle (versiohistoria ja synkka toimivat kuten muistiinpanoissa).
import './excalidrawPath';
import '@excalidraw/excalidraw/index.css';
import { CaptureUpdateAction, Excalidraw, MainMenu, hashElementsVersion, newElementWith } from '@excalidraw/excalidraw';
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types';
import type { AppState, BinaryFileData, BinaryFiles, ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getData, updatePage, type Page } from '../lib/db';
import { fileUrl, isImageUrl, loadImg, putFile } from '../lib/files';
import { readKartta, writeKartta, type KFile } from '../lib/kartta';
import KaavaCard from './KaavaCard';
import { binaries } from './karttaKuva';
import { addChild, branchIndex, isNode, layout, layoutIfUntouched, makeImage, makeNode, recolor, removalIds, size, styleFor, treeOf, uid } from './mindmap';
import { Ikoni } from './Ikoni';

type El = ExcalidrawElement;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const BG = '#ffffff';

/** Excalidrawin kuva Pöllön kuvavarastoon kelpaavaksi (SVG ym. → PNG). */
async function toStorable(url: string): Promise<string> {
  if (isImageUrl(url)) return url;
  const img = await loadImg(url);
  const s = Math.min(1, 1600 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round((img.naturalWidth || 300) * s));
  c.height = Math.max(1, Math.round((img.naturalHeight || 150) * s));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

/** Vapaa kohta uudelle laatikolle: jos paikalla on jo jotain, siirretään sen alapuolelle. */
function freeSpot(els: readonly El[], x: number, y: number, w: number, h: number) {
  const boxes = els.filter((e) => !e.isDeleted && e.type !== 'arrow' && e.type !== 'line' && !(e.type === 'text' && (e as Any).containerId));
  for (let i = 0; i < 60; i++) {
    const hit = boxes.filter((e) => x < e.x + e.width + 16 && x + w + 16 > e.x && y < e.y + e.height + 16 && y + h + 16 > e.y);
    if (!hit.length) break;
    y = Math.max(...hit.map((e) => e.y + e.height)) + 24;
  }
  return { x, y };
}

const isTreeNode = (e: El | undefined) => isNode(e) && e!.type !== 'image';
const isKaava = (e: El | undefined) => !!e && !e.isDeleted && e.type === 'image' && typeof e.customData?.latex === 'string';

export default function Kartta({ page }: { page: Page }) {
  const wrap = useRef<HTMLDivElement>(null);
  const api = useRef<ExcalidrawImperativeAPI | null>(null);
  const saved = useRef(page.body); // sivun runko, joka vastaa näkyvää karttaa
  const fmap = useRef<Record<string, KFile>>(readKartta(page.body).files);
  const inflight = useRef(new Set<string>());
  const latest = useRef<{ els: readonly El[]; bg: string } | null>(null);
  const hash = useRef(-1);
  const dirty = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const fresh = useRef<{ id: string; started: boolean } | null>(null);
  const [init, setInit] = useState<{ elements: El[]; files: BinaryFileData[]; bg: string } | null>(null);
  const [sel, setSel] = useState<string | null>(null); // valittu karttasolmu (työkaluriviä varten)
  const [selKaava, setSelKaava] = useState<string | null>(null); // valittu kaava
  const [kaava, setKaava] = useState<{ latex: string; id?: string } | null>(null);

  const body = () => getData().pages.find((x) => x.id === page.id)?.body ?? '';
  const flush = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    if (!dirty.current || !latest.current) return;
    dirty.current = false;
    const els = latest.current.els.filter((e) => !e.isDeleted);
    const used = new Set(els.flatMap((e) => (e.type === 'image' && (e as Any).fileId ? [(e as Any).fileId as string] : [])));
    const files = Object.fromEntries([...used].filter((id) => fmap.current[id]).map((id) => [id, fmap.current[id]]));
    const bg = latest.current.bg;
    const b = !els.length && !body().trim() ? '' : writeKartta({ kartta: 1, elements: els as Any, files, ...(bg !== BG ? { bg } : {}) });
    saved.current = b;
    if (b !== body()) updatePage(page.id, { body: b });
  };
  const later = () => {
    dirty.current = true;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 800);
  };

  useEffect(() => {
    const d = readKartta(page.body);
    void binaries(d.files).then((files) => setInit({ elements: d.elements as Any, files, bg: d.bg ?? BG }));
    addEventListener('pagehide', flush);
    return () => (removeEventListener('pagehide', flush), flush());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sivulta lähdetään kesken solmun kirjoituksen (esim. selaimen Takaisin): teksti talteen ennen kuin Excalidraw purkautuu,
  // muuten viimeiset kirjaimet katoaisivat. Juuri tehty solmu, johon ei ehditty kirjoittaa, jää pois.
  useLayoutEffect(
    () => () => {
      const a = api.current;
      const ta = wrap.current?.querySelector<HTMLTextAreaElement>('textarea.excalidraw-wysiwyg');
      if (!a || !ta) return;
      if (ta.onblur) ta.onblur(new FocusEvent('blur'));
      else dispatchEvent(new Event('blur')); // Excalidraw kuuntelee tätä, kun kirjoitus on hetkeksi keskeytetty
      let els: readonly El[] = a.getSceneElementsIncludingDeleted();
      const fr = fresh.current;
      if (fr && !els.some((e) => !e.isDeleted && e.type === 'text' && (e as Any).containerId === fr.id && (e as Any).text.trim())) {
        const gone = removalIds(els, [fr.id]);
        els = els.map((e) => (gone.has(e.id) && !e.isDeleted ? (newElementWith(e, { isDeleted: true }) as El) : e));
      }
      latest.current = { els, bg: a.getAppState().viewBackgroundColor };
      dirty.current = true;
      flush();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // toiselta laitteelta tai historiasta palautettu kartta
  // Excalidrawin valikkonapilla ei ole nimeä ruudunlukijalle
  useEffect(() => {
    const el = document.querySelector('.kcanvas');
    const lab = () => el?.querySelectorAll('.main-menu-trigger:not([aria-label])').forEach((b) => b.setAttribute('aria-label', 'Valikko'));
    const mo = new MutationObserver(lab);
    if (el) mo.observe(el, { childList: true, subtree: true });
    lab();
    return () => mo.disconnect();
  }, [init]);
  useEffect(() => {
    const a = api.current;
    if (!a || dirty.current || page.body === saved.current) return;
    saved.current = page.body;
    const d = readKartta(page.body);
    fmap.current = { ...fmap.current, ...d.files };
    void binaries(d.files).then((files) => {
      a.addFiles(files);
      a.updateScene({ elements: d.elements as Any, appState: { viewBackgroundColor: d.bg ?? BG }, captureUpdate: CaptureUpdateAction.NEVER });
      hash.current = hashElementsVersion(a.getSceneElementsIncludingDeleted());
    });
  }, [page.body]);

  const onChange = (els: readonly El[], st: AppState, files: BinaryFiles) => {
    const bgWas = latest.current?.bg ?? init?.bg ?? BG;
    latest.current = { els, bg: st.viewBackgroundColor };
    const ids = Object.keys(st.selectedElementIds).filter((k) => st.selectedElementIds[k]);
    const one = ids.length === 1 ? els.find((e) => e.id === ids[0]) : undefined;
    const node = (st.editingTextElement as Any)?.containerId ?? (isTreeNode(one) ? one!.id : null);
    if (node !== sel) setSel(node);
    const k = isKaava(one) ? one!.id : null;
    if (k !== selKaava) setSelKaava(k);
    // uudet kuvat Pöllön kuvavarastoon
    for (const [id, f] of Object.entries(files)) {
      if (fmap.current[id] || inflight.current.has(id)) continue;
      inflight.current.add(id);
      void toStorable(f.dataURL)
        .then((u) => putFile(u))
        .then((pf) => {
          fmap.current[id] = { pf, mime: 'image/' + (/^data:image\/(\w+)/.exec(fileUrl(pf) ?? '')?.[1] ?? 'png') };
          later();
        })
        .catch(() => inflight.current.delete(id));
    }
    // juuri tehty solmu jäi tyhjäksi: pois (ja sen haara)
    const fr = fresh.current;
    if (fr) {
      if (st.editingTextElement) fr.started = true;
      else if (fr.started) {
        fresh.current = null;
        const n = els.find((e) => e.id === fr.id);
        const hasText = els.some((e) => !e.isDeleted && e.type === 'text' && (e as Any).containerId === fr.id && (e as Any).text.trim());
        setTimeout(() => (n && !n.isDeleted && !hasText ? remove([fr.id]) : relayout(fr.id)), 0);
      }
    }
    const h = hashElementsVersion(els);
    if (hash.current === -1) {
      hash.current = h;
      return;
    }
    if (h !== hash.current || st.viewBackgroundColor !== bgWas) {
      hash.current = h;
      later();
    }
  };

  /* ---------- karttatoiminnot ---------- */

  const scene = () => api.current!.getSceneElementsIncludingDeleted();
  const commit = (elements: El[], select?: string) =>
    api.current!.updateScene({
      elements,
      ...(select ? { appState: { selectedElementIds: { [select]: true }, selectedGroupIds: {} } as Any } : {}),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });

  /** Aloita uuden solmun kirjoitus (Excalidraw avaa tekstin, kun valittuna on yksi laatikko ja painetaan Enter). */
  const edit = (id: string) => {
    const a = api.current!;
    const els = scene();
    const t = treeOf(els);
    const lvl = t.level.get(id) ?? 0;
    const st = styleFor(lvl, branchIndex(t, id, els));
    const before = a.getAppState();
    a.updateScene({
      appState: { selectedElementIds: { [id]: true }, currentItemFontFamily: 6, currentItemFontSize: size(lvl).font, currentItemStrokeColor: st.text, currentItemTextAlign: 'center' } as Any,
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    fresh.current = { id, started: false };
    setTimeout(() => {
      const w = wrap.current;
      const box = w?.querySelector('.excalidraw');
      // jos käyttäjä ehtii jo kirjoittaa, tekstiä ei enää valita: seuraava kirjain korvaisi ensimmäisen
      let typed = false;
      const onInput = () => (typed = true);
      w?.addEventListener('input', onInput, true);
      box?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
      setTimeout(() => {
        w?.removeEventListener('input', onInput, true);
        a.updateScene({
          appState: { currentItemFontSize: before.currentItemFontSize, currentItemStrokeColor: before.currentItemStrokeColor, currentItemTextAlign: before.currentItemTextAlign } as Any,
          captureUpdate: CaptureUpdateAction.NEVER,
        });
        const ta = wrap.current?.querySelector<HTMLTextAreaElement>('textarea.excalidraw-wysiwyg');
        if (!typed) ta?.select();
      }, 30);
    }, 30);
  };

  /** Uusi haara (lapsi) tai seuraava haara (sisar). Ilman valintaa tyhjään karttaan tulee keskussolmu. */
  const add = (kind: 'lapsi' | 'sisar', from = sel) => {
    const a = api.current;
    if (!a) return;
    const els = scene();
    const t = treeOf(els);
    const f = from && els.find((e) => e.id === from && !e.isDeleted);
    if (!f) {
      const live = els.filter((e) => !e.isDeleted);
      if (live.some(isTreeNode)) return toastHere('Valitse ensin solmu, johon haara tulee.');
      const st = a.getAppState();
      const s = size(0);
      const cx = -st.scrollX + st.width / 2 / st.zoom.value - s.w / 2;
      const cy = -st.scrollY + st.height / 2 / st.zoom.value - s.h / 2;
      const at = freeSpot(els, cx, cy, s.w, s.h);
      const [root] = makeNode(at.x, at.y, 0, -1);
      commit([...els, root], root.id);
      return edit(root.id);
    }
    const parent = kind === 'lapsi' ? f.id : t.parent.get(f.id) ?? f.id;
    const r = addChild(els, parent, kind === 'sisar' && parent !== f.id ? f.id : undefined);
    commit(r.els, r.id);
    ensureVisible(r.id);
    edit(r.id);
  };

  /** Uusi solmu ei saa jäädä näkymän ulkopuolelle: tarvittaessa koko kartta näkyviin (vain loitontaen). */
  const ensureVisible = (id: string) => {
    const a = api.current;
    const e = a?.getSceneElements().find((x) => x.id === id);
    if (!a || !e) return;
    const st = a.getAppState();
    const z = st.zoom.value, m = 24 / z;
    const vx = -st.scrollX, vy = -st.scrollY, vw = st.width / z, vh = st.height / z;
    if (e.x >= vx + m && e.y >= vy + m && e.x + e.width <= vx + vw - m && e.y + e.height <= vy + vh - m) return;
    a.scrollToContent(a.getSceneElements(), { fitToViewport: true, viewportZoomFactor: 0.9, maxZoom: z, animate: false });
  };

  /** Kaava kuvana: valitun solmun uudeksi haaraksi, valitun kaavan tilalle tai keskelle näkymää. */
  const openKaava = () => {
    const e = selKaava ? scene().find((x) => x.id === selKaava) : undefined;
    setKaava(isKaava(e) ? { latex: String(e!.customData!.latex), id: e!.id } : { latex: '' });
  };
  const putKaava = async (latex: string) => {
    const a = api.current;
    if (!a) return;
    let r: { dataURL: string; w: number; h: number };
    try {
      r = await (await import('../lib/texsvg')).texToPng(latex);
    } catch (e) {
      return toastHere((e as Error).message);
    }
    const fileId = uid();
    a.addFiles([{ id: fileId, dataURL: r.dataURL, mimeType: 'image/png', created: Date.now() } as BinaryFileData]);
    const els = scene();
    const old = kaava?.id ? els.find((e) => e.id === kaava.id && !e.isDeleted) : undefined;
    if (old) {
      // sama kohta: reuna vanhemman puolella ja keskikohta pysyvät, jottei haara irtoa
      const left = (treeOf(els).side.get(old.id) ?? 1) > 0;
      const x = left ? old.x : old.x + old.width - r.w, y = old.y + (old.height - r.h) / 2;
      const cd = old.customData ?? {};
      const kept = cd.lx !== undefined && Math.abs(old.x - (cd.lx as number)) < 1 && Math.abs(old.y - (cd.ly as number)) < 1;
      const customData = { ...cd, latex, ...(kept ? { lx: Math.round(x), ly: Math.round(y) } : {}) };
      commit(els.map((e) => (e.id === old.id ? (newElementWith(e, { fileId, width: r.w, height: r.h, x, y, customData } as Any) as El) : e)), old.id);
      setTimeout(() => relayout(old.id), 0);
    } else if (sel && els.some((e) => e.id === sel && !e.isDeleted)) {
      const res = addChild(els, sel, undefined, () => makeImage(fileId, r.w, r.h, { latex }));
      commit(res.els, res.id);
      ensureVisible(res.id);
    } else {
      const st = a.getAppState();
      const at = freeSpot(els, -st.scrollX + st.width / 2 / st.zoom.value - r.w / 2, -st.scrollY + st.height / 2 / st.zoom.value - r.h / 2, r.w, r.h);
      const img = newElementWith(makeImage(fileId, r.w, r.h, { latex }), at as Any) as El;
      commit([...els, img], img.id);
      ensureVisible(img.id);
    }
    setKaava(null);
  };

  const [note, setNote] = useState('');
  const toastHere = (m: string) => {
    setNote(m);
    setTimeout(() => setNote(''), 2600);
  };

  const remove = (ids: string[]) => {
    const els = scene();
    const gone = removalIds(els, ids);
    commit(els.map((e) => (gone.has(e.id) && !e.isDeleted ? newElementWith(e, { isDeleted: true }) : e)));
  };

  /** Kirjoituksen jälkeen solmun koko voi muuttua: järjestetään, jos puuta ei ole siirrelty käsin. */
  const relayout = (id: string) => {
    const els = scene();
    const t = treeOf(els);
    const root = t.root.get(id);
    if (!root) return;
    const next = layoutIfUntouched(els, root);
    if (next) api.current!.updateScene({ elements: next, captureUpdate: CaptureUpdateAction.EVENTUALLY });
  };

  const arrange = () => {
    const els = scene();
    commit(layout(els));
    setTimeout(fit, 30);
  };
  const colors = () => commit(recolor(scene()));
  const fit = () => api.current?.scrollToContent(undefined, { fitToViewport: true, viewportZoomFactor: 0.9, maxZoom: 1.2, animate: true });

  // tyhjä kartta: keskussolmu valmiiksi kirjoitettavaksi
  useEffect(() => {
    if (!init || init.elements.some((e) => !e.isDeleted)) return;
    const t = setTimeout(() => api.current && !api.current.getSceneElements().length && add('lapsi', null), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [init]);

  // näppäimet: Tab = haara, Enter kirjoittaessa = seuraava haara, Delete poistaa solmun haaroineen
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const a = api.current;
      if (!e.isTrusted || !a || !wrap.current?.contains(e.target as Node) || !(e.target as Element).closest?.('.excalidraw')) return;
      const st = a.getAppState();
      const els = a.getSceneElements();
      const editing = st.editingTextElement;
      const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
      const ids = Object.keys(st.selectedElementIds).filter((k) => st.selectedElementIds[k]);
      const t = treeOf(els);
      const inTree = (id: string | null | undefined) => !!id && (t.level.has(id) || !!els.find((x) => x.id === id)?.customData?.mm);
      const target = editing ? (editing as Any).containerId as string | null : ids.length === 1 ? ids[0] : null;
      // Enter valitussa kaavassa avaa kaavan muokkauksen (Excalidraw aloittaisi kuvan rajauksen)
      const one = ids.length === 1 ? els.find((x) => x.id === ids[0]) : undefined;
      if (e.key === 'Enter' && plain && !editing && isKaava(one)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return setKaava({ latex: String(one!.customData!.latex), id: one!.id });
      }
      const isEnter = e.key === 'Enter' && plain && !e.shiftKey && !!editing;
      if ((e.key === 'Tab' && plain && !e.shiftKey) || isEnter) {
        if (!inTree(target) || !isTreeNode(els.find((x) => x.id === target))) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (editing) (e.target as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
        fresh.current = null;
        setTimeout(() => add(e.key === 'Tab' ? 'lapsi' : 'sisar', target), 0);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && plain && !editing && ids.length && ids.every((id) => inTree(id) || els.find((x) => x.id === id)?.customData?.mm)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        remove(ids);
      }
    };
    // kaksoisnapautus kaavaan avaa kaavan muokkauksen (Excalidraw avaisi kuvan rajauksen)
    const dbl = (e: MouseEvent) => {
      const a = api.current;
      if (!a || !(e.target as Element).closest?.('.excalidraw canvas')) return;
      const st = a.getAppState();
      const ids = Object.keys(st.selectedElementIds).filter((k) => st.selectedElementIds[k]);
      const k = ids.length === 1 ? a.getSceneElements().find((x) => x.id === ids[0]) : undefined;
      if (!isKaava(k)) return;
      const p = { x: (e.clientX - st.offsetLeft) / st.zoom.value - st.scrollX, y: (e.clientY - st.offsetTop) / st.zoom.value - st.scrollY };
      if (p.x < k!.x || p.y < k!.y || p.x > k!.x + k!.width || p.y > k!.y + k!.height) return;
      e.preventDefault();
      e.stopPropagation();
      setKaava({ latex: String(k!.customData!.latex), id: k!.id });
    };
    addEventListener('keydown', key, true);
    wrap.current?.addEventListener('dblclick', dbl, true);
    const w = wrap.current;
    return () => (removeEventListener('keydown', key, true), w?.removeEventListener('dblclick', dbl, true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="kartta" ref={wrap}>
      <div className="kbar" role="toolbar" aria-label="Karttatyökalut">
        <button className="btn" onClick={() => add('lapsi')} title="Uusi haara valittuun solmuun (Tab)">
          + Haara <kbd>Tab</kbd>
        </button>
        <button className="btn" onClick={() => add('sisar')} disabled={!sel} title="Uusi haara valitun viereen (Enter kirjoittaessa)">
          + Viereen <kbd>Enter</kbd>
        </button>
        <span className="sep" aria-hidden="true" />
        <button className="btn" onClick={openKaava} title={selKaava ? 'Muokkaa valittua kaavaa (myös kaksoisnapautus)' : sel ? 'Kaava uudeksi haaraksi valittuun solmuun' : 'Lisää kaava karttaan'}>
          <Ikoni n="summa" /> {selKaava ? 'Muokkaa kaavaa' : 'Kaava'}
        </button>
        <span className="sep" aria-hidden="true" />
        <button className="btn ghost" onClick={arrange} title="Asettelee haarat siististi keskussolmun ympärille">Järjestä</button>
        <button className="btn ghost" onClick={colors} title="Jokainen päähaara saa oman värinsä">Värit</button>
        <button className="btn ghost" onClick={fit} title="Koko kartta näkyviin">Näytä kaikki</button>
        {note && <span className="small kb-note" role="status">{note}</span>}
      </div>
      {kaava && <KaavaCard key={kaava.id ?? 'uusi'} start={kaava.latex} editing={!!kaava.id} onDone={putKaava} onClose={() => setKaava(null)} />}
      <div className="kcanvas">
        {init ? (
          <Excalidraw
            excalidrawAPI={(x) => {
              // avattaessa koko kartta näkyviin (ei suurenneta, eikä loitonneta lukukelvottomaksi)
              if (!api.current && x) setTimeout(() => x.getSceneElements().length && x.scrollToContent(undefined, { fitToViewport: true, viewportZoomFactor: 0.9, maxZoom: 1, minZoom: 0.5, animate: false }), 60);
              api.current = x;
            }}
            initialData={{
              elements: init.elements,
              files: init.files as Any,
              appState: { viewBackgroundColor: init.bg, currentItemFontFamily: 6, currentItemRoughness: 0, currentItemRoundness: 'round', currentItemStrokeColor: '#003249' } as Any,
              scrollToContent: true,
            }}
            onChange={onChange}
            langCode="fi-FI"
            aiEnabled={false}
            UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, export: false, toggleTheme: false, saveAsImage: true, clearCanvas: false, changeViewBackgroundColor: true }, tools: { image: true } }}
          >
            <MainMenu>
              <MainMenu.DefaultItems.SaveAsImage />
              <MainMenu.DefaultItems.SearchMenu />
              <MainMenu.DefaultItems.Help />
              <MainMenu.Separator />
              <MainMenu.DefaultItems.ChangeCanvasBackground />
            </MainMenu>
          </Excalidraw>
        ) : (
          <div className="progress"><div className="spin" /> Avataan karttaa…</div>
        )}
      </div>
      <p className="small muted khelp">
        <b>Tab</b> uusi haara · <b>Enter</b> seuraava haara · <b>Vaihto+Enter</b> rivinvaihto · kaksoisnapautus muokkaa · <b>Delete</b> poistaa solmun (alahaarat jäävät)
      </p>
    </div>
  );
}
