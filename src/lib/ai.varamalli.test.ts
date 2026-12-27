import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ask, type AiSettings } from './ai';

const s = { provider: 'gemini', keys: { gemini: 'x' }, models: {} } as unknown as AiSettings;
const ok = (t: string, fin = 'stop') =>
  new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: t }, finish_reason: fin }] })}\n\ndata: [DONE]\n\n`, { headers: { 'content-type': 'text/event-stream' } });
let used: string[];
const mock = (f: (n: number, signal: AbortSignal) => Response | Promise<Response>) =>
  vi.stubGlobal('fetch', (_: string, o: RequestInit) => (used.push(JSON.parse(o.body as string).model), f(used.length, o.signal!)));

beforeEach(() => { used = []; vi.useFakeTimers(); });
afterEach(() => { vi.advanceTimersByTime(3 * 3600000); vi.useRealTimers(); vi.unstubAllGlobals(); });

it('jumittunut malli vaihtuu eikä sitä kokeilla heti uudelleen', async () => {
  const start = Date.now();
  mock((n, sig) => n > 1 ? ok('hei') : new Promise((_, rej) => sig.addEventListener('abort', () => rej(new DOMException('', 'AbortError')))));
  const p = ask({ system: '', user: '' }, s);
  await vi.advanceTimersByTimeAsync(26000);
  expect(await p).toBe('hei');
  expect(Date.now() - start).toBeLessThan(30000);
  await ask({ system: '', user: '' }, s);
  expect(used[2]).toBe(used[1]);
  vi.setSystemTime(Date.now() + 3 * 3600000);
});

it('katkennut JSON haetaan toiselta mallilta', async () => {
  vi.setSystemTime(Date.now() + 9 * 3600000);
  mock((n) => (n > 1 ? ok('{"a":1}') : ok('{"a":', 'length')));
  expect(await ask({ system: '', user: '', json: true }, s)).toBe('{"a":1}');
});

it('minuuttirajan yli odotetaan', async () => {
  vi.setSystemTime(Date.now() + 18 * 3600000);
  mock((n) => (n > 3 ? ok('hei') : new Response(JSON.stringify([{ error: { message: 'quota. Please retry in 12.5s.' } }]), { status: 429 })));
  const p = ask({ system: '', user: '' }, s);
  await vi.advanceTimersByTimeAsync(14000);
  expect(await p).toBe('hei');
});
