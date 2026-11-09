import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { DEFAULT_CONFIG, LampConfigSchema, LampPlanInputSchema } from '../src/index.js';

const read = (name: string) =>
  JSON.parse(readFileSync(new URL(`../schema/${name}`, import.meta.url), 'utf8'));

describe('generated JSON files are fresh (run `pnpm gen`)', () => {
  it('lamp-config.schema.json', () =>
    expect(read('lamp-config.schema.json')).toEqual(
      JSON.parse(JSON.stringify(zodToJsonSchema(LampConfigSchema, 'LampConfig'))),
    ));
  it('lamp-plan-input.schema.json', () =>
    expect(read('lamp-plan-input.schema.json')).toEqual(
      JSON.parse(JSON.stringify(zodToJsonSchema(LampPlanInputSchema, 'LampPlanInput'))),
    ));
  it('default-config.json', () => expect(read('default-config.json')).toEqual(DEFAULT_CONFIG));
  it('firmware fixture default-config.json', () =>
    expect(
      JSON.parse(
        readFileSync(
          new URL('../../../firmware/lamp-esp32/test/fixtures/default-config.json', import.meta.url),
          'utf8',
        ),
      ),
    ).toEqual(DEFAULT_CONFIG));
});
