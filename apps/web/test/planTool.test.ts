import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '@lamp/schema';
import { describeCurrentConfig } from '@/lib/llm/planTool';

describe('describeCurrentConfig', () => {
  it('describes a null config as 없음 without any item names', () => {
    const t = describeCurrentConfig(null);
    expect(t).toBe('현재 설정: 없음(처음 설정입니다. 사용자가 말한 물건만으로 새 설정을 만듭니다.)');
    expect(t).not.toContain('지갑');
  });
  it('serializes a config without calibration', () => {
    const t = describeCurrentConfig(DEFAULT_CONFIG);
    expect(t.startsWith('현재 설정(JSON):')).toBe(true);
    expect(t).not.toContain('calibration');
  });
});
