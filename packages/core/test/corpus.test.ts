// Snapshot do modelo de cada spec real (Open Finance) e sintética. Uma mudança no parser que
// altere o modelo aparece como diff nesses arquivos e precisa ser revisada.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadApi } from '../src/index.ts';
import { summarize } from './summary.ts';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const ofbDir = join(repoRoot, 'fixtures/openapi/open-finance-brasil');
const syntheticDir = join(repoRoot, 'fixtures/openapi/synthetic');

const manifest = JSON.parse(readFileSync(join(ofbDir, 'manifest.json'), 'utf8')) as { specs: Array<{ file: string }> };
const missing = manifest.specs.filter((spec) => !existsSync(join(ofbDir, spec.file)));

if (missing.length > 0) {
  const message = `${missing.length} specs do Open Finance não foram baixadas; rode \`pnpm fixtures\`.`;
  if (process.env.CI) throw new Error(message);
  console.warn(`${message} Os testes do corpus foram pulados.`);
}

async function expectSnapshot(file: string, snapshot: string): Promise<void> {
  const result = loadApi(readFileSync(file, 'utf8'));
  expect(result.model, 'o modelo deveria ter sido montado').toBeDefined();
  expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  await expect(summarize(result.model, result.diagnostics)).toMatchFileSnapshot(snapshot);
}

describe.skipIf(missing.length > 0)('corpus do Open Finance Brasil', () => {
  for (const spec of manifest.specs) {
    it(spec.file, async () => {
      await expectSnapshot(
        join(ofbDir, spec.file),
        `__snapshots__/open-finance-brasil/${spec.file.replace(/\.yaml$/, '.txt')}`,
      );
    });
  }
});

describe('specs sintéticas', () => {
  for (const file of readdirSync(syntheticDir).filter((f) => f.endsWith('.yaml')).sort()) {
    it(file, async () => {
      await expectSnapshot(join(syntheticDir, file), `__snapshots__/synthetic/${file.replace(/\.yaml$/, '.txt')}`);
    });
  }
});
