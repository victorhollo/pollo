import { describe, expect, it } from 'vitest';
import { streamPart } from './ai';
import { sample } from './apuri';

describe('suoratoisto', () => {
  it('lukee tekstin, lopun ja virheen', () => {
    expect(streamPart('gemini', 'data: {"choices":[{"delta":{"content":"Hei"}}]}').text).toBe('Hei');
    expect(streamPart('gemini', 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}').end).toBe(true);
    expect(streamPart('groq', 'data: [DONE]').end).toBe(true);
    expect(streamPart('anthropic', 'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"a"}}').text).toBe('a');
    expect(streamPart('anthropic', 'data: {"type":"message_stop"}').end).toBe(true);
    expect(streamPart('anthropic', 'event: ping')).toEqual({});
    expect(streamPart('gemini', 'data: {"error":{"message":"x"}}').error).toBe('x');
  });
});

describe('sample', () => {
  const ps = Array.from({ length: 10 }, (_, i) => ({ text: String(i).repeat(100) }));
  it('pysyy koossa ja järjestyksessä', () => {
    const s = sample(ps, 450);
    expect(s).toHaveLength(4);
    expect(s.map((p) => p.text)).toEqual(s.map((p) => p.text).sort());
  });
  it('antaa aina jotain', () => expect(sample([{ text: 'lyhyt' }], 2)).toHaveLength(1));
});
