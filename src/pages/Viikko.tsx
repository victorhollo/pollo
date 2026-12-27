// Viikkokooste: viimeiset 7 päivää lukuina ja seuraavat 7 päivää päivä kerrallaan.
import { useEffect } from 'react';
import { useData } from '../lib/db';
import { hmin } from '../lib/focus';
import { shortDay } from '../lib/laksyt';
import { href } from '../lib/router';
import { SubTabs } from '../components/ui';
import { useMorph } from '../lib/morph';
import { isNew, minutesFor, plural, remember } from '../lib/stats';
import { Luku } from './Tilastot';
import { pageTitle } from '../lib/title';
import { groupEmpty, viikko } from '../lib/viikko';

const dm = (t: number) => new Date(t).toLocaleDateString('fi-FI', { day: 'numeric', month: 'numeric' });
const wd = (t: number) => new Date(t).toLocaleDateString('fi-FI', { weekday: 'long' });
const KIND = { kokeet: 'Koe', yo: 'YO', laksyt: 'Läksy' } as const;

const wds = (t: number) => new Date(t).toLocaleDateString('fi-FI', { weekday: 'short' });

/** Viikko päivä kerrallaan: kortit putoavat pinoihin ja asettuvat pylväiksi. */
function Paivat({ week }: { week: { t: number; n: number }[] }) {
  const m3 = useMorph<HTMLOListElement>('decks');
  const max = Math.max(...week.map((x) => x.n));
  const sig = week.map((x) => x.n).join(',');
  const fresh = isNew('viikko-paivat', sig); // sama tieto kuin viimeksi: ei liikettä
  useEffect(() => remember('viikko-paivat', sig), [sig]);
  if (max <= 0) return null; // ei koskaan tyhjää kaaviota
  return (
    <ol className="ti-fc vk-fc" ref={fresh ? m3.ref : undefined}>
      {week.map((x, i) => (
        <li key={x.t} className={i === 6 ? 'now' : ''}>
          <span className="sr">{`${i === 6 ? 'Tänään' : wd(x.t)}: ${plural(x.n, 'vastaus', 'vastausta')}`}</span>
          <span className="plot" aria-hidden="true">
            {x.n > 0 && <b className="val">{x.n}</b>}
            {x.n > 0 && <span className="bar" style={{ height: `${Math.max(5, (x.n / max) * 100)}%` }} />}
          </span>
          <span className="lab" aria-hidden="true">{i === 6 ? 'tänään' : wds(x.t)}</span>
        </li>
      ))}
    </ol>
  );
}

