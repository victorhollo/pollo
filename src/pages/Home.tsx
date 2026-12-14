// Päänäkymä A: Nyt-kaista (tämän jakson moduulit) + muistiaikajana (koko lukio).
import { Ring, hueColor, hueStyle, ICON, pct, shortDate } from '../components/ui';
import { cardsOfModule, examDateOf, jaksoKey, jaksoLabel, nextJakso, pagesOf, parseJakso, subjectOf, useData, type Data, type Module } from '../lib/db';
import { go, href } from '../lib/router';
import { daysTo, examLabel, memory, plural, todayQueue } from '../lib/stats';
import { newNote } from './Module';

const greet = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Hyvää yötä.' : h < 10 ? 'Huomenta.' : h < 17 ? 'Hei.' : 'Hyvää iltaa.';
};
const index = (d: Data, k?: string) => {
  if (!k || !d.settings.startYear) return -1;
  const { year, n } = parseJakso(k);
  return (year - d.settings.startYear) * 5 + n - 1;
};

export function Home() {
  const d = useData()!;
  if (!d.settings.startYear || !d.settings.current)
    return (
      <div className="narrow gap48">
        <div className="eyebrow">Tervetuloa</div>
        <h1 className="h1">
          Pöllö pitää kirjaa moduuleistasi <span className="g">ja ajoittaa kertauksen koeviikkoja varten.</span>
        </h1>
        <p className="lead">Kerro ensin, milloin lukio alkoi ja mitkä moduulit tässä jaksossa on. Vie minuutin.</p>
        <a className="btn go big" href={href('jakso')}>Aloita jakso</a>
        {d.modules.length > 0 && <p className="small muted gap24">Aiemmat tietosi ({plural(d.modules.length, 'moduuli', 'moduulia')}) ovat tallessa ja näkyvät, kun jakso on valittu.</p>}
      </div>
    );

  const cur = d.settings.current;
  const now = index(d, cur);
  const mem = new Map(d.modules.map((m) => [m.id, memory(cardsOfModule(d, m.id))]));
  const nowMods = d.modules.filter((m) => m.jakso === cur).sort((a, b) => (a.palkki ?? 9) - (b.palkki ?? 9));
  const due = todayQueue(d).length;
  const exams = nowMods
    .map((m) => ({ m, n: daysTo(examDateOf(d, m)) }))
    .filter((x) => x.n !== null && x.n >= 0)
    .sort((a, b) => a.n! - b.n!);
  const days = Object.values(d.jaksot.find((j) => j.key === cur)?.examDays ?? {}).sort();
  const over = days.length > 0 && (daysTo(days[days.length - 1]) ?? 0) < 0;
  const weakest = d.modules
    .filter((m) => mem.get(m.id) !== null && index(d, m.jakso) < now)
    .sort((a, b) => mem.get(a.id)! - mem.get(b.id)!)
    .slice(0, 3);

  return (
    <>
      {(over || nowMods.length === 0) && (
        <div className="card inset spread gap24">
          <span>{over ? `${jaksoLabel(d, cur)} on päättynyt.` : 'Tähän jaksoon ei ole vielä valittu moduuleja.'}</span>
          <a className="btn go" href={href(over ? `jakso?k=${nextJakso(cur)}` : 'jakso')}>
            {over ? `Aloita jakso ${parseJakso(nextJakso(cur)).n}` : 'Valitse moduulit'}
          </a>
        </div>
      )}
      <div className="now-head">
        <div>
          <div className="eyebrow">
            Nyt · {jaksoLabel(d, cur)} · <a href={href('jakso')}>muokkaa jaksoa</a>
          </div>
          <h1 className="h1">
            {greet()} <span className="g">{plural(nowMods.length, 'moduuli', 'moduulia')} tässä jaksossa.</span>
          </h1>
        </div>
        <div className="today">
          <a className="due" href={href('kertaa')}>
            <b>{due}</b> {due === 1 ? 'kortti' : 'korttia'} tänään
            <span>{due ? `≈ ${Math.max(1, Math.round(due * 0.4))} min · Aloita` : 'Kaikki kerrattu'}</span>
          </a>
          {exams[0] ? (
            <a className="yo" href={href(`moduuli/${exams[0].m.id}`)}>
              <b>{exams[0].n}</b> pv {exams[0].m.code}-kokeeseen
            </a>
          ) : (
            <a className="yo" href={href('jakso')}>
              <b>–</b> koepäiviä ei asetettu
            </a>
          )}
        </div>
      </div>

      <div className="tiles">
        {nowMods.map((m) => {
          const s = subjectOf(d, m);
          const ex = examLabel(examDateOf(d, m));
          return (
            <div key={m.id} className="tile" style={hueStyle(s?.hue)}>
              <a className="tile-head" href={href(`moduuli/${m.id}`)}>
                <div>
                  <div className="code">{m.code}</div>
                  <div className="tname">{m.name}</div>
                  <div className="small muted">{ex ?? s?.name}</div>
                </div>
                <Ring v={mem.get(m.id) ?? null} hue={s?.hue} />
              </a>
              <ul className="plist">
                {pagesOf(d, m.id)
                  .sort((a, b) => b.updated - a.updated)
                  .slice(0, 3)
                  .map((p) => (
                    <li key={p.id}>
                      <a href={href(`sivu/${p.id}`)}>
                        <span className="ico">{ICON[p.type]}</span>
                        <span className="ell">{p.title || 'Nimetön'}</span>
                        <span className="date">{shortDate(p.updated)}</span>
                      </a>
                    </li>
                  ))}
              </ul>
              <button className="add" onClick={() => newNote(m.id)}>+ Muistiinpano</button>
            </div>
          );
        })}
      </div>

      <div className="tl-head">
        <div>
          <div className="eyebrow">Muistiaikajana</div>
          <h2 className="h2">Kaikki moduulisi ja kuinka hyvin muistat ne nyt</h2>
        </div>
        {weakest.length > 0 && (
          <div className="weak">
            Haalistumassa:
            {weakest.map((m) => (
              <a key={m.id} href={href(`kertaa?moduuli=${m.id}`)}>
                {m.code} {pct(mem.get(m.id)!)}
              </a>
            ))}
          </div>
        )}
      </div>
      <Timeline d={d} now={now} mem={mem} />
    </>
  );
}

