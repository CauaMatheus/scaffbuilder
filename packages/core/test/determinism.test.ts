// D3: a mesma entrada produz o mesmo modelo, e o modelo é JSON puro.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { loadApi } from '../src/index.ts';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const specs = [
  'fixtures/openapi/synthetic/schema-features.yaml',
  'fixtures/openapi/synthetic/security-variants.yaml',
  'fixtures/openapi/open-finance-brasil/accounts/2.5.1.yaml',
  'fixtures/openapi/open-finance-brasil/payment-initiation/5.0.0.yaml',
  'fixtures/openapi/open-finance-brasil/automatic-payments/2.2.1.yaml',
].map((path) => join(repoRoot, path));

/** Inverte a ordem das chaves de `components.schemas`, sem mudar o conteúdo. */
function reverseComponentSchemas(text: string): string {
  const document = parse(text) as { components?: { schemas?: Record<string, unknown> } };
  const schemas = document.components?.schemas;
  if (schemas) document.components!.schemas = Object.fromEntries(Object.entries(schemas).reverse());
  return JSON.stringify(document);
}

describe.each(specs.filter((path) => existsSync(path)))('%s', (path) => {
  const text = readFileSync(path, 'utf8');

  it('produz o mesmo modelo em leituras repetidas', () => {
    expect(JSON.stringify(loadApi(text))).toBe(JSON.stringify(loadApi(text)));
  });

  it('não depende da ordem dos schemas em components', () => {
    const original = loadApi(text).model;
    const reordered = loadApi(reverseComponentSchemas(text)).model;
    expect(JSON.stringify(reordered)).toBe(JSON.stringify(original));
  });

  it('é JSON puro, sem campos undefined nem objetos especiais', () => {
    const { model } = loadApi(text);
    expect(JSON.parse(JSON.stringify(model))).toStrictEqual(model);
  });
});
