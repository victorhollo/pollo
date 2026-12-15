import { useState } from 'react';
import { showKeys, toast } from '../App';
import { href } from '../lib/router';
import { plural } from '../lib/stats';
import { cleanKey, loadAi, PROVIDERS, saveAi, testConnection, type AiSettings, type Provider } from '../lib/ai';
import { exportData, importData, useData, wipeData } from '../lib/db';
import { GOOGLE_CLIENT_ID, startSync, stopSync, syncNow, useSync } from '../lib/sync';

export function Settings() {
  const d = useData()!;
  const sync = useSync();
  const [s, setS] = useState<AiSettings>(loadAi);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const p = PROVIDERS[s.provider];
  const upd = (patch: Partial<AiSettings>) => {
    const n = { ...s, ...patch };
    setS(n);
    saveAi(n);
    setTest(null);
  };

  const backup = async () => {
    const blob = new Blob([await exportData()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pollo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const restore = async (f?: File) => {
    if (!f) return;
    try {
      const t = await f.text();
      if (!confirm('Korvataanko nykyiset tiedot varmuuskopiolla?')) return;
      const was = await exportData(); // Kumoa palauttaa tilan ennen palautusta
      await importData(t);
      toast('Varmuuskopio palautettu.', { label: 'Kumoa', run: () => void importData(was).then(() => toast('Tiedot ennallaan.')) });
    } catch (e) {
      toast((e as Error).message || 'Tiedostoa ei voitu lukea.');
    }
  };

  return (
    <>
      <h1>
        Asetukset. <span className="g">{sync.on ? 'Tiedot ovat tällä laitteella ja Drivessasi.' : 'Kaikki pysyy tällä laitteella.'}</span>
      </h1>
      <div className="grid g2 gap24" style={{ alignItems: 'start' }}>
        <div className="card stack">
          <h2>Tekoäly</h2>
          <p className="small muted" style={{ margin: 0 }}>
            Muistiinpanot, kortit, visat ja selitykset tehdään tekoälyllä omalla avaimellasi. Avain tallentuu vain tähän selaimeen, ja tekoälyä
            käytetään vain, kun painat nappia.
          </p>
          <div className="seg">
            {(Object.keys(PROVIDERS) as Provider[]).map((k) => (
              <button key={k} className={s.provider === k ? 'on' : ''} onClick={() => upd({ provider: k })}>
                {PROVIDERS[k].name}
                {PROVIDERS[k].free ? ' (ilmainen)' : ''}
              </button>
            ))}
          </div>
          <div className="card inset small">
            {s.provider === 'groq' ? (
              <>
                1. Avaa <a href={p.keyUrl} target="_blank" rel="noreferrer">console.groq.com/keys</a> ja kirjaudu (esim. Google-tilillä).
                <br />
                2. Paina <b>Create API Key</b>, kopioi avain ja liitä se alle.
                <br />
                Vain varalle: mallit ovat heikompia kuin Geminissä, ilmainen raja on pieni, ja jos käytät samaa avainta muissa sovelluksissa, raja on yhteinen.
              </>
            ) : s.provider === 'gemini' ? (
              <>
                1. Avaa <a href={p.keyUrl} target="_blank" rel="noreferrer">aistudio.google.com/apikey</a> ja kirjaudu Google-tilillä.
                <br />
                2. Paina <b>Create API key</b> ja valitse <b>Create project</b>, niin Pöllö saa oman projektin. Silloin ilmainen käyttöraja ei ole
                yhteinen muiden sovellustesi kanssa.
                <br />
                3. Kopioi avain ja liitä se alle.
                <br />
                Suositus: ilmainen, suomi on hyvää ja pitkä luku menee kerralla.
              </>
            ) : (
              <>
                Maksullinen, laskutus käytön mukaan. Luo avain osoitteessa{' '}
                <a href={p.keyUrl} target="_blank" rel="noreferrer">console.anthropic.com</a>.
              </>
            )}
          </div>
          <label className="field">
            <span>{p.name}-avain</span>
            <input
              type="password"
              autoComplete="off"
              value={s.keys[s.provider] ?? ''}
              placeholder="Liitä avain tähän"
              onChange={(e) => upd({ keys: { ...s.keys, [s.provider]: cleanKey(e.target.value) } })}
            />
          </label>
          <label className="field">
            <span>Malli</span>
            <select value={s.models[s.provider] ?? p.models[0].id} onChange={(e) => upd({ models: { ...s.models, [s.provider]: e.target.value } })}>
              {p.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}: {m.desc}
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            <button
              className="btn main"
              disabled={!s.keys[s.provider] || testing}
              onClick={async () => {
                setTesting(true);
                setTest(null);
                try {
                  await testConnection(s);
                  setTest({ ok: true, text: 'Yhteys toimii.' });
                } catch (e) {
                  setTest({ ok: false, text: (e as Error).message });
                } finally {
                  setTesting(false);
                }
              }}
            >
              {testing ? 'Testataan…' : 'Testaa yhteys'}
            </button>
          </div>
          {test && <div className={test.ok ? 'ok' : 'err'}>{test.text}</div>}
        </div>

        <div className="card stack">
          <h2>Tiedot</h2>
          <p className="small muted" style={{ margin: 0 }}>
            {d.modules.length} moduulia, {d.pages.filter((p) => !p.deleted).length} sivua, {d.cards.length} korttia. {sync.on
              ? 'Tiedot ovat tämän selaimen muistissa ja synkattuina Driveesi. Varmuuskopio on lisäksi oma tiedosto talteen.'
              : 'Tiedot ovat vain tämän selaimen muistissa. Ota varmuuskopio, jos vaihdat laitetta tai tyhjennät selaimen.'}{' '}
            Avaimet eivät tule varmuuskopioon.
          </p>
          <a className="pagerow soft" href={href('roskakori')}>
            <span className="ico" aria-hidden="true">🗑&#xFE0E;</span>
            <span className="ptitle">Roskakori</span>
            <span className="date">{(() => { const n = d.pages.filter((p) => p.deleted).length; return n ? plural(n, 'sivu', 'sivua') : 'tyhjä'; })()} ›</span>
          </a>
          <a className="pagerow soft" href={href('jakso?osa=lukujarjestys')}>
            <span className="ico" aria-hidden="true">▦</span>
            <span className="ptitle">Lukujärjestys</span>
            <span className="date">{d.settings.lukkari ? plural(Object.keys(d.settings.lukkari.cells).length, 'tunti', 'tuntia') + ' viikossa' : 'ei vielä'} ›</span>
          </a>
          {GOOGLE_CLIENT_ID && <SyncBox />}
          <div className="btn-pair">
            <button className="btn main" onClick={backup}>
              Lataa varmuuskopio
            </button>
            <label className="btn">
              Palauta varmuuskopio
              <input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={(e) => (void restore(e.target.files?.[0]), (e.target.value = ''))} />
            </label>
          </div>
          <div className="gap24">
            <button
              className="btn ghost"
              onClick={() =>
                confirm(
                  sync.on
                    ? 'Poistetaanko tämän laitteen kaikki moduulit, sivut ja kortit? Synkka katkaistaan ensin, joten Driven kopio ja muut laitteet säilyvät.'
                    : 'Poistetaanko kaikki moduulit, sivut ja kortit? Tätä ei voi perua. Ota ensin varmuuskopio.',
                ) && (stopSync(), wipeData(), toast('Tämän laitteen tiedot poistettu.'))
              }
            >
              Poista kaikki tiedot
            </button>
          </div>
          <h2 className="gap24">Pikanäppäimet</h2>
          <div className="small muted">
            Missä tahansa: <b>N</b> uusi sivu, <b>Ctrl K</b> tai <b>/</b> haku, <b>?</b> kaikki pikanäppäimet.
            <br />
            Kertauksessa: <b>välilyönti</b> näyttää vastauksen, <b>1–4</b> arvioi (Uudelleen, Vaikea, Osasin, Helppo).
          </div>
          <button className="btn ky-open" onClick={showKeys}>
            Näytä kaikki pikanäppäimet
          </button>
        </div>
      </div>
    </>
  );
}

function SyncBox() {
  const s = useSync();
  const at = s.last && new Date(s.last);
  const when = at && (at.toDateString() === new Date().toDateString() ? `tänään klo ${at.toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit' })}` : at.toLocaleString('fi-FI', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }));
  return (
    <div className="card inset stack">
      <h3 style={{ margin: 0 }}>Synkka Google Driveen</h3>
      {!s.on ? (
        <>
          <p className="small" style={{ margin: 0 }}>
            Tiedot tallessa omassa Google Drivessasi ja käytössä myös toisella laitteella. Pöllö synkkaa automaattisesti. Tiedot menevät Driven
            piilotettuun kansioon, jota vain Pöllö näkee. Tekoälyavain ei siirry.
          </p>
          <div className="row">
            <button className="btn main" disabled={s.busy} onClick={() => void startSync()}>
              {s.busy ? 'Yhdistetään…' : 'Ota synkka käyttöön'}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="small" style={{ margin: 0 }}>
            {s.busy ? 'Synkataan…' : s.needsLogin ? 'Tauolla: Google-kirjautuminen vanheni.' : when ? `Synkattu ${when}.` : 'Käytössä.'} Muutokset siirtyvät
            automaattisesti. Google-kirjautuminen kestää tunnin kerrallaan, minkä jälkeen jatkaminen vaatii yhden klikkauksen. Jos sama sivu muuttuu kahdella
            laitteella, uudempi jää voimaan ja vanhempi menee sivun versiohistoriaan.
          </p>
          <div className="row">
            <button className="btn" disabled={s.busy} onClick={() => void syncNow(true)}>
              Synkkaa nyt
            </button>
            <button className="btn ghost" onClick={() => confirm('Katkaistaanko synkka tällä laitteella? Tiedot jäävät tähän laitteeseen ja Driveen.') && stopSync()}>
              Katkaise
            </button>
          </div>
        </>
      )}
      {s.error && !s.needsLogin && <div className="err">{s.error}</div>}
    </div>
  );
}
