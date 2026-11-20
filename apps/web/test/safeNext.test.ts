import { describe, expect, it } from 'vitest';
import { safeNext } from '@/lib/auth/safeNext';

const O = 'https://lamp.example';

describe('safeNext', () => {
  it('keeps same-origin relative paths', () => {
    expect(safeNext('/apply', O)).toBe('/apply');
    expect(safeNext('/customize/items?x=1#a', O)).toBe('/customize/items?x=1#a');
  });
  it('falls back for missing, absolute, protocol-relative, backslash and control-char values', () => {
    for (const bad of [
      null,
      '',
      'apply',
      'https://evil.example',
      '//evil.example',
      '/\\evil.example',
      '/\n/evil.example',
      '/\t/evil.example',
      '/\r/evil.example',
      '/ x',
      '/a/..//evil.example',
      '/%2e//evil.example',
      '/%2F%2Fevil.example',
      '/..//evil.example',
    ]) {
      expect(safeNext(bad, O)).toBe('/apply');
    }
  });
});
