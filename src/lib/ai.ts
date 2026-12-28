// Optional AI, straight from the browser with the user's own key. Only runs when a button is pressed.
import { korjaaAakkoset, lataaSanat, merkit, type Sanat } from './aakkoset';
import type { QuizQ } from './db';

export const PROVIDERS = {
  gemini: {
    name: 'Gemini',
    free: true,
    keyUrl: 'https://aistudio.google.com/apikey',
    chunk: 60000,
    models: [
      { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', desc: 'Paras suomen kieli, pitkät tekstit kerralla' },
      { id: 'gemini-3.6-flash', name: 'Gemini 3.6 Flash', desc: 'Hieman nopeampi' },
      { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', desc: 'Nopein, väljimmät käyttörajat' },
    ],
  },
  groq: {
    name: 'Groq',
    free: true,
    keyUrl: 'https://console.groq.com/keys',
    chunk: 9000,
    models: [
      { id: 'openai/gpt-oss-120b', name: 'GPT-OSS 120B', desc: 'Paras ilmainen, päättelee ennen vastausta' },
      { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B', desc: 'Nopea, väljemmät käyttörajat' },
      { id: 'openai/gpt-oss-20b', name: 'GPT-OSS 20B', desc: 'Nopein, kevyempi laatu' },
    ],
  },
  anthropic: {
    name: 'Claude',
    free: false,
    keyUrl: 'https://console.anthropic.com/settings/keys',
    chunk: 100000,
    models: [
      { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', desc: 'Erinomainen laatu' },
      { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', desc: 'Nopein ja halvin' },
      { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', desc: 'Paras laatu, kallein' },
    ],
  },
} as const;

export type Provider = keyof typeof PROVIDERS;

export interface AiSettings {
  provider: Provider;
  keys: Partial<Record<Provider, string>>;
  models: Partial<Record<Provider, string>>;
}

const SKEY = 'pollo.ai';
export function loadAi(): AiSettings {
  try {
    const j = JSON.parse(localStorage.getItem(SKEY) ?? '');
    if (j && j.provider in PROVIDERS) return { provider: j.provider, keys: j.keys ?? {}, models: j.models ?? {} };
  } catch { /* none yet */ }
  return { provider: 'gemini', keys: {}, models: {} };
}
export function saveAi(s: AiSettings) {
  try {
    localStorage.setItem(SKEY, JSON.stringify(s));
  } catch { /* private mode */ }
}

/** Copying can add line breaks and invisible characters, which the browser refuses to send. */
export const cleanKey = (k: string) => k.replace(/[^\x21-\x7e]/g, '');
export const hasKey = (s = loadAi()) => !!cleanKey(s.keys[s.provider] ?? '');

/* ---------- Geminin pyyntölaskuri ---------- */
// Ilmaisella Geminillä on päiväraja mallia kohden. Pyynnöt lasketaan tällä laitteella, joten luku on arvio.

/** Ilmaisen Geminin päiväraja kummallekin paremmalle mallille (Googlen raja, voi muuttua). */
export const GEMINI_PAIVA = 20;
const PAREMMAT: string[] = PROVIDERS.gemini.models.slice(0, 2).map((m) => m.id);
const KEVYT = PROVIDERS.gemini.models[2].name;
const CKEY = 'pollo.aiCount';
/** Ikkunan tapahtuma, kun laskuri muuttuu. */
export const LASKURI_MUUTTUI = 'pollo-ai-count';

export interface Laskuri {
  /** Googlen päivä (Tyynenmeren aikaa) muodossa vvvv-kk-pp. */
  day: string;
  n: Record<string, number>;
  /** Mallit, joiden päiväraja tuli palvelimelta vastaan tänä päivänä. */
  full?: Record<string, true>;
}

const laParts = (now: Date) => {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '0';
  return { day: `${g('year')}-${g('month')}-${g('day')}`, h: +g('hour') % 24, m: +g('minute'), s: +g('second') };
};

/** Googlen käyttörajojen päivä: vaihtuu keskiyöllä Tyynenmeren aikaa. */
export const pacificDay = (now = new Date()) => laParts(now).day;

/** Hetki, jolloin päiväraja seuraavan kerran nollautuu. */
export function nextReset(now = new Date()): Date {
  const { h, m, s } = laParts(now);
  const r = new Date(now.getTime() - (now.getTime() % 1000) + (86400 - (h * 3600 + m * 60 + s)) * 1000);
  // kesäajan vaihtumispäivä on tunnin pidempi tai lyhyempi
  const rh = laParts(r).h;
  return rh === 23 ? new Date(r.getTime() + 3600000) : rh === 1 ? new Date(r.getTime() - 3600000) : r;
}

const localDay = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
/** Nollautumisaika suomeksi, esim. "huomenna klo 10.00". */
export function resetText(now = new Date()): string {
  const r = nextReset(now);
  const klo = `klo ${r.getHours()}.${String(r.getMinutes()).padStart(2, '0')}`;
  return `${localDay(r) === localDay(now) ? 'tänään' : 'huomenna'} ${klo}`;
}

export function readLaskuri(now = new Date()): Laskuri {
  const day = pacificDay(now);
  try {
    const j = JSON.parse(localStorage.getItem(CKEY) ?? '');
    if (j && j.day === day && j.n && typeof j.n === 'object') return { day, n: j.n, ...(j.full && typeof j.full === 'object' && { full: j.full }) };
  } catch { /* ei vielä laskuria */ }
  return { day, n: {} };
}
function writeLaskuri(f: (c: Laskuri) => Laskuri) {
  try {
    localStorage.setItem(CKEY, JSON.stringify(f(readLaskuri())));
  } catch { /* yksityinen tila */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(LASKURI_MUUTTUI));
}
/** Pyyntö lähtee: lasketaan heti, koska palvelu laskee sen rajaan, vaikka vastaus jäisi kesken. */
export const countRequest = (c: Laskuri, model: string): Laskuri => ({ ...c, n: { ...c.n, [model]: (c.n[model] ?? 0) + 1 } });
export const markFull = (c: Laskuri, model: string): Laskuri => ({ ...c, full: { ...c.full, [model]: true } });
const isFull = (model: string) => !!readLaskuri().full?.[model];

export interface Kaytto {
  /** Rivi näkyviin, esim. "Parempi malli 14/40 tänään (arvio)". */
  text: string;
  /** Selitys (title). */
  title: string;
  /** Palvelin on ilmoittanut päivärajan täyttyneen. */
  full: boolean;
}

/** Parempien Gemini-mallien käyttö tänään. Muilla palveluilla null. */
export function kaytto(c: Laskuri, provider: Provider, now = new Date()): Kaytto | null {
  if (provider !== 'gemini') return null;
  const n = PAREMMAT.reduce((a, m) => a + (c.n[m] ?? 0), 0);
  const max = PAREMMAT.length * GEMINI_PAIVA;
  const reset = resetText(now);
  const title = `Laskettu tällä laitteella, joten luku on arvio. Googlen raja on noin ${GEMINI_PAIVA} pyyntöä mallia kohden päivässä, ja se nollautuu ${reset}.`;
  const full = PAREMMAT.filter((m) => c.full?.[m]);
  if (full.length === PAREMMAT.length)
    return { text: `Parempien mallien päiväraja on täynnä. Pöllö käyttää nyt mallia ${KEVYT}, joka laskee epätarkemmin. Raja nollautuu ${reset}.`, title, full: true };
  if (full.length) {
    const name = PROVIDERS.gemini.models.find((m) => m.id === full[0])?.name ?? full[0];
    return { text: `Parempi malli ${n}/${max} tänään (arvio). ${name}: päiväraja täynnä, käytössä toinen malli.`, title, full: true };
  }
  return { text: `Parempi malli ${n}/${max} tänään (arvio)`, title, full: false };
}

/** Nykyisen palvelun käyttö tältä laitteelta. */
export const kayttoNyt = (s = loadAi()) => kaytto(readLaskuri(), s.provider);

export class AiError extends Error {}
class NextModelError extends AiError {
  constructor(msg: string, public busy = false, public ms = 0, public day = false) {
    super(msg);
  }
}
class WaitError extends AiError {
  constructor(msg: string, public ms: number) {
    super(msg);
  }
}

interface Req {
  system: string;
  user: string;
  /** Kuvat data-URL-muodossa (vain palvelut, jotka näkevät kuvia, ks. canSee). */
  images?: string[];
  json?: boolean;
  maxTokens?: number;
  signal?: AbortSignal;
  /** Teksti sitä mukaa kuin se syntyy (koko tähänastinen teksti). Uusi yritys toisella mallilla alkaa alusta. */
  onText?: (soFar: string) => void;
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((res, rej) => {
    const t = setTimeout(res, ms);
    signal?.addEventListener('abort', () => (clearTimeout(t), rej(new AiError('Keskeytetty.'))));
  });

/** One request, trying the provider's other models when the chosen one is busy or out of free quota. */
/** Ruuhkautunut malli siirtyy hetkeksi jonon viimeiseksi, ettei jokainen pyyntö odota sitä uudelleen. */
const slow = new Map<string, number>();
const SLOW_FOR = 5 * 60000;
/** Näin kauan odotetaan vastauksen alkua ennen seuraavaa mallia. Viimeistä mallia odotetaan pidempään. */
const FIRST_MS = 25000;
const LAST_MS = 90000;

/** Tekoälyn vastaus, josta puuttuvat ä:n ja ö:n pisteet on korjattu (aakkoset.ts). */
export async function ask(req: Req, s = loadAi()): Promise<string> {
  const lataus = lataaSanat();
  let sanat: Sanat | undefined;
  void lataus.then((x) => (sanat = x));
  const o = { json: req.json, rauhaan: merkit(req.system) };
  const { onText } = req;
  const text = await askRaw(onText ? { ...req, onText: (t) => onText(sanat ? korjaaAakkoset(t, sanat, o) : t) } : req, s);
  return korjaaAakkoset(text, await lataus, o);
}

async function askRaw(req: Req, s: AiSettings): Promise<string> {
  const p = PROVIDERS[s.provider];
  const key = cleanKey(s.keys[s.provider] ?? '');
  if (!key) throw new AiError(`Lisää ${p.free ? 'ilmainen ' : ''}${p.name}-avain asetuksiin.`);
  const chosen = s.models[s.provider] ?? p.models[0].id;
  // päiväraja täynnä tänään: malli jonon viimeiseksi, ettei jokainen pyyntö kuluta yritystä siihen
  const busy = (m: string) => ((slow.get(m) ?? 0) > Date.now() || (s.provider === 'gemini' && isFull(m)) ? 1 : 0);
  const chain = [chosen, ...p.models.map((m) => m.id).filter((m) => m !== chosen)].sort((a, b) => busy(a) - busy(b));
  let first: unknown;
  let again = true;
  let waits = 0; // lyhyet odotukset, joita palvelu itse pyysi
  let days = 0; // monenko mallin päiväraja tuli vastaan
  for (let i = 0; i < chain.length; i++) {
    try {
      return await call(s.provider, chain[i], key, req, i < chain.length - 1 ? FIRST_MS : LAST_MS);
    } catch (e) {
      if (req.signal?.aborted) throw new AiError('Keskeytetty.');
      if (e instanceof WaitError) {
        if (e.ms <= 30000 && waits++ < 3) {
          await sleep(e.ms + 500, req.signal);
          i--; // same model again after the wait
          continue;
        }
        // odotus olisi pitkä tai ei auttanut: seuraava malli
        first ??= new AiError(`Palvelun ${p.name} ilmainen käyttöraja tuli vastaan. Odota hetki tai vaihda palvelua asetuksista.`);
        continue;
      }
      if (!(e instanceof NextModelError)) throw e;
      if (e.busy || e.day) slow.set(chain[i], Date.now() + (e.day ? 12 * SLOW_FOR : SLOW_FOR));
      if (e.day) days++;
      first ??= e;
      if (i === chain.length - 1 && again && (e.busy || (e.ms > 0 && e.ms <= 60000))) {
        // viimeinenkin malli ruuhkassa tai minuuttiraja täynnä: hetken päästä kerran uudelleen
        again = false;
        await sleep(e.ms ? e.ms + 1000 : 4000, req.signal);
        i--;
      }
    }
  }
  if (s.provider === 'gemini' && days === chain.length)
    throw new AiError(`Geminin ilmainen päiväraja on täynnä kaikilla malleilla. Se nollautuu ${resetText()}. Siihen asti voit vaihtaa palvelua asetuksista.`);
  throw first;
}

async function call(provider: Provider, model: string, key: string, req: Req, wait: number): Promise<string> {
  if (provider !== 'gemini') return send(provider, model, key, req);
  // Gemini vastaa aina virtana, jolloin jumittunut malli huomataan ensimmäisestä palasta
  const c = new AbortController();
  const stop = () => c.abort();
  if (req.signal?.aborted) stop();
  req.signal?.addEventListener('abort', stop);
  let late = false;
  const arm = (ms: number) => setTimeout(() => ((late = true), stop()), ms);
  let t = arm(wait);
  try {
    return await send(provider, model, key, {
      ...req,
      signal: c.signal,
      onText: (x) => {
        clearTimeout(t);
        t = arm(wait); // virta voi jumittua myös kesken
        req.onText?.(x);
      },
    });
  } catch (e) {
    if (late && !req.signal?.aborted) throw new NextModelError(`${PROVIDERS[provider].name} on juuri nyt ruuhkautunut. Yritä hetken päästä.`, true);
    throw e;
  } finally {
    clearTimeout(t);
    req.signal?.removeEventListener('abort', stop);
  }
}

async function send(provider: Provider, model: string, key: string, req: Req): Promise<string> {
  const name = PROVIDERS[provider].name;
  const max = req.maxTokens ?? 8000;
  const laske = () => void (provider === 'gemini' && writeLaskuri((c) => countRequest(c, model)));
  let res: Response;
  try {
    if (provider === 'anthropic') {
      res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: req.signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model,
          max_tokens: max,
          ...(req.onText ? { stream: true } : {}),
          system: req.system,
          messages: [
            {
              role: 'user',
              content: req.images?.length
                ? [
                    ...req.images.map((u) => {
                      const [, media_type, data] = /^data:([^;]+);base64,(.*)$/.exec(u) ?? [];
                      return { type: 'image', source: { type: 'base64', media_type, data } };
                    }),
                    { type: 'text', text: req.user },
                  ]
                : req.user,
            },
          ],
        }),
      });
    } else {
      const url =
        provider === 'groq'
          ? 'https://api.groq.com/openai/v1/chat/completions'
          : 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
      const oss = model.startsWith('openai/');
      const extra =
        provider === 'groq'
          ? { max_completion_tokens: max, ...(oss ? { reasoning_effort: 'medium', include_reasoning: false } : { temperature: 0.3 }) }
          : { max_tokens: max + 4096, reasoning_effort: 'low' };
      res = await fetch(url, {
        method: 'POST',
        signal: req.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          ...extra,
          ...(req.onText ? { stream: true } : {}),
          ...(req.json ? { response_format: { type: 'json_object' } } : {}),
          messages: [
            { role: 'system', content: req.system },
            {
              role: 'user',
              content: req.images?.length ? [{ type: 'text', text: req.user }, ...req.images.map((url) => ({ type: 'image_url', image_url: { url } }))] : req.user,
            },
          ],
        }),
      });
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') {
      laske(); // palvelin ehti yleensä saada pyynnön
      throw new AiError('Keskeytetty.');
    }
    throw new AiError(`Yhteys palveluun ${name} epäonnistui. Tarkista verkkoyhteys.`);
  }
  if (res.status !== 429) laske(); // rajan takia hylätty ei kuluta päivän määrää
  if (res.ok && req.onText && res.body && /event-stream/.test(res.headers.get('content-type') ?? '')) {
    const text = await readStream(res.body, provider, name, req);
    if (!text.trim()) throw new NextModelError(`${name} palautti tyhjän vastauksen. Yritä uudelleen.`);
    return text;
  }
  const body = await res.text().catch(() => '');
  if (!res.ok) {
    let msg = body;
    try {
      const j = JSON.parse(body);
      msg = (Array.isArray(j) ? j[0] : j)?.error?.message ?? body;
    } catch { /* not json */ }
    if (res.status === 401 || res.status === 403 || /api key not valid|invalid.{0,10}key|API_KEY_INVALID/i.test(msg))
      throw new AiError(`${name} ei hyväksynyt avainta. Luo uusi avain ja tallenna se asetuksiin.`);
    if (res.status === 429) {
      const wait = /try again in ([\d.]+)(ms|s)/i.exec(msg);
      if (wait && !/per day|daily/i.test(msg)) throw new WaitError(`${name}: odotetaan käyttörajan takia…`, +wait[1] * (wait[2] === 's' ? 1000 : 1));
      // Gemini: päiväraja on mallikohtainen, minuuttiraja kertoo odotusajan
      const day = /PerDay/.test(body);
      const min = day ? null : /retry in ([\d.]+)(ms|s)/i.exec(body);
      if (day && provider === 'gemini') writeLaskuri((c) => markFull(c, model));
      const malli = PROVIDERS.gemini.models.find((m) => m.id === model)?.name ?? model;
      throw new NextModelError(
        /request too large|tokens per minute/i.test(msg)
          ? `Teksti on liian pitkä palvelun ${name} ilmaiselle rajalle. Kokeile Geminiä asetuksista, se jaksaa pitkät tekstit.`
          : provider === 'gemini' && day
            ? `Mallin ${malli} päiväraja on täynnä. Se nollautuu ${resetText()}.`
            : provider === 'gemini'
              ? `Geminin minuuttiraja tuli vastaan: liian monta pyyntöä lyhyessä ajassa. Odota minuutti ja yritä uudelleen.`
              : `Palvelun ${name} ilmainen käyttöraja tuli vastaan. Odota hetki tai vaihda palvelua asetuksista.`,
        false,
        min ? +min[1] * (min[2] === 's' ? 1000 : 1) : 0,
        day,
      );
    }
    if (res.status === 413) throw new NextModelError(`Teksti on liian pitkä palvelulle ${name}. Kokeile Geminiä asetuksista.`);
    if (res.status === 404) throw new NextModelError(`Malli ${model} ei ole käytettävissä avaimellasi.`);
    if (res.status >= 500 || /high demand|overloaded/i.test(msg)) throw new NextModelError(`${name} on juuri nyt ruuhkautunut. Yritä hetken päästä.`, true);
    throw new AiError(`Virhe palvelussa ${name} (${res.status}): ${msg.slice(0, 200)}`);
  }
  let text = '';
  let cut = false;
  try {
    const j = JSON.parse(body);
    if (provider === 'anthropic') {
      text = (j.content ?? []).filter((b: { type: string }) => b.type === 'text').map((b: { text: string }) => b.text).join('');
      cut = j.stop_reason === 'max_tokens';
    } else {
      text = j.choices?.[0]?.message?.content ?? '';
      cut = j.choices?.[0]?.finish_reason === 'length';
    }
  } catch {
    throw new AiError(`${name} palautti oudon vastauksen. Yritä uudelleen.`);
  }
  if (!text.trim()) throw new NextModelError(`${name} palautti tyhjän vastauksen. Yritä uudelleen.`);
  if (cut && req.json) throw new NextModelError(`Vastaus katkesi kesken. Kokeile lyhyempää tekstiä.`);
  return text;
}

/** Yksi suoratoiston rivi: uusi teksti, loppu tai virhe. */
export function streamPart(provider: Provider, line: string): { text?: string; end?: boolean; error?: string; cut?: boolean } {
  const m = /^data:\s*(.*)$/.exec(line.trim());
  if (!m || !m[1]) return {};
  if (m[1] === '[DONE]') return { end: true };
  try {
    const raw = JSON.parse(m[1]);
    const j = Array.isArray(raw) ? raw[0] : raw;
    if (j.error) return { error: String(j.error.message ?? 'virhe') };
    if (provider === 'anthropic')
      return j.type === 'content_block_delta' && j.delta?.type === 'text_delta' ? { text: j.delta.text } : j.type === 'message_stop' ? { end: true } : {};
    const c = j.choices?.[0];
    return { text: c?.delta?.content || undefined, end: !!c?.finish_reason, ...(c?.finish_reason === 'length' && { cut: true }) };
  } catch {
    return {};
  }
}

async function readStream(body: ReadableStream<Uint8Array>, provider: Provider, name: string, req: Req): Promise<string> {
  const rd = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let text = '';
  let end = false;
  let cut = false;
  const take = (line: string) => {
    const x = streamPart(provider, line);
    if (x.error) throw new NextModelError(`${name} on juuri nyt ruuhkautunut. Yritä hetken päästä.`);
    if (x.end) end = true;
    if (x.cut) cut = true;
    if (x.text) req.onText!((text += x.text));
  };
  try {
    for (;;) {
      const { done, value } = await rd.read();
      buf += done ? dec.decode() : dec.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = done ? '' : lines.pop()!;
      lines.forEach(take);
      if (done) break;
    }
  } catch (e) {
    if (req.signal?.aborted) throw new AiError('Keskeytetty.');
    if (e instanceof AiError) throw e;
    throw new AiError('Yhteys katkesi kesken vastauksen. Yritä uudelleen.');
  }
  if (!end) throw new NextModelError('Vastaus katkesi kesken. Yritä uudelleen.', true);
  if (cut && req.json) throw new NextModelError('Vastaus katkesi kesken. Kokeile lyhyempää tekstiä.');
  return text;
}

/** Tekoäly jättää LaTeX-kenoviivat välillä suojaamatta: \\sin rikkoo JSONin, ja \\frac tai \\text muuttuisi huomaamatta ohjausmerkiksi. */
export const fixSlashes = (s: string) =>
  s.replace(
    /\\(\\|"|\/|u[\da-fA-F]{4}|(?:[bf](?![a-z])|n(?!(?:u|eq?|abla|otin|eg|ot)(?![a-z]))|r(?!ho|ight|angle|m\b)|t(?!ext|imes|an\b|heta|frac|o\b|au\b|riangle|ilde)))?/g,
    (all, ok?: string) => (ok ? all : '\\\\'),
  );

export function parseJson<T>(raw: string): T {
  const t = fixSlashes(raw);
  const s = t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  try {
    return JSON.parse(s.slice(a, b + 1));
  } catch {
    throw new AiError('Tekoälyn vastausta ei saatu luettua. Yritä uudelleen.');
  }
}

/** Splits long text at paragraph breaks into pieces that fit the provider's free limits. */
export function chunks(text: string, size = PROVIDERS[loadAi().provider].chunk): string[] {
  const out: string[] = [];
  let cur = '';
  for (const para of text.split(/\n\s*\n/)) {
    if (cur && cur.length + para.length > size) {
      out.push(cur);
      cur = '';
    }
    if (para.length > size) {
      for (let i = 0; i < para.length; i += size) out.push(para.slice(i, i + size));
    } else cur += (cur ? '\n\n' : '') + para;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

/** Luettelo tekoälyn vastauksesta: muu kuin lista on tyhjä. */
export const lista = <T,>(x: unknown): T[] => (Array.isArray(x) ? x : []);
/** Luku tekoälyn vastauksesta, myös tekstinä "1,5" tai "1,5 p". NaN, jos lukua ei ole. */
export const lukuna = (x: unknown): number => (typeof x === 'number' ? x : typeof x === 'string' ? parseFloat(x.replace(',', '.')) : NaN);

export const LANG =
  'Kirjoita samalla kielellä kuin lähdeteksti, paitsi jos käyttäjä pyytää toista kieltä. Jos lähde on suomeksi, käytä hyvää, luontevaa yleiskieltä. Kirjoita ä ja ö aina pisteineen, myös otsikoissa ja JSONissa, vaikka ne puuttuisivat lähteestä.';
const ONLY = 'Käytä vain lähdetekstin tietoja. Älä keksi faktoja, joita tekstissä ei ole.';

export interface Progress {
  (done: number, total: number): void;
}

export async function makeNotes(title: string, text: string, onProgress: Progress, signal?: AbortSignal): Promise<string> {
  const parts = chunks(text);
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    onProgress(i, parts.length);
    out.push(
      await ask({
        signal,
        maxTokens: 8000,
        system: `Teet lukiolaiselle selkeät opiskelumuistiinpanot oppikirjan tekstistä (usein kuvista luettu kirjan kappale), josta hän lukee kokeeseen.
${LANG} ${ONLY}

RAKENNE (pelkkää Markdownia, ei mitään muuta)
- Ensimmäinen rivi: "## <kappaleen nimi>" juuri niin kuin kirjassa, numeroineen jos se näkyy (esim. "## 3 Ympyräliike on kaksiulotteista liikettä").
- Kopioi kirjan otsikot kirjain kirjaimelta, ilman kirjoitusvirheitä.
- Seuraa kirjan omia väliotsikoita: "## Otsikko", alakohdat "### Otsikko".
- Lyhyet viivat "- ", yksi asia per viiva. Alakohdat kahdella välilyönnillä sisennettynä "  - ". Tärkeät termit, nimet ja luvut **lihavoituna**.
- Kaavat LaTeXina: rivin sisällä $v = \\frac{s}{t}$, tärkeä kaava omalla rivillään muodossa $$F = ma$$.
- Esimerkit: jos tekstissä on esimerkkejä, käy läpi KAIKKI. Jokainen "### Esimerkki N: <lyhyt nimi>". Ensin tehtävä lyhyesti, sitten numeroidut vaiheet kirjan järjestyksessä kaikkine välivaiheineen (yksi yhtälö per rivi), lopuksi rivi "**Vastaus:** …". Pyöristä välitulokset järkevästi.
- Vain jos tekstissä on fysikaalisia suureita yksikköineen (laskuaineet), kokoa ne taulukoksi: | Suure | Tunnus | Yksikkö |. Muuten ei suuretaulukkoa. Älä koskaan jätä taulukkoa tyhjäksi.
- Loppuun "## Käsitteet" taulukkona | Käsite | Merkitys | (käsite lihavoituna, merkitys enintään 10 sanaa), sitten "## Muista" 3–6 tärkeintä asiaa viivoina.
- Aivan viimeisenä "## Kertaa": 3–5 kertauskysymystä viivoina muodossa "- **Kysymys?** Lyhyt vastaus." Sekaisin ymmärrystä mittaavia ("Miksi…?", "Mitä tapahtuu, jos…?") ja laskuaineissa 1–2 pientä laskua omilla luvuilla.

LAATIKOT (tärkeä osa ulkoasua). Kirjoita aloitus- ja lopetusrivi omille riveilleen täsmälleen näin:
:::maaritelma
**Käsite:** määritelmä yhdellä tai kahdella lauseella.
:::
Laatikkotyypit:
- maaritelma: käsitteen määritelmä, alkaa "**<Käsite>:**".
- muista: kappaleen pääsääntö tai -kaava koottuna (ensin lihavoitu nimi, sitten kaava $$-rivinä), tai "**Selkokielellä:**" arkinen selitys.
- huom: "**Huomaa:**" yleinen virhe tai sudenkuoppa.
- esimerkki: sovellus arjessa tai tekniikassa (laskuesimerkit tulevat ### Esimerkki -osioihin, eivät laatikkoon).
Käytä laatikoita harkiten: enintään yksi osiota kohden. Laatikon sisällä ei otsikoita. Laatikko ei ala viivan perästä.

TIIVIYS (tärkeää)
- Tiivis mutta täydellinen: säilytä KAIKKI määritelmät, kaavat, luvut, nimet, vuosiluvut, syyt ja seuraukset.
- Viivat avainsanatyyliin, enintään noin 12 sanaa. Ei täytesanoja ("on tärkeää huomata, että…").
- Sano jokainen asia vain kerran. Älä toista samaa viivoissa, laatikoissa, Käsitteissä ja Muista-osassa.
- Jätä pois tarinat, johdannot ja taustat, joita ei kysytä kokeessa.

Ei johdantoa, ei emojeita, ei koodilohkoja.${parts.length > 1 ? ` Teksti tulee osissa. Tee osat Käsitteet, Muista ja Kertaa vain viimeisessä osassa${i === parts.length - 1 ? ' (tämä on viimeinen osa)' : ' (tämä ei ole viimeinen osa, joten jätä ne pois)'}.` : ''}`,
        user: `Materiaali: ${title}${parts.length > 1 ? ` (osa ${i + 1}/${parts.length})` : ''}\n\n${parts[i]}`,
      }),
    );
  }
  onProgress(parts.length, parts.length);
  return dropEmptyTables(out.map((t) => t.trim().replace(/^```(?:markdown)?\s*|```$/g, '')).join('\n\n'));
}

/** Poistaa taulukot, joissa on vain otsikkorivi (tekoäly tekee joskus tyhjän pohjan). */
export function dropEmptyTables(md: string): string {
  return md.replace(/(^|\n)\|[^\n]*\|[ \t]*\n\|[ \t:|-]+\|[ \t]*(?=\n(?!\|)|$)/g, '$1').replace(/\n{3,}/g, '\n\n');
}

/** Laskuvihkossa on laskuja, ei opetustekstiä: kortit kysyvät menetelmää, eivät tuloksia. */
const VIHKO_CARDS = `Teet opiskelijalle kertauskortteja hänen omasta laskuvihkostaan. ${LANG}
Vihkossa on tehtäviä ja laskuja. Päättele, mitä kaavoja, menetelmiä ja käsitteitä niissä käytetään, ja tee kortit niistä.

Hyvä kortti:
- kysyy yleistä asiaa: millä kaavalla jokin lasketaan, mitä kaavan kirjain tarkoittaa, mistä tunnistaa oikean menetelmän tai miksi vaihe tehdään
- on ymmärrettävä ilman vihkoa
- ei koskaan kysy yksittäisen laskun tulosta eikä viittaa tehtävään, sen kohtiin tai lukuihin
Kaavat $…$-merkkien välissä. Tee 2–8 korttia. Jos vihkosta ei selviä mitään yleistä, palauta tyhjä lista.
Vastaa vain JSON-muodossa: {"cards":[{"front":"kysymys","back":"vastaus"}]}`;

export async function makeCards(
  title: string,
  text: string,
  onProgress: Progress,
  signal?: AbortSignal,
  vihko = false,
): Promise<{ front: string; back: string }[]> {
  const parts = chunks(text);
  const all: { front: string; back: string }[] = [];
  for (let i = 0; i < parts.length; i++) {
    onProgress(i, parts.length);
    const j = parseJson<{ cards?: { front: string; back: string }[] }>(
      await ask({
        signal,
        json: true,
        maxTokens: 6000,
        system: vihko ? VIHKO_CARDS : `Teet opiskelijalle kertauskortteja (kysymys etupuolella, vastaus takana) oppikirjan tekstistä.
${LANG} ${ONLY}

Hyvä kortti:
- kysyy yhtä asiaa, ja vastaus on lyhyt (sana, luku tai yksi virke)
- on ymmärrettävä ilman tekstiä ("Mitä tarkoittaa fotosynteesi?", ei "Mitä tekstissä sanotaan?")
- ei kysy yksittäisen esimerkkilaskun välitulosta tai tehtävän lukuja, vaan kaavan, menetelmän tai käsitteen
- kattaa tärkeät käsitteet, syy–seuraussuhteet, vuosiluvut ja nimet. Ei triviaa.
Tee 8–25 korttia sen mukaan, paljonko tekstissä on asiaa.
Vastaa vain JSON-muodossa: {"cards":[{"front":"kysymys","back":"vastaus"}]}`,
        user: `Materiaali: ${title}\n\n${parts[i]}`,
      }),
    );
    all.push(...lista<{ front: string; back: string }>(j.cards).filter((c) => c && typeof c.front === 'string' && typeof c.back === 'string'));
  }
  onProgress(parts.length, parts.length);
  return all;
}

/** Sanojen vertailu aukkotehtävässä: kirjainkoko, välimerkit ja ylimääräiset välit eivät haittaa. */
export const normAnswer = (t: string) => t.toLowerCase().normalize('NFC').replace(/[.,;:!?"'()]/g, '').replace(/\s+/g, ' ').trim();
export const gapRight = (given: string, right = '') => right.split('/').some((r) => normAnswer(r) && normAnswer(r) === normAnswer(given));

/** Oikean vaihtoehdon paikka. Tekoäly antaa sen joskus tekstinä: "0", "B" tai koko vaihtoehto. -1 = ei selvinnyt. */
export function oikeaVaihto(options: unknown[], answer: unknown): number {
  if (typeof answer === 'number') return Number.isInteger(answer) && answer >= 0 && answer < options.length ? answer : -1;
  const s = String(answer ?? '').trim();
  const same = options.findIndex((o) => normAnswer(String(o)) === normAnswer(s));
  if (same >= 0) return same;
  const n = /^\d$/.test(s) ? Number(s) : /^[a-h]\)?$/i.test(s) ? s.toLowerCase().charCodeAt(0) - 97 : -1;
  return n < options.length ? n : -1;
}
function validQ(q: QuizQ): boolean {
  if (!q || typeof q.q !== 'string' || !q.q.trim()) return false;
  if (q.kind === 'aukko') return typeof q.text === 'string' && !!q.text.trim() && q.q.includes('___');
  if (q.kind === 'avoin') return typeof q.text === 'string' && !!q.text.trim();
  return Array.isArray(q.options) && q.options.length >= 2 && q.answer >= 0 && q.answer < q.options.length;
}

export async function makeQuiz(title: string, text: string, count: number, signal?: AbortSignal, mix = false): Promise<QuizQ[]> {
  // the quiz is made from the whole text; very long texts are sampled evenly
  const parts = chunks(text);
  const n = Math.min(parts.length, Math.ceil(count / 2));
  const picked = Array.from({ length: n }, (_, i) => parts[Math.floor((i * parts.length) / n)]);
  const per = Math.max(2, Math.ceil(count / n));
  const qs: QuizQ[] = [];
  for (const part of picked) {
    const j = parseJson<{ questions?: QuizQ[] }>(
      await ask({
        signal,
        json: true,
        maxTokens: 6000,
        system: mix
          ? `Teet visan, jolla opiskelija testaa osaamistaan ennen koetta.
${LANG} ${ONLY}

Kysymyksiä on kolmea lajia (noin 60 % mc, 20 % aukko, 20 % avoin):
- "mc": 4 vaihtoehtoa, tasan yksi oikea. Väärät vaihtoehdot ovat uskottavia, eivät hölmöjä. Ei "kaikki edellä mainitut".
- "aukko": virke materiaalista, jossa yksi tärkeä käsite on korvattu merkinnällä ___ . "text" on puuttuva sana tai lyhyt ilmaus (1–3 sanaa); hyväksyttävät vaihtoehdot /-merkillä erotettuna.
- "avoin": kokeen tyylinen lyhyt avoin kysymys (selitä, vertaa, perustele). "text" on tiivis mallivastaus, jossa näkyy, mistä pisteet tulevat. "max" on 2 tai 3 pistettä.
Kysy ymmärrystä ja tärkeitä asioita, ei sivuseikkoja. "explain" kertoo yhdellä tai kahdella virkkeellä, miksi vastaus on oikea.
Tee ${per} kysymystä.
Vastaa vain JSON-muodossa: {"questions":[{"kind":"mc","q":"kysymys","options":["a","b","c","d"],"answer":0,"explain":"…"},{"kind":"aukko","q":"Virke, jossa ___ puuttuu.","text":"sana","explain":"…"},{"kind":"avoin","q":"kysymys","text":"mallivastaus","max":2,"explain":"…"}]}`
          : `Teet monivalintavisan, jolla opiskelija testaa osaamistaan ennen koetta.
${LANG} ${ONLY}

- Jokaisessa kysymyksessä on 4 vaihtoehtoa ja tasan yksi oikea.
- Väärät vaihtoehdot ovat uskottavia (yleisiä väärinkäsityksiä), eivät hölmöjä.
- Kysy ymmärrystä ja tärkeitä faktoja, ei sivuseikkoja. Älä käytä "kaikki edellä mainitut" -vaihtoehtoja.
- "explain" kertoo yhdellä tai kahdella virkkeellä, miksi oikea vastaus on oikea.
Tee ${per} kysymystä.
Vastaa vain JSON-muodossa: {"questions":[{"q":"kysymys","options":["a","b","c","d"],"answer":0,"explain":"selitys"}]}`,
        user: `Materiaali: ${title}\n\n${part}`,
      }),
    );
    qs.push(
      ...lista<QuizQ>(j.questions)
        .filter((q) => !!q && typeof q === 'object')
        .map((q) => (q.kind !== 'aukko' && q.kind !== 'avoin' ? { ...q, kind: undefined, answer: Array.isArray(q.options) ? oikeaVaihto(q.options, q.answer) : -1 } : { ...q, options: [], answer: 0, max: q.kind === 'avoin' ? Math.max(1, Math.min(6, Number(q.max) || 2)) : undefined }))
        .filter(validQ),
    );
  }
  return shuffleOptions(qs.slice(0, count));
}

/** Avoimen kysymyksen pisteytys mallivastausta vasten. */
export async function gradeOpen(q: QuizQ, answer: string, signal?: AbortSignal): Promise<{ points: number; comment: string }> {
  const max = q.max ?? 2;
  const j = parseJson<{ points?: number; comment?: string }>(
    await ask({
      signal,
      json: true,
      maxTokens: 1500,
      system: `Pisteytät lukiolaisen lyhyen vastauksen kokeen tapaan mallivastausta vasten. ${LANG}
Pisteet 0–${max}, puolikkaat sallittu. Anna pisteet sisällöstä, älä kielestä. Puhuttele opiskelijaa sinä-muodossa.
"comment": yksi tai kaksi virkettä: mikä oli oikein ja mitä puuttui.
Vastaa vain JSONina: {"points": n, "comment": "…"}`,
      user: `Kysymys: ${q.q}\nMallivastaus: ${q.text}\n\nOpiskelijan vastaus: ${answer}`,
    }),
  );
  const p = lukuna(j.points);
  // puuttuva pistemäärä ei ole nolla: silloin opiskelija antaa pisteet itse
  if (!Number.isFinite(p)) throw new AiError('Arviota ei saatu luettua');
  return { points: Math.max(0, Math.min(max, Math.round(p * 2) / 2)), comment: String(j.comment ?? '').trim() };
}

/** Models like to put the right answer first; mix the order. */
function shuffleOptions(qs: QuizQ[]): QuizQ[] {
  return qs.map((q) => {
    if (q.kind) return q;
    const idx = q.options.map((_, i) => i).sort(() => Math.random() - 0.5);
    return { ...q, options: idx.map((i) => String(q.options[i])), answer: idx.indexOf(q.answer) };
  });
}

/** A quick explanation for a card the user keeps forgetting. */
export function explainCard(front: string, back: string, context: string, signal?: AbortSignal, onText?: (t: string) => void): Promise<string> {
  return ask({
    signal,
    onText,
    maxTokens: 1500,
    system: `Selität opiskelijalle kertauskortin asian niin, että se jää mieleen. ${LANG}
Vastaa lyhyesti (enintään 90 sanaa): selitä asia toisin sanoin ja anna yksi muistisääntö tai esimerkki. Ei otsikoita.`,
    user: `Kortti: ${front}\nVastaus: ${back}${context ? `\n\nOte materiaalista:\n${context.slice(0, 3000)}` : ''}`,
  });
}

/** Maalattu kohta muistiinpanosta selitettynä selkokielellä. */
export function explainText(text: string, context: string, title: string, signal?: AbortSignal): Promise<string> {
  return ask({
    signal,
    maxTokens: 1500,
    system: `Selität lukiolaiselle kohdan hänen muistiinpanoistaan. ${LANG}
Vastaa lyhyesti (enintään 100 sanaa) ja selkeästi: mitä kohta tarkoittaa, ja yksi esimerkki tai muistisääntö. Ei otsikoita eikä luetteloita.`,
    user: `Muistiinpano: ${title}\n\nSelitettävä kohta:\n${text.slice(0, 1500)}${context ? `\n\nYmpäröivä teksti:\n${context.slice(0, 3000)}` : ''}`,
  });
}

export type Rewrite = 'selkeyta' | 'tiivista' | 'korjaa';
const REWRITE: Record<Rewrite, string> = {
  selkeyta: 'Kirjoita kohta selkeämmin: lyhyet virkkeet, looginen järjestys, vaikeat sanat auki. Säilytä kaikki tiedot ja kaavat. Saat käyttää luetteloa, jos asia on luettelomainen.',
  tiivista: 'Tiivistä kohta muistiinpanoksi: tärkeimmät asiat lyhyinä ranskalaisina viivoina (- alkuun), avainsanat **lihavoituna**. Enintään kolmannes alkuperäisen pituudesta.',
  korjaa: 'Korjaa vain kirjoitus-, kielioppi- ja välimerkkivirheet. Älä muuta sisältöä, sanavalintoja tai rakennetta muuten. Jos virheitä ei ole, palauta teksti sellaisenaan.',

};
/** Maalattu kohta kirjoitettuna uudelleen (selkeämmin, tiivistettynä tai kieli korjattuna). Palauttaa Markdownia. */
export function rewriteText(mode: Rewrite, text: string, title: string, signal?: AbortSignal): Promise<string> {
  return ask({
    signal,
    maxTokens: 4000,
    system: `Muokkaat opiskelijan muistiinpanoa. ${REWRITE[mode]} ${LANG} ${ONLY}
Kaavat $…$-merkkien väliin LaTeXina. Palauta pelkkä teksti Markdownina, ilman johdantoa, otsikkoa tai lainausmerkkejä.`,
    user: `Muistiinpano: ${title}\n\nKohta:\n${text.slice(0, 12000)}`,
  }).then((t) => t.trim().replace(/^```(?:markdown|md)?\n?|\n?```$/g, '').trim());
}

/** Näkeekö valittu palvelu kuvia (Groqin mallit eivät). */
export const canSee = (s = loadAi()) => hasKey(s) && s.provider !== 'groq';

/** Kirjan sivun tai kalvon kuva tekstiksi (Markdown). */
export async function readImage(url: string, signal?: AbortSignal): Promise<string> {
  const out = await ask({
    signal,
    images: [url],
    maxTokens: 8000,
    system: `Luet kuvan oppikirjan sivusta, monisteesta tai luentokalvosta ja kirjoitat sen tekstin sellaisenaan.
- Kirjoita teksti alkuperäisellä kielellä sana sanalta. Älä tiivistä, selitä tai lisää mitään omaa.
- Muotoile Markdownina: otsikot #-merkeillä, luettelot - -merkeillä, taulukot Markdown-taulukkoina, lihavoinnit **näin**.
- Kaavat LaTeXina: $…$ tekstin seassa, $$…$$ omalla rivillään.
- Jos sivulla on palstoja, lue palsta kerrallaan ylhäältä alas. Jätä pois sivunumerot, ylä- ja alatunnisteet.
- Kuvista, kaavioista ja kartoista kirjoita lyhyt kuvaus muodossa [Kuva: …], ja niiden tekstit mukaan.
- Jos kuvassa ei ole luettavaa tekstiä, vastaa pelkästään: (ei tekstiä)
Vastaa vain sivun tekstillä.`,
    user: 'Kirjoita tämän sivun teksti.',
  });
  const t = out.replace(/^```(?:markdown|md)?\s*\n?|\n?```\s*$/g, '').trim();
  return /^\(ei tekstiä\)$/i.test(t) ? '' : t;
}

export async function testConnection(s: AiSettings): Promise<string> {
  const t = await ask({ system: 'Vastaa yhdellä sanalla.', user: 'Sano "toimii".', maxTokens: 400 }, s);
  return t.trim().slice(0, 40);
}

export interface TaskVariant {
  q: string;
  steps: string[];
  ans: string;
}

export interface MapNode { title: string; children?: MapNode[] }

/** Ajatuskartan jäsennys tekstistä: keskussolmu, 3–7 päähaaraa, enintään kolme tasoa, lyhyet tekstit. */
export async function makeMap(title: string, text: string, signal?: AbortSignal): Promise<MapNode> {
  const size = PROVIDERS[loadAi().provider].chunk;
  const src = text.length > size ? text.slice(0, size) : text;
  const j = parseJson<MapNode>(
    await ask({
      signal,
      json: true,
      maxTokens: 4000,
      system: `Teet opiskelijalle ajatuskartan oppikirjan tekstistä tai muistiinpanoista.
${LANG} ${ONLY}

Hyvä ajatuskartta:
- keskellä on aiheen nimi (1–5 sanaa)
- siitä lähtee 3–7 päähaaraa: aiheen tärkeimmät osa-alueet
- päähaaroilla on 2–5 alahaaraa ja niillä tarvittaessa vielä 1–4 alahaaraa (enintään kolme tasoa keskuksen alla)
- jokainen teksti on lyhyt: avainsana tai 2–6 sanan ilmaus, ei kokonaisia virkkeitä
- samaa asiaa ei toisteta eri haaroissa
Vastaa vain JSON-muodossa: {"title":"aihe","children":[{"title":"päähaara","children":[{"title":"alahaara"}]}]}`,
      user: `Aihe: ${title}\n\n${src}`,
    }),
  );
  const clean = (n: MapNode, depth: number): MapNode | null => {
    const t = typeof n?.title === 'string' ? n.title.replace(/\s+/g, ' ').trim() : '';
    if (!t) return null;
    const kids = depth < 3 && Array.isArray(n.children) ? n.children.map((c) => clean(c, depth + 1)).filter((c): c is MapNode => !!c) : [];
    return kids.length ? { title: t, children: kids } : { title: t };
  };
  const root = clean(j, 0);
  if (!root?.children?.length) throw new AiError('Ajatuskarttaa ei saatu tehtyä. Yritä uudelleen.');
  return root;
}
