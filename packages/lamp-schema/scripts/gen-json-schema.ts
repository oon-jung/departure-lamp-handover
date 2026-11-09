import { mkdirSync, writeFileSync } from 'node:fs';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { DEFAULT_CONFIG, LampConfigSchema, LampPlanInputSchema } from '../src/index.js';

const outDir = new URL('../schema/', import.meta.url);
mkdirSync(outDir, { recursive: true });

const write = (name: string, value: unknown) =>
  writeFileSync(new URL(name, outDir), JSON.stringify(value, null, 2) + '\n');

write('lamp-config.schema.json', zodToJsonSchema(LampConfigSchema, 'LampConfig'));
write('lamp-plan-input.schema.json', zodToJsonSchema(LampPlanInputSchema, 'LampPlanInput'));
write('default-config.json', DEFAULT_CONFIG);

// Firmware native tests read the same canonical default config as a fixture.
const fwFixtureDir = new URL('../../../firmware/lamp-esp32/test/fixtures/', import.meta.url);
mkdirSync(fwFixtureDir, { recursive: true });
writeFileSync(new URL('default-config.json', fwFixtureDir), JSON.stringify(DEFAULT_CONFIG, null, 2) + '\n');
