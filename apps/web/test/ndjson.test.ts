// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { LineSplitter, parseLine } from '@/lib/transport/ndjson';

const enc = (s: string) => new TextEncoder().encode(s);

describe('LineSplitter', () => {
  it('joins JSON split across chunk boundaries', () => {
    const s = new LineSplitter();
    expect(s.feed(enc('{"ok":tr'))).toEqual([]);
    expect(s.feed(enc('ue}\n{"a":1}\n{"b"'))).toEqual(['{"ok":true}', '{"a":1}']);
    expect(s.feed(enc(':2}\n'))).toEqual(['{"b":2}']);
  });

  it('strips CR from CRLF', () => {
    expect(new LineSplitter().feed(enc('{"a":1}\r\n'))).toEqual(['{"a":1}']);
  });

  it('handles multibyte chars split across chunks', () => {
    const bytes = enc('{"m":"한"}\n');
    const s = new LineSplitter();
    expect(s.feed(bytes.slice(0, 7))).toEqual([]);
    expect(s.feed(bytes.slice(7))).toEqual(['{"m":"한"}']);
  });

  it('drops lines over 4096 bytes and counts them', () => {
    const s = new LineSplitter();
    expect(s.feed(enc('x'.repeat(4097) + '\n{"a":1}\n'))).toEqual(['{"a":1}']);
    expect(s.droppedLines).toBe(1);
  });

  it('drops an oversized line that spans chunks', () => {
    const s = new LineSplitter();
    expect(s.feed(enc('x'.repeat(3000)))).toEqual([]);
    expect(s.feed(enc('x'.repeat(3000)))).toEqual([]);
    expect(s.feed(enc('x'.repeat(10) + '\n{"a":1}\n'))).toEqual(['{"a":1}']);
    expect(s.droppedLines).toBe(1);
  });

  it('keeps a line of exactly 4096 bytes', () => {
    const line = 'x'.repeat(4096);
    const s = new LineSplitter();
    expect(s.feed(enc(line + '\n'))).toEqual([line]);
    expect(s.droppedLines).toBe(0);
  });
});

describe('parseLine', () => {
  it('parses JSON objects', () => {
    expect(parseLine(' {"ok":true} ')).toEqual({ ok: true });
  });
  it('returns null for non-JSON lines and keeps parsing', () => {
    expect(parseLine('ets Jun  8 2016 00:22:57')).toBeNull();
    expect(parseLine('{broken')).toBeNull();
    expect(parseLine('')).toBeNull();
    expect(parseLine('[1,2]')).toBeNull();
    expect(parseLine('{"evt":"boot"}')).toEqual({ evt: 'boot' });
  });
});
