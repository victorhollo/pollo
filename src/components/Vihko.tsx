// Laskuvihko: Mathbook upotettuna (?upotus=1). Vihko tulee sivun tekstistä ja jokainen muutos tallentuu takaisin
// sivulle, joten versiohistoria ja synkka toimivat. Mathbookin "Tehtäväkortti"-napista valitut rivit tulevat tänne kortiksi.
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '../App';
import { canSee, hasKey, kayttoNyt, LASKURI_MUUTTUI } from '../lib/ai';
import { checkVihko, type VihkoMode } from '../lib/apuri';
import { examDateOf, getData, putTaskCard, updateModule, updatePage, type Page } from '../lib/db';
import { ownAnswer, surelyRight } from '../lib/laskuaine';
import { hasMath, useMath } from '../lib/math';
import { href } from '../lib/router';
import { aineOf, avattu, isoDay, kesken, nextTyo, palaaTanaan, plusDays, record, sameTaskChecked, setApu, setVarmuus, startTask, TASOT, tyoAt, undoRecord } from '../lib/suunnitelma';
import { blocksToTask, editedRow, readDoc, taskBack, taskToBlocks, vihkoTasks, vihkoText, type MbBlock } from '../lib/vihko';
import { Ikoni } from './Ikoni';
import { LiveMd, useStream } from './Live';
import { MathText } from './MathText';
import { Paluurata } from './Paluurata';

const SRC = new URL(import.meta.env.VITE_MATHBOOK || (import.meta.env.DEV ? 'http://localhost:8813/' : '/mathbook/app/'), location.href);
SRC.searchParams.set('upotus', '1');

/** ans = uusilla luvuilla tehdyn tehtävän tarkistettu vastaus: vihkoon tulee vain tehtävä ja tyhjä Vastaus-rivi. */
type Draft = { taskId: string; blocks: MbBlock[]; front: string; back: string; busy?: boolean; err?: string; added?: boolean; ans?: string; showAns?: boolean };

/** epavarma = tehtävän oma vastaus voi olla väärin, eikä tulosta kirjattu. virhe = tarkistus löysi virheen ja kirjasi tuloksen tälle työlle. */
/** varma = Vastaus-rivi on sama kuin tehtävän vastaus: tulos kirjattiin ilman tekoälyä. vaiheet = sen jälkeen pyydetty välivaiheiden tarkistus, joka ei muuta tulosta. */
type Help = { mode: VihkoMode; busy: boolean; text: string; err?: string; old?: boolean; epavarma?: boolean; virhe?: string; peruttu?: boolean; varma?: boolean; vaiheet?: boolean };

/** Parempien Gemini-mallien pyynnöt tänään tällä laitteella. Muilla palveluilla ei mitään. */
export function AiLaskuri() {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    addEventListener(LASKURI_MUUTTUI, f);
    addEventListener('storage', f);
    return () => (removeEventListener(LASKURI_MUUTTUI, f), removeEventListener('storage', f));
  }, []);
  const k = kayttoNyt();
  return k && <span className={'small ai-laskuri' + (k.full ? ' taynna' : ' muted')} title={k.title}>{k.text}</span>;
}

