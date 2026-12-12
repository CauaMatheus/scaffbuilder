import { loadApi, type ApiModel, type OperationModel } from '@scaffbuilder/core';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  contextRows,
  fieldType,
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

describe('linhas de campos', () => {
  it('mostra seções e o primeiro nível aberto, e o resto fechado', () => {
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

  it('abre arrays mostrando os campos do item, e uniões mostrando as variantes', () => {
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
    // Propriedades herdadas (BasePet) vêm antes das próprias (goodBoy, size).
    expect(rows.map((r) => r.label)).toContain('goodBoy');
  });

  it('esconde o conteúdo de uma seção fechada', () => {
    const rows = responseRows(features, op(features, 'listPets'), 'res', ['section:body']);
    expect(ids(rows)).toEqual(['res:section:body']);
  });

  it('lista parâmetros por local e o corpo JSON da requisição', () => {
    const rows = requestRows(features, op(features, 'createPet'), 'req', []);
    expect(rows[0]).toMatchObject({ kind: 'section', label: 'Corpo · application/json' });
    expect(rows[1]).toMatchObject({ id: 'req:body', typeLabel: 'Pet', expanded: true });

    const trees = requestRows(features, op(features, 'getTreesTreeId'), 'req', []);
    expect(ids(trees)).toEqual(['req:section:path', '  req:path.treeId']);
  });

  it('mostra headers da resposta de sucesso', () => {
    const rows = responseRows(features, op(features, 'createPet'), 'res', []);
    expect(rows.find((r) => r.id === 'res:header.Location')).toMatchObject({ typeLabel: 'string', required: false });
  });

  it('avisa quando o corpo está num formato que a v1 não mapeia', () => {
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

describe('tipo de um campo', () => {
  const listPets = op(features, 'listPets');

  it('resolve campos fechados no canvas', () => {
    expect(fieldType(features, listPets, 'res:body.items[]<Dog>.goodBoy')).toEqual({ kind: 'primitive', type: 'boolean' });
    expect(fieldType(features, listPets, 'res:body.page.total')).toMatchObject({ type: 'integer', format: 'int64' });
    expect(fieldType(features, listPets, 'req:query.kind')).toEqual({ kind: 'named', name: 'ListPetsKind' });
  });

  it('devolve undefined para campos que não existem', () => {
    expect(fieldType(features, listPets, 'res:body.nada')).toBeUndefined();
    expect(fieldType(features, listPets, 'res:body.items[]<Bird>.wings')).toBeUndefined();
    expect(fieldType(features, listPets, 'req:query.kindX')).toBeUndefined();
  });
});

describe('alça visível', () => {
  const listPets = op(features, 'listPets');

  it('prende a ligação ao ancestral aberto mais próximo', () => {
    const rows = responseRows(features, listPets, 'res', []);
    expect(visibleHandle(rows, 'res:body.items[]<Dog>.goodBoy')).toEqual({ id: 'res:body.items', exact: false });
    expect(visibleHandle(rows, 'res:body.page')).toEqual({ id: 'res:body.page', exact: true });
  });

  it('usa a seção quando ela está fechada', () => {
    const rows = responseRows(features, listPets, 'res', ['section:body']);
    expect(visibleHandle(rows, 'res:body.page.total')).toEqual({ id: 'res:section:body', exact: false });
  });

  it('não confunde nomes com o mesmo começo', () => {
    const rows = responseRows(features, listPets, 'res', []);
    expect(visibleHandle(rows, 'res:body.pages')).toEqual({ id: 'res:body', exact: false });
  });
});

describe('contexto', () => {
  it('expõe URI, data/hora e parâmetros de escopo do token', () => {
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