export function ViikkoPage() {
  const d = useData()!;
  const { past, days, late } = viikko(d);
  const mods = new Map(d.modules.map((m) => [m.id, m]));
  const diff = past.answers - past.prev;
  const quiet = !past.answers && !past.newCards && !past.pages.length && !past.minutes && !past.laksyt;
  const stats: [string, string, string?][] = [
    ['Kertauksia', String(past.answers), past.prev || past.answers ? (diff === 0 ? 'sama kuin edellisellä viikolla' : `${diff > 0 ? '+' : '−'}${Math.abs(diff)} edelliseen viikkoon`) : undefined],
    ['Oikein', past.correct === null ? '–' : `${past.correct} %`, past.days ? `kertasit ${plural(past.days, 'päivänä', 'päivänä')}` : undefined],
    ['Uusia kortteja', String(past.newCards)],
    ['Muistiinpanoja', String(past.pages.length), past.newPages ? `joista uusia ${past.newPages}` : 'muokattuja sivuja'],
    ['Opiskeluaika', past.minutes ? hmin(past.minutes) : '–', past.minutes ? 'Keskity-ajastimella' : 'Keskity-ajastin moduulin sivulla'],
    ['Läksyjä tehty', String(past.laksyt)],
  ];
  return (
    <div className="narrow ti vk">
      <div className="crumb">
        <a href={href('')}>Etusivu</a>
      </div>
      <h1 className="h1">Viikkokooste</h1>
      <SubTabs items={[['tilastot', 'Tilastot'], ['viikko', 'Viikko']]} on="viikko" label="Tilastot" />
      <section className="card ti-sec" aria-labelledby="vk-m">
        <div className="ti-head">
          <h2 id="vk-m">Mennyt viikko</h2>
          <span className="small muted">
            {dm(past.from)}–{dm(Date.now())}
          </span>
        </div>
        {quiet ? (
          <p className="muted">Viikko oli hiljainen. Yksikin lyhyt kertaus tai muistiinpano näkyy täällä ensi kerralla.</p>
        ) : (
          <>
            {past.answers > 0 && <Paivat week={past.week} />}
            <dl className="vk-stats">
              {stats.map(([k, v, note]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>
                    <Luku v={v} />
                    {note && <span className="small muted">{note}</span>}
                  </dd>
                </div>
              ))}
            </dl>
            {past.pages.length > 0 && (
              <>
                <h3 className="eyebrow vk-h">Muokatut sivut</h3>
                <ul className="vk-pages">
                  {past.pages.slice(0, 6).map((p) => (
                    <li key={p.id}>
                      <a className="pagerow soft" href={href(`sivu/${p.id}`)}>
                        <span className="nm">{pageTitle(p)}</span>
                        <span className="small muted">{mods.get(p.moduleId)?.code}</span>
                      </a>
                    </li>
                  ))}
                </ul>
                {past.pages.length > 6 && <p className="small muted">ja {plural(past.pages.length - 6, 'muu sivu', 'muuta sivua')}</p>}
              </>
            )}
          </>
        )}
      </section>
      <section className="card ti-sec" aria-labelledby="vk-t">
        <div className="ti-head">
          <h2 id="vk-t">Tuleva viikko</h2>
          <span className="small muted">Kokeet, YO-kokeet, läksyt ja kertaukset</span>
        </div>
        {late.length > 0 && (
          <div className="vk-late" role="note">
            <b>Myöhässä:</b>{' '}
            {late.map((l, i) => (
              <span key={l.id}>
                {i > 0 && ', '}
                {l.moduleId && mods.get(l.moduleId) ? `${mods.get(l.moduleId)!.code} ` : ''}
                {l.text} <span className="muted">({shortDay(l.due!)})</span>
              </span>
            ))}
          </div>
        )}
        <ol className="vk-days">
          {groupEmpty(days, (x) => !x.items.length && !x.reviews).map((g) => {
            if (Array.isArray(g))
              return (
                <li key={g[0].t} className="vk-none">
                  <div className="vk-d">
                    <b>{dm(g[0].t)}–{dm(g[g.length - 1].t)}</b>
                  </div>
                  <ul className="vk-items">
                    <li className="small muted">Ei mitään merkittyä</li>
                  </ul>
                </li>
              );
            const x = g;
            return (
            <li key={x.t} className={(x.today ? 'now' : '') + (x.items.length || x.reviews ? '' : ' vk-none')}>
              <div className="vk-d">
                <b>{x.today ? 'Tänään' : wd(x.t)}</b>
                <span className="small muted">{dm(x.t)}</span>
              </div>
              <ul className="vk-items">
                {x.items.map((e, i) => (
                  <li key={i} className={'vk-' + e.kind}>
                    <span className="vk-tag">{KIND[e.kind]}</span>
                    {e.to ? <a href={href(e.to)}>{e.text.replace(/^(Koe|YO-koe|Läksy): /, '')}</a> : <span>{e.text.replace(/^(Koe|YO-koe|Läksy): /, '')}</span>}
                  </li>
                ))}
                {x.reviews > 0 && (
                  <li className="vk-rev small muted">
                    {plural(x.reviews, 'kertaus', 'kertausta')}, noin {minutesFor(x.reviews)} min
                  </li>
                )}
                {!x.items.length && !x.reviews && <li className="small muted">Ei mitään merkittyä</li>}
              </ul>
            </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
