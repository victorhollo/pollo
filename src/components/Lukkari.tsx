// Lukujärjestyksen muokkaus jakson sivulla: rivi = tunnin aika, ruutu = minkä palkin tunti on sinä päivänä.
// Sama lukujärjestys koskee joka jaksoa; ruudussa näkyy palkin moduuli siinä jaksossa, jota katsotaan.
import { toast } from '../App';
import { getData, inJakso, uid, updateSettings, useData, type Lukkari } from '../lib/db';
import { cellKey, DAYS, DEFAULT_SLOTS, fmtTime, minutes, nextSlotTimes, parseTime } from '../lib/lukkari';
import { Ikoni } from './Ikoni';

const DAY_NAME = ['maanantai', 'tiistai', 'keskiviikko', 'torstai', 'perjantai'];
const PALKIT = [1, 2, 3, 4, 5, 6, 7, 8, 9];
type Slot = Lukkari['slots'][number];

const sorted = (lk: Lukkari): Lukkari => ({ ...lk, slots: [...lk.slots].sort((a, b) => minutes(a.start) - minutes(b.start)) });

export function LukkariEdit({ jakso }: { jakso: string }) {
  const d = useData()!;
  const lk = d.settings.lukkari;
  // aina tuorein: Kumoa voi tulla vasta muiden muutosten jälkeen
  const now = () => getData().settings.lukkari;
  const put = (next?: Lukkari) => updateSettings({ lukkari: next && next.slots.length ? sorted(next) : undefined });
  const codes = (p: number) =>
    d.modules
      .filter((m) => m.palkki === p && inJakso(m, jakso))
      .map((m) => m.code)
      .sort((a, b) => a.localeCompare(b, 'fi'))
      .join('/');

  if (!lk)
    return (
      <div className="card lj lj-empty">
        <p style={{ margin: 0 }}>
          Merkitse, minkä palkin tunti on milloinkin. Silloin etusivu näyttää, mikä tunti on menossa, uusi sivu menee suoraan oikeaan moduuliin ja läksylle voi valita päiväksi ensi tunnin.
        </p>
        <button className="btn main" onClick={() => put({ slots: DEFAULT_SLOTS.map(([start, end]) => ({ id: uid(), start, end })), cells: {} })}>
          Tee lukujärjestys
        </button>
      </div>
    );

  const setCell = (day: number, s: Slot, p: number) => {
    const cur = now()!;
    const cells = { ...cur.cells };
    if (p) cells[cellKey(day, s.id)] = p;
    else delete cells[cellKey(day, s.id)];
    put({ ...cur, cells });
  };
  const setTime = (s: Slot, which: 'start' | 'end', el: HTMLInputElement) => {
    const t = parseTime(el.value);
    const old = s[which];
    if (!t) {
      const typed = el.value.trim();
      el.value = fmtTime(old);
      if (typed) toast('Kirjoita aika näin: 8.15');
      return;
    }
    const next = { ...s, [which]: t };
    if (minutes(next.end) <= minutes(next.start)) {
      el.value = fmtTime(old);
      return void toast('Tunnin pitää loppua myöhemmin kuin se alkaa.');
    }
    el.value = fmtTime(t);
    if (t !== old) {
      const cur = now()!;
      put({ ...cur, slots: cur.slots.map((x) => (x.id === s.id ? next : x)) });
    }
  };
  const addRow = () => {
    const cur = now()!;
    put({ ...cur, slots: [...cur.slots, { id: uid(), ...nextSlotTimes(cur) }] });
  };
  const removeRow = (s: Slot) => {
    const cur = now()!;
    const mine = Object.entries(cur.cells).filter(([k]) => k.endsWith(':' + s.id));
    const cells = Object.fromEntries(Object.entries(cur.cells).filter(([k]) => !k.endsWith(':' + s.id)));
    put({ ...cur, slots: cur.slots.filter((x) => x.id !== s.id), cells });
    toast(`Rivi ${fmtTime(s.start)}–${fmtTime(s.end)} poistettu.`, {
      label: 'Kumoa',
      run: () => {
        const c = now() ?? { slots: [], cells: {} };
        if (c.slots.some((x) => x.id === s.id)) return;
        put({ slots: [...c.slots, s], cells: { ...c.cells, ...Object.fromEntries(mine) } });
      },
    });
  };
  const clearAll = () => {
    const old = now();
    put(undefined);
    toast('Lukujärjestys tyhjennetty.', { label: 'Kumoa', run: () => !now() && put(old) });
  };

  return (
    <div className="card lj">
      <div className="lj-grid" role="group" aria-label="Lukujärjestys">
        <span className="lj-h lj-ht">Aika</span>
        {DAYS.map((x, i) => (
          <span key={x} className="lj-h">
            <abbr title={DAY_NAME[i]}>{x}</abbr>
          </span>
        ))}
        <span />
        {lk.slots.map((s) => {
          const label = `${fmtTime(s.start)}–${fmtTime(s.end)}`;
          return [
            <div key={s.id + 't'} className="lj-time">
              {(['start', 'end'] as const).map((w, i) => (
                <input
                  key={w + s[w]}
                  type="text"
                  inputMode="decimal"
                  maxLength={5}
                  defaultValue={fmtTime(s[w])}
                  aria-label={`${i ? 'Loppuu' : 'Alkaa'}, rivi ${label}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                    if (e.key === 'Escape') ((e.currentTarget.value = fmtTime(s[w])), e.currentTarget.blur());
                  }}
                  onBlur={(e) => setTime(s, w, e.currentTarget)}
                />
              ))}
            </div>,
            ...DAYS.map((_, i) => {
              const day = i + 1;
              const p = lk.cells[cellKey(day, s.id)];
              const c = p ? codes(p) : '';
              return (
                <label key={s.id + day} className={'lj-c' + (p ? ' on' : '')}>
                  <span aria-hidden="true">
                    <b>{p || '–'}</b>
                    {c && <small>{c}</small>}
                  </span>
                  <select value={p ?? ''} aria-label={`${DAY_NAME[i]} ${label}`} onChange={(e) => setCell(day, s, Number(e.target.value))}>
                    <option value="">Ei tuntia</option>
                    {PALKIT.map((n) => (
                      <option key={n} value={n}>
                        Palkki {n}
                        {codes(n) ? ` · ${codes(n)}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              );
            }),
            <button key={s.id + 'x'} className="lj-del" onClick={() => removeRow(s)} aria-label={`Poista rivi ${label}`} title="Poista rivi">
              <Ikoni n="sulje" />
            </button>,
          ];
        })}
      </div>
      <div className="row lj-acts">
        <button className="btn" onClick={addRow}>
          <Ikoni n="plus" s={16} /> Rivi
        </button>
        <span className="small muted lj-tip">Napauta ruutua ja valitse palkki. Ajan voi kirjoittaa näin: 8.15</span>
        <button className="btn ghost lj-clear" onClick={clearAll}>
          Tyhjennä
        </button>
      </div>
    </div>
  );
}
