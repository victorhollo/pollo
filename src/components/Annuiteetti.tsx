// Annuiteettilaina kuvana (MAA9, MAB6, MAB7): jokainen erä on pylväs, alaosa lyhennys ja yläosa korko.
// Erät ovat yhtä suuria, korko-osuus pienenee ja lyhennys kasvaa. Valitun erän luvut ja kaava näkyvät alla.
// Kaavio nousee kerran 3D:nä ja asettuu tavalliseksi kaavioksi (lib/morph.ts); ilman 3D:tä tai liikettä pelkkä kaavio.
import { type RefObject, useState } from 'react';
import { annuiteetti, type Laina, luku, MAX_ERAT, pylvaat, ryhma } from '../lib/annuiteetti';
import { useMorph } from '../lib/morph';

/** Talousmatematiikan moduulit, joiden sivulla laskuri näkyy. */
export const TALOUS = /^(MAA9|MAB6|MAB7)$/i;

const eur = (c: number) => `${(c / 100).toLocaleString('fi-FI', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const dec = (x: number, d = 4) => x.toLocaleString('fi-FI', { maximumFractionDigits: d });
/** "=", jos näytetty luku on tarkka, muuten "≈" (pyöristetty). */
const eq = (exact: number, shown: number) => (Math.abs(exact - shown) < 1e-9 ? '=' : '≈');
const cut = (x: number, d: number) => Number(x.toFixed(d));
const VALIT = [
  [12, 'kuukausittain'],
  [4, 'neljännesvuosittain'],
  [2, 'puolivuosittain'],
  [1, 'vuosittain'],
] as const;

export function Annuiteetti({ code }: { code: string }) {
  const [auki, setAuki] = useState(false);
  if (!TALOUS.test(code)) return null;
  if (auki) return <Laskuri sulje={() => setAuki(false)} />;
  return (
    <div className="row" style={{ marginBottom: 20 }}>
      <button className="btn" onClick={() => setAuki(true)}>Annuiteettilaina</button>
      <span className="small muted">Katso, miten korko ja lyhennys muuttuvat erästä toiseen</span>
    </div>
  );
}

function Laskuri({ sulje }: { sulje: () => void }) {
  const [f, setF] = useState({ K: '100 000', r: '4', n: '20', k: 1 });
  const [sel, setSel] = useState(1);
  const m3 = useMorph<HTMLOListElement>('parts', 0, 'annu');
  const l = annuiteetti(luku(f.K), luku(f.r), luku(f.n), f.k);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });

  const field = (label: string, value: string, on: (v: string) => void, mode: 'decimal' | 'numeric' = 'decimal') => (
    <label className="field">
      <span>{label}</span>
      <input type="text" inputMode={mode} value={value} onChange={(e) => on(e.target.value)} />
    </label>
  );

  return (
    <section className="card ka an" aria-labelledby="an-h">
      <div className="ka-head">
        <h2 id="an-h">Annuiteettilaina</h2>
        <button className="btn ghost" onClick={sulje}>Sulje</button>
      </div>
      <p className="small muted an-p">Joka erä on yhtä suuri. Alussa suurin osa erästä on korkoa, lopussa lähes kaikki on lyhennystä.</p>
      <div className="an-f">
        {field('Laina (€)', f.K, (K) => set({ K }))}
        {field('Vuosikorko (%)', f.r, (r) => set({ r }))}
        {field('Eriä', f.n, (n) => set({ n }), 'numeric')}
        <label className="field">
          <span>Erät maksetaan</span>
          <select value={f.k} onChange={(e) => set({ k: Number(e.target.value) })}>
            {VALIT.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
        </label>
      </div>
      {!l ? (
        <p className="small an-virhe" role="alert">Tarkista luvut: laina yli 0 €, vuosikorko 0–100 % ja eriä 1–{MAX_ERAT} kokonaislukuna.</p>
      ) : (
        <Kaavio l={l} k={f.k} sel={Math.min(sel, l.erat.length)} setSel={setSel} chart={m3.ref} />
      )}
    </section>
  );
}

function Kaavio({ l, k, sel, setSel, chart }: { l: Laina; k: number; sel: number; setSel: (n: number) => void; chart: RefObject<HTMLOListElement | null> }) {
  const n = l.erat.length, g = ryhma(n, k), cols = pylvaat(l.erat, g);
  const max = Math.max(1, ...cols.map((c) => c.korko + c.lyhennys));
  const on = Math.floor((sel - 1) / g), step = Math.ceil(cols.length / 8);
  const e = l.erat[sel - 1], q = 1 + l.i, viimeinen = e.era !== l.A;
  const h = (c: number) => `${(c / max) * 100}%`;
  const label = (c: (typeof cols)[number]) => (g === 1 ? String(c.from) : String((c.from - 1) / k + 1));
  const p = l.i * 100, rate = `${dec(p)} %`, rateEq = eq(p, cut(p, 4)), qEq = eq(q, cut(q, 6));
  const exactA = l.i ? (l.K * l.i) / (1 - q ** -n) : l.K / n;

  return (
    <>
      <div className="an-w">
        <ol className="an-c" ref={chart} aria-hidden="true" style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))`, gap: cols.length > 18 ? 2 : 4 }}>
          {cols.map((c, i) => (
            <li key={c.from} className={i === on ? 'on' : ''} onClick={() => setSel(c.from)}>
              <span className="plot">
                {c.korko > 0 && <span className="bar an-k" style={{ height: h(c.korko) }} />}
                <span className="bar an-l" style={{ height: h(c.lyhennys) }} />
              </span>
              <span className="lab">{i % step === 0 ? label(c) : ''}</span>
            </li>
          ))}
        </ol>
        <p className="small muted an-x">
          <span><i className="an-sw an-l" /> lyhennys</span>
          <span><i className="an-sw an-k" /> korko</span>
          <span>{g === 1 ? 'Pylväs = yksi erä' : g === k ? 'Pylväs = yksi vuosi' : `Pylväs = ${g / k} vuotta`}</span>
        </p>
      </div>

      <label className="field an-sel">
        <span>Valittu erä: <b>{sel}</b> / {n}</span>
        <input
          type="range"
          min={1}
          max={n}
          value={sel}
          onChange={(x) => setSel(Number(x.target.value))}
          aria-valuetext={`Erä ${sel}: korko ${eur(e.korko)}, lyhennys ${eur(e.lyhennys)}, jäljellä ${eur(e.jalkeen)}`}
        />
      </label>

      <div className="an-d">
        <h3>Erä {sel}</h3>
        <dl>
          <dt>Laina ennen erää</dt>
          <dd>{eur(e.ennen)}</dd>
          <dt>Korko</dt>
          <dd>{eur(e.ennen)} · {rate} {eq(e.ennen * l.i, e.korko)} <b>{eur(e.korko)}</b></dd>
          <dt>Lyhennys</dt>
          <dd>{viimeinen ? <>loppulaina = <b>{eur(e.lyhennys)}</b></> : <>{eur(l.A)} − {eur(e.korko)} = <b>{eur(e.lyhennys)}</b></>}</dd>
          {viimeinen && (
            <>
              <dt>Erä</dt>
              <dd>{eur(e.korko)} + {eur(e.lyhennys)} = <b>{eur(e.era)}</b></dd>
            </>
          )}
          <dt>Laina erän jälkeen</dt>
          <dd>{eur(e.ennen)} − {eur(e.lyhennys)} = <b>{eur(e.jalkeen)}</b></dd>
        </dl>
        {viimeinen && <p className="small muted">Erä poikkeaa muista, koska se maksaa lainan loppuun sentilleen.</p>}
      </div>

      <div className="an-d">
        <h3>Kaava</h3>
        {l.i === 0 ? (
          <p>Korkoa ei ole, joten erä on laina jaettuna erien määrällä: A = K / n = {eur(l.K)} / {n} {eq(exactA, l.A)} <b>{eur(l.A)}</b></p>
        ) : (
          <>
            <p>
              Korko yhdeltä jaksolta: {k > 1 ? <>{dec(p * k)} % / {k} {rateEq} {rate}</> : rate}, joten q = 1 + {rate} {qEq} {dec(q, 6)}
            </p>
            <p>
              A = K · q<sup>n</sup> · (q − 1) / (q<sup>n</sup> − 1) {qEq} {eur(l.K)} · {dec(q, 6)}<sup>{n}</sup> · {dec(l.i, 6)} / ({dec(q, 6)}<sup>{n}</sup> − 1) {eq(exactA, l.A)} <b>{eur(l.A)}</b>
            </p>
          </>
        )}
        <p>
          Korot yhteensä = erät yhteensä − laina = {eur(l.yhteensa)} − {eur(l.K)} = <b>{eur(l.korot)}</b>
        </p>
        {l.korot !== n * l.A - l.K && (
          <p className="small muted">n · A − K = {n} · {eur(l.A)} − {eur(l.K)} = {eur(n * l.A - l.K)}. Ero tulee viimeisen erän senttien tasauksesta.</p>
        )}
      </div>

      <details className="ti-tbl">
        <summary>Näytä kaikki erät taulukkona</summary>
        <div className="ti-scroll">
          <table>
            <caption className="sr">Erät: laina ennen erää, korko, lyhennys, erä ja laina erän jälkeen euroina</caption>
            <thead>
              <tr>
                <th scope="col">Erä</th>
                <th scope="col">Ennen</th>
                <th scope="col">Korko</th>
                <th scope="col">Lyhennys</th>
                <th scope="col">Erä €</th>
                <th scope="col">Jäljellä</th>
              </tr>
            </thead>
            <tbody>
              {l.erat.map((x) => (
                <tr key={x.nro}>
                  <th scope="row">{x.nro}</th>
                  <td>{eur(x.ennen)}</td>
                  <td>{eur(x.korko)}</td>
                  <td>{eur(x.lyhennys)}</td>
                  <td>{eur(x.era)}</td>
                  <td>{eur(x.jalkeen)}</td>
                </tr>
              ))}
              <tr>
                <th scope="row">Yht.</th>
                <td />
                <td className="sum">{eur(l.korot)}</td>
                <td className="sum">{eur(l.K)}</td>
                <td className="sum">{eur(l.yhteensa)}</td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
