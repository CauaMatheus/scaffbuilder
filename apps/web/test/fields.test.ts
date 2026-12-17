import { loadApi, type ApiModel, type OperationModel } from '@scaffbuilder/core';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  contextRows,
  requestRows,
  responseRows,
  visibleHandle,
  type FieldRow,
} from '../src/canvas/fields.ts';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const features = loadApi(readFileSync(join(repoRoot, 'fixtures/openapi/synthetic/schema-features.yaml'), 'utf8')).model!;

function op(model: ApiModel, id: string): OperationModel {
  return model.operations.find((o) => o.operationId === id)!;
}

function ids(rows: FieldRow[]): string[] {
  return rows.map((r) => `${'  '.repeat(r.depth)}${r.id}`);
}

describe('field rows', () => {
  it('shows sections and the first level expanded, and the rest collapsed', () => {
    const rows = responseRows(features, op(features, 'listPets'), 'res', []);
    expect(ids(rows)).toEqual([
      'res:section:body',
      '  res:body',
      '    res:body.items',
      '    res:body.page',
      '    res:body.tags',
      '    res:body.extra',
    ]);
    expect(rows.find((r) => r.id === 'res:body.items')).toMatchObject({ typeLabel: 'Pet[]', expandable: true, expanded: false });
    expect(rows.find((r) => r.id === 'res:body.tags')).toMatchObject({ typeLabel: 'map<string>', expandable: false });
  });

  it('expands arrays showing the item fields, and unions showing the variants', () => {
    const rows = responseRows(features, op(features, 'listPets'), 'res', ['body.items', 'body.items[]<Dog>']);
    expect(ids(rows).slice(2, 10)).toEqual([
      '    res:body.items',
      '      res:body.items[]<Cat>',
      '      res:body.items[]<Dog>',
      '        res:body.items[]<Dog>.id',
      '        res:body.items[]<Dog>.kind',
      '        res:body.items[]<Dog>.name',
      '        res:body.items[]<Dog>.birthDate',
      '        res:body.items[]<Dog>.updatedAt',
    ]);
    // Inherited properties (BasePet) come before the own ones (goodBoy, size).
    expect(rows.map((r) => r.label)).toContain('goodBoy');
  });

  it('hides the content of a collapsed section', () => {
    const rows = responseRows(features, op(features, 'listPets'), 'res', ['section:body']);
    expect(ids(rows)).toEqual(['res:section:body']);
  });

  it('lists parameters by location and the JSON request body', () => {
    const rows = requestRows(features, op(features, 'createPet'), 'req', []);
    expect(rows[0]).toMatchObject({ kind: 'section', label: 'Corpo · application/json' });
    expect(rows[1]).toMatchObject({ id: 'req:body', typeLabel: 'Pet', expanded: true });

    const trees = requestRows(features, op(features, 'getTreesTreeId'), 'req', []);
    expect(ids(trees)).toEqual(['req:section:path', '  req:path.treeId']);
  });

  it('shows the headers of the success response', () => {
    const rows = responseRows(features, op(features, 'createPet'), 'res', []);
    expect(rows.find((r) => r.id === 'res:header.Location')).toMatchObject({ typeLabel: 'string', required: false });
  });

  it("warns when the body is in a format v1 doesn't map", () => {
    const model = loadApi(
      JSON.stringify({
        openapi: '3.0.3',
        info: { title: 'X', version: '1' },
        paths: {
          '/x': {
            get: {
              operationId: 'getX',
              responses: { '200': { description: 'ok', content: { 'application/xml': { schema: { type: 'string' } } } } },
            },
          },
        },
      }),
    ).model!;
    const rows = responseRows(model, op(model, 'getX'), 'res', []);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.note).toMatch(/application\/xml/);
  });
});

describe('visible handle', () => {
  const listPets = op(features, 'listPets');

  it('attaches the link to the nearest expanded ancestor', () => {
    const rows = responseRows(features, listPets, 'res', []);
    expect(visibleHandle(rows, 'res:body.items[]<Dog>.goodBoy')).toEqual({ id: 'res:body.items', exact: false });
    expect(visibleHandle(rows, 'res:body.page')).toEqual({ id: 'res:body.page', exact: true });
  });

  it('uses the section when it is collapsed', () => {
    const rows = responseRows(features, listPets, 'res', ['section:body']);
    expect(visibleHandle(rows, 'res:body.page.total')).toEqual({ id: 'res:section:body', exact: false });
  });

  it('does not mix up names with the same prefix', () => {
    const rows = responseRows(features, listPets, 'res', []);
    expect(visibleHandle(rows, 'res:body.pages')).toEqual({ id: 'res:body', exact: false });
  });
});

describe('context', () => {
  it('exposes the URI, date/time and token scope parameters', () => {
    const model = loadApi(
      JSON.stringify({
        openapi: '3.0.3',
        info: { title: 'X', version: '1' },
        paths: { '/x': { get: { operationId: 'getX', security: [{ OAuth: ['consent:consentId', 'accounts'] }], responses: {} } } },
        components: { securitySchemes: { OAuth: { type: 'oauth2', flows: { clientCredentials: { tokenUrl: 'https://t', scopes: { accounts: '' } } } } } },
      }),
    ).model!;
    expect(contextRows(op(model, 'getX')).map((r) => r.id)).toEqual([
      'ctx:request.uri',
      'ctx:now',
      'ctx:token.scope.consentId',
    ]);
  });
});