function Timeline({ d, now, mem }: { d: Data; now: number; mem: Map<string, number | null> }) {
  const y0 = d.settings.startYear!;
  const years = Math.max(3, ...d.modules.map((m) => Math.floor(index(d, m.jakso) / 5) + 1));
  const cols = years * 5;
  const placed = d.modules.filter((m) => index(d, m.jakso) >= 0 && index(d, m.jakso) < cols);
  const loose = d.modules.filter((m) => !placed.includes(m));
  const subjects = d.subjects.filter((s) => placed.some((m) => m.subjectId === s.id)).sort((a, b) => a.name.localeCompare(b.name, 'fi'));
  const grid = { gridTemplateColumns: `170px repeat(${cols}, minmax(0, 1fr))` };
  const color = (m: Module) => {
    const h = hueColor(subjectOf(d, m)?.hue);
    const v = mem.get(m.id);
    return v == null ? `color-mix(in srgb, ${h} 10%, var(--card))` : `color-mix(in srgb, ${h} ${Math.round(18 + v * 82)}%, #F1EEEA)`;
  };
  const click = (m: Module) => go(mem.get(m.id) != null && index(d, m.jakso) < now ? `kertaa?moduuli=${m.id}` : `moduuli/${m.id}`);
  return (
    <div className="tl">
      <div className="tl-row" style={{ gridTemplateColumns: `170px repeat(${years}, minmax(0, 1fr))` }}>
        <div />
        {Array.from({ length: years }, (_, y) => (
          <div key={y} className="year">
            {y + 1}. vuosi <span className="muted">{y0 + y}–{String(y0 + y + 1).slice(2)}</span>
          </div>
        ))}
      </div>
      <div className="tl-row tl-jh" style={grid}>
        <div />
        {Array.from({ length: cols }, (_, j) => (
          <a key={j} className={j === now ? 'on' : ''} href={href(`jakso?k=${jaksoKey(y0 + Math.floor(j / 5), (j % 5) + 1)}`)}>
            {j === now ? 'Nyt' : (j % 5) + 1}
          </a>
        ))}
      </div>
      {subjects.length === 0 && <div className="small muted" style={{ padding: 12 }}>Moduulit ilmestyvät tähän, kun valitset niitä jaksoihin.</div>}
      {subjects.map((s) => (
        <div key={s.id} className="tl-row" style={grid}>
          <a className="tl-name" href={href(`oppiaine/${s.id}`)}>
            <i style={{ background: hueColor(s.hue) }} />
            <span className="ell">{s.name}</span>
          </a>
          {Array.from({ length: cols }, (_, j) => (
            <div key={j} className={'cell' + (j > now ? ' fut' : '') + (j === now ? ' now' : '')}>
              {placed
                .filter((m) => m.subjectId === s.id && index(d, m.jakso) === j)
                .map((m) => (
                  <button
                    key={m.id}
                    className={'bar-m' + (mem.get(m.id) == null ? ' nomem' : '')}
                    style={{ background: color(m), color: (mem.get(m.id) ?? 0) > 0.55 ? '#fff' : 'var(--text)' }}
                    title={`${m.code} ${m.name} · ${pct(mem.get(m.id) ?? null)}${index(d, m.jakso) < now && mem.get(m.id) != null ? ' · klikkaa: kertaa' : ''}`}
                    onClick={() => click(m)}
                  >
                    {m.code}
                  </button>
                ))}
            </div>
          ))}
        </div>
      ))}
      <div className="tl-foot">
        <span className="legend">
          Muistat huonosti <i /> hyvin · katkoviiva = ei kerrattu
        </span>
        <span>Vanhan moduulin klikkaus aloittaa sen kertauksen.</span>
      </div>
      {loose.length > 0 && (
        <div className="loose">
          <span className="small muted">Ilman jaksoa:</span>
          {loose.map((m) => (
            <a key={m.id} className="pill" href={href(`moduuli/${m.id}`)}>
              {m.code || m.name}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