export function Vihko({ page }: { page: Page }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const shown = useRef<string | null>(null); // vihko, joka Mathbookissa on nyt auki
  const pending = useRef<string | null>(null); // Mathbookin muutos, jota ei ole vielä tallennettu sivulle
  const timer = useRef<number | undefined>(undefined);
  const ctrl = useRef<AbortController | null>(null);
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [gone, setGone] = useState(false);
  useMath(!!draft);
  const edited = useRef<string | null>(avattu.row); // viimeksi muokattu rivi: siitä tarkistus tietää, mikä tehtävä on kesken
  const helpCtrl = useRef<AbortController | null>(null);
  const ohitetut = useRef(new Set<string>());
  const [pick, setPick] = useState(''); // valittu tehtävä, tyhjä = viimeksi muokattu
  const [help, setHelp] = useState<Help | null>(null);
  const live = useStream();
  const [making, setMaking] = useState(false);
  const [, moved] = useState(0); // muokattu rivi vaihtui
  const tasks = useMemo(() => vihkoTasks(readDoc(page.body)?.blocks ?? []), [page.body]);
  const picked = tasks.some((t) => t.id === pick) ? pick : '';

  // harjoitussuunnitelman tehtävä, jota nyt lasketaan
  const mod = getData().modules.find((x) => x.id === page.moduleId);
  const own = (blocks = readDoc(page.body)?.blocks ?? []) => tyoAt(getData().modules.find((x) => x.id === page.moduleId)?.suunnitelma, blocks, picked || edited.current);
  const tyo = own()?.tyo;
  const paluu = tyo && mod?.suunnitelma?.tyot.find((t) => t.askel && !t.done && t.text === tyo.text);

  const send = (m: object) => frame.current?.contentWindow?.postMessage({ mathbook: 1, ...m }, SRC.origin);
  const body = () => getData().pages.find((x) => x.id === page.id)?.body ?? '';
  const flush = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const b = pending.current;
    pending.current = null;
    if (b !== null && b !== body()) updatePage(page.id, { body: b });
  };

  useEffect(() => {
    const on = (e: MessageEvent) => {
      const m = e.data;
      if (e.source !== frame.current?.contentWindow || e.origin !== SRC.origin || !m || m.mathbook !== 1) return;
      if (m.cmd === 'ready') {
        shown.current = body();
        send({ cmd: 'load', data: shown.current });
        setReady(true);
      } else if (m.cmd === 'autosave' && typeof m.data === 'string') {
        if (m.data === shown.current) return;
        const row = editedRow(readDoc(shown.current ?? '')?.blocks ?? [], readDoc(m.data)?.blocks ?? []);
        if (row) {
          if (edited.current !== row) (edited.current = row), moved((n) => n + 1);
          setHelp((h) => (h && !h.old ? { ...h, old: true } : h));
        }
        shown.current = pending.current = m.data;
        clearTimeout(timer.current);
        timer.current = window.setTimeout(flush, 800);
      } else if (m.cmd === 'card' && Array.isArray(m.blocks) && m.blocks.length) {
        const t = blocksToTask(m.blocks);
        if (!t.q && !t.steps.length) return toast('Valituilla riveillä ei ole tehtävää.');
        setDraft({ taskId: m.blocks[0].id, blocks: m.blocks, front: t.q, back: taskBack(t) });
      }
    };
    addEventListener('message', on);
    addEventListener('pagehide', flush);
    const slow = window.setTimeout(() => setGone(true), 15000);
    return () => (removeEventListener('message', on), removeEventListener('pagehide', flush), clearTimeout(slow), flush(), ctrl.current?.abort(), helpCtrl.current?.abort());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // toiselta laitteelta tai historiasta palautettu vihko
  useEffect(() => {
    if (!ready || pending.current !== null || page.body === shown.current) return;
    shown.current = page.body;
    send({ cmd: 'load', data: page.body });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.body, ready]);

  const make = () => {
    if (!draft) return;
    if (!draft.front.trim()) return toast('Kortin kysymys puuttuu.');
    flush();
    putTaskCard(page.id, draft.taskId, draft.front.trim(), draft.back.trim() || 'Ratkaisu puuttuu vielä.');
    setDraft(null);
    toast('Tehtäväkortti tehty. Se tulee kertaukseen.');
  };
  const variant = async () => {
    if (!draft) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setDraft({ ...draft, busy: true, err: undefined });
    try {
      // sovellus laskee luvut ja kaksi erillistä ratkaisua tarkistaa vastauksen, kuten harjoitussuunnitelman tehtävissä
      const v = await sameTaskChecked(blocksToTask(draft.blocks), (mod && aineOf(mod)) ?? 'MA', c.signal);
      const rows: MbBlock[] = [...taskToBlocks({ q: v.q, steps: [''], ans: '' }), { id: 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: 'text', html: '<b>Oma vastaus:</b> ' }];
      send({ cmd: 'insert', blocks: rows });
      setDraft((d) => d && { ...d, busy: false, added: true, ans: v.ans });
    } catch (e) {
      if (!c.signal.aborted) setDraft((d) => d && { ...d, busy: false, err: (e as Error).message });
    }
  };
  /** vaiheet = välivaiheiden tarkistus oikein kirjatulle vastaukselle: tekoäly tarkistaa, tulos ei muutu. */
  const ask = async (mode: VihkoMode, vaiheet = false) => {
    helpCtrl.current?.abort();
    const c = new AbortController();
    helpCtrl.current = c;
    live.reset();
    setHelp({ mode, busy: true, text: '', vaiheet });
    // Mathbook lähettää viimeisen muutoksen pienellä viiveellä
    await new Promise((r) => setTimeout(r, 300));
    if (c.signal.aborted) return;
    flush();
    setHelp({ mode, busy: true, text: '', vaiheet });
    const blocks = readDoc(body())?.blocks ?? [];
    const mine = own(blocks);
    const v = vihkoText(mine?.blocks ?? blocks, mine ? null : picked || edited.current);
    if (!v.text) return setHelp({ mode, busy: false, text: '', err: 'Vihko on vielä tyhjä. Kirjoita ensin tehtävä.' });
    const aine = mod && aineOf(mod);
    // Vastaus-rivi on varmasti sama kuin tehtävän vastaus: oikein ilman tekoälyä, päivän raja säästyy
    if (mode === 'kohta' && !vaiheet && mine && mod && aine && mine.tyo.ans && surelyRight(v.text, mine.tyo.ans, aine)) {
      record(mod.id, mine.tyo.id, true);
      return setHelp({ mode, busy: false, varma: true, text: '**Oikein**\n\nVastauksesi on sama kuin tehtävän vastaus. Pöllö ei kysynyt tekoälyltä, joten välivaiheita ei tarkistettu.' });
    }
    try {
      const text = (await checkVihko(mode, v.text, canSee() ? v.images : [], c.signal, (t) => !c.signal.aborted && live.push(t), { aine, ans: mine?.tyo.ans })).trim();
      if (c.signal.aborted) return;
      let epavarma = false, virhe: string | undefined;
      if (mine && mod && !vaiheet) {
        const verdict = mode === 'kohta' ? text.match(/^[\s*#]*(oikein tähän asti|oikein|tässä on virhe|vastaus voi olla väärin)/i)?.[1].toLowerCase() : '';
        // vastausrivi eroaa tehtävän vastauksesta, mutta virhettä ei löydy: tehtävän oma vastaus voi olla väärin
        const eroaa = aine && mine.tyo.ans ? ownAnswer(v.text, mine.tyo.ans, aine) === 'eri' : false;
        if (mode === 'vihje') setApu(mod.id, mine.tyo.id);
        else if (mode === 'ratkaisu') record(mod.id, mine.tyo.id, false);
        else if (verdict === 'vastaus voi olla väärin' || (eroaa && verdict?.startsWith('oikein'))) epavarma = true;
        else if (verdict === 'oikein' || verdict === 'tässä on virhe') {
          record(mod.id, mine.tyo.id, verdict === 'oikein');
          if (verdict === 'tässä on virhe') virhe = mine.tyo.id;
        }
      }
      setHelp((h) => h && { ...h, busy: false, text, epavarma, virhe });
    } catch (e) {
      if (!c.signal.aborted) setHelp((h) => h && { ...h, busy: false, err: (e as Error).message });
    }
  };
  const next = async (faulty = false) => {
    if (!mod?.suunnitelma || making) return;
    const old = tyo;
    if (faulty && old) undoRecord(mod.id, old.id);
    const s = getData().modules.find((x) => x.id === mod.id)?.suunnitelma;
    // toinen kesken jäänyt tehtävä tässä vihkossa avataan ennen uutta; ohitettuun ei palata samalla käynnillä
    if (old && !old.tulos) ohitetut.current.add(old.id);
    const k = s && !faulty ? kesken({ ...s, tyot: s.tyot.filter((x) => x.vihkoId === page.id && x.id !== old?.id && !ohitetut.current.has(x.id)) }) : null;
    if (k?.blockId) {
      setPick(k.blockId);
      helpCtrl.current?.abort();
      return setHelp(null);
    }
    const t = s && (faulty && old ? s.tyot.find((x) => x.id === old.id) : nextTyo(s, examDateOf(getData(), mod)));
    if (!t) return;
    setMaking(true);
    try {
      await startTask(mod, t, undefined, async () => {
        // viimeiset näppäilyt talteen ennen kuin vihko ladataan uuden tehtävän kanssa
        if (frame.current) frame.current.inert = true;
        await new Promise((r) => setTimeout(r, 400));
        flush();
      });
      edited.current = avattu.row;
      setPick('');
      helpCtrl.current?.abort();
      setHelp(null);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      if (frame.current) frame.current.inert = false;
      setMaking(false);
    }
  };
  // tarkistus sanoi virheeksi oikean ratkaisun: tulos pois, tehtävä jää vihkoon ja sen voi tarkistaa uudelleen
  const wrongCheck = () => {
    const plan = () => getData().modules.find((x) => x.id === mod?.id)?.suunnitelma;
    const t = plan()?.tyot.find((x) => x.id === help?.virhe);
    if (!mod || !t?.tulos) return;
    undoRecord(mod.id, t.id);
    // undoResult irrottaa työn vihkon tehtävästä, joten se liitetään takaisin
    const s = plan();
    if (s) updateModule(mod.id, { suunnitelma: { ...s, tyot: s.tyot.map((x) => (x.id === t.id ? { ...x, vihkoId: t.vihkoId, blockId: t.blockId, ans: t.ans, apu: t.apu, varmuus: t.varmuus } : x)) } });
    setHelp((h) => h && { ...h, virhe: undefined, peruttu: true });
  };
  // varmana tehty virhe: tehtävästä kortti (sama ikkuna kuin Mathbookin Tehtäväkortti-napista)
  const cardOf = () => {
    flush();
    const mine = own(readDoc(body())?.blocks ?? []);
    if (!mine?.blocks.length) return;
    const t = blocksToTask(mine.blocks);
    setDraft({ taskId: mine.blocks[0].id, blocks: mine.blocks, front: t.q, back: taskBack({ ...t, ans: mine.tyo.ans ?? '' }) });
  };
  const closeHelp = () => (helpCtrl.current?.abort(), setHelp(null));
  const close = () => (ctrl.current?.abort(), setDraft(null));

  return (
    <div className={'vihko' + (help ? ' helped' : '')}>
      <div className="vihko-bar">
        {hasKey() ? (
          <>
            {tyo && (
              <p className="vihko-tyo">
                {/* tyyppi vasta tarkistuksen jälkeen: kokeessakin menetelmä pitää tunnistaa itse */}
                <b>{tyo.tulos ? tyo.text : 'Laskutehtävä'}</b>
                <span className="small muted">{TASOT[tyo.taso ?? 0]}{tyo.tulos && (tyo.tulos === 'osattu' ? ' · osattu' : ' · palaa harjoitteluun')}</span>
              </p>
            )}
            {!tyo && tasks.length > 1 && (
              <select aria-label="Tarkistettava tehtävä" value={picked} onChange={(e) => setPick(e.target.value)}>
                <option value="">Viimeksi muokattu tehtävä</option>
                {tasks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            )}
            <button className="btn" disabled={!ready || help?.busy} onClick={() => void ask('vihje')}>Vihje</button>
            {/* oma arvio ennen tarkistusta: vapaaehtoinen, ei estä tarkistusta */}
            {mod && tyo && !tyo.tulos && (
              <div className="seg" role="group" aria-label="Kuinka varma olet vastauksesta?">
                <button aria-pressed={tyo.varmuus === 'varma'} onClick={() => setVarmuus(mod.id, tyo.id, 'varma')}>Varma</button>
                <button aria-pressed={tyo.varmuus === 'epavarma'} onClick={() => setVarmuus(mod.id, tyo.id, 'epavarma')}>Epävarma</button>
              </div>
            )}
            {/* osatun jälkeen seuraava askel on uusi tehtävä */}
            <button className={tyo?.tulos === 'osattu' ? 'btn' : 'btn main'} disabled={!ready || help?.busy} onClick={() => void ask('kohta')}>Tarkista</button>
            {tyo && (
              <>
                <button className={tyo.tulos === 'osattu' ? 'btn main' : 'btn'} disabled={!ready || making} onClick={() => void next()}>
                  {making ? <><span className="spin" /> Tehdään…</> : 'Seuraava tehtävä'}
                </button>
                <button className="btn ghost" disabled={!ready || making} onClick={() => void next(true)} title="Tehtävä ei vaikuta tuloksiin ja saat tilalle uuden">
                  Tehtävässä on virhe
                </button>
              </>
            )}
            <AiLaskuri />
          </>
        ) : (
          <span className="small muted">Vihje ja Tarkista tarvitsevat tekoälyavaimen. <a href={href('asetukset')}>Lisää avain asetuksissa</a></span>
        )}
      </div>
      {help && (
        <section className="card vihko-help" aria-label="Palaute" aria-live="polite" aria-busy={help.busy}>
          <div className="spread">
            <h2>{help.mode === 'vihje' ? 'Vihje' : help.mode === 'kohta' ? 'Tarkistus' : 'Koko ratkaisu'}</h2>
            <button className="btn ghost" aria-label="Sulje palaute" onClick={closeHelp}><Ikoni n="sulje" s={16} /></button>
          </div>
          {help.err ? (
            <p className="err" role="alert">{help.err}</p>
          ) : help.busy && !live.text ? (
            <div className="progress small"><div className="spin" /> Pöllö laskee tehtävän itse…</div>
          ) : (
            <LiveMd text={help.text || live.text} busy={help.busy} />
          )}
          {!help.busy && !help.err && (
            <>
              {help.old && <p className="small muted">Olet muokannut vihkoa tämän jälkeen. Tarkista uudelleen, kun olet valmis.</p>}
              {help.vaiheet && <p className="small muted">Tulos kirjattiin jo vastauksen perusteella. Tämä tarkistus ei muuta sitä.</p>}
              {help.epavarma && <p className="vihko-tulos">Tehtävän oma vastaus voi olla väärin. Tulosta ei kirjattu. Vertaa vastauksia itse.</p>}
              {help.epavarma && mod && tyo && !tyo.tulos && (
                <button className="btn ghost" onClick={() => (record(mod.id, tyo.id, true), setHelp((h) => h && { ...h, epavarma: false }))}>Vastaukseni on oikein</button>
              )}
              {help.peruttu && <p className="vihko-tulos">Tulos poistettu. Voit tarkistaa tehtävän uudelleen.</p>}
              {tyo?.tulos && help.mode !== 'vihje' && (
                <p className="vihko-tulos">
                  {tyo.tulos === 'osattu'
                    ? 'Osasit tämän ensimmäisellä tarkistuksella ilman vihjettä.'
                    : `Tämä tehtävätyyppi palaa ${paluu ? (paluu.day <= isoDay() ? 'vielä tänään' : paluu.day === plusDays(isoDay(), 1) ? 'huomenna' : 'lähipäivinä') : 'myöhemmin'} uusilla luvuilla.`}
                </p>
              )}
              {mod && tyo?.tulos === 'palaa' && help.mode !== 'vihje' && <Paluurata moduleId={mod.id} tyoId={tyo.id} />}
              {help.mode === 'kohta' && !help.vaiheet && mod && tyo?.varmuus === 'varma' && tyo.tulos === 'palaa' && (
                <>
                  <p className="vihko-tulos">Olit varma, mutta tässä oli virhe. Se kannattaa korjata heti: tee tehtävästä kortti tai laske tyyppi uudelleen jo tänään.</p>
                  <div className="row" style={{ flexWrap: 'wrap' }}>
                    <button className="btn ghost" onClick={cardOf}>Tee kortti</button>
                    <button className="btn ghost" disabled={making} onClick={() => (palaaTanaan(mod.id, tyo.text), void next())}>Laske uudelleen nyt</button>
                  </div>
                </>
              )}
              {help.mode === 'kohta' && !help.vaiheet && tyo?.varmuus === 'epavarma' && tyo.tulos === 'osattu' && (
                <p className="vihko-tulos">Epäilit, mutta osasit tämän. Voit luottaa tähän.</p>
              )}
              {help.virhe && tyo?.id === help.virhe && tyo.tulos === 'palaa' && (
                <button className="btn ghost" onClick={wrongCheck} title="Tulos poistetaan, ja tehtävä jää vihkoon">Tarkistus oli väärin</button>
              )}
              {help.varma && <button className="btn" onClick={() => void ask('kohta', true)}>Tarkista myös välivaiheet</button>}
              {help.mode !== 'ratkaisu' && <button className="btn" onClick={() => void ask('ratkaisu')}>Näytä koko ratkaisu</button>}
              {!help.varma && <p className="small muted">{tyo ? 'Tekoäly voi laskea väärin. Jos tehtävä on mahdoton, paina Tehtävässä on virhe.' : 'Tekoäly voi laskea väärin. Vertaa kirjan vastaukseen.'}</p>}
            </>
          )}
        </section>
      )}
      <iframe ref={frame} className="mathbook" src={SRC.href} title="Laskuvihko (Mathbook)" onLoad={() => setGone(false)} />
      {!ready && gone && (
        <div className="err">Mathbook ei auennut. Tarkista verkkoyhteys ja lataa sivu uudelleen.</div>
      )}
      {draft && (
        <div className="modal" onClick={close}>
          <div className="dlg" role="dialog" aria-modal="true" aria-label="Tehtäväkortti" onClick={(e) => e.stopPropagation()}>
            <div className="spread">
              <h2 style={{ margin: 0 }}>Tehtäväkortti</h2>
              <button className="btn ghost" onClick={close}>Sulje</button>
            </div>
            <p className="muted small" style={{ marginTop: 0 }}>Tehtävä tulee kertaukseen. Voit vielä muokata korttia. Kaavat $-merkkien väliin.</p>
            <label className="field">
              <span>Kysymys</span>
              <textarea rows={3} value={draft.front} onChange={(e) => setDraft({ ...draft, front: e.target.value })} />
            </label>
            {hasMath(draft.front) && <MathText className="task-prev" text={draft.front} />}
            <label className="field">
              <span>Vastaus</span>
              <textarea rows={4} className="mono" value={draft.back} onChange={(e) => setDraft({ ...draft, back: e.target.value })} />
            </label>
            {hasMath(draft.back) && <MathText className="task-prev" text={draft.back} />}
            {draft.err && (
              <div className="err spread">
                <span>{draft.err}</span>
                {/asetuksiin/.test(draft.err) && <a className="btn" href={href('asetukset')}>Asetukset</a>}
              </div>
            )}
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <button className="btn main" onClick={make}>Tee kortti</button>
              {hasKey() &&
                (draft.busy ? (
                  <div className="progress small"><div className="spin" /> Tehdään samaa tehtävää uusilla luvuilla…</div>
                ) : draft.added ? (
                  <>
                    <span className="small muted">Uusi tehtävä lisätty vihkoon ilman vastausta.</span>
                    {draft.ans && !draft.showAns && <button className="btn ghost" onClick={() => setDraft({ ...draft, showAns: true })}>Näytä vastaus</button>}
                  </>
                ) : (
                  <button className="btn ghost" onClick={() => void variant()} title="Tekoäly tekee saman tehtävän uusilla luvuilla vihkoon harjoitukseksi">
                    Sama tehtävä uusilla luvuilla
                  </button>
                ))}
            </div>
            {draft.showAns && draft.ans && <MathText text={`Vastaus: ${draft.ans}`} />}
          </div>
        </div>
      )}
    </div>
  );
}
