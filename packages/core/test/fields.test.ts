import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  childrenOf,
  contextFields,
  fieldRoots,
  isAncestorPath,
  loadApi,
  resolveField,
  splitFieldId,
  type ApiModel,
  type OperationModel,
} from '../src/index.ts';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const features = loadApi(readFileSync(join(repoRoot, 'fixtures/openapi/synthetic/schema-features.yaml'), 'utf8')).model!;

function op(model: ApiModel, id: string): OperationModel {
  return model.operations.find((o) => o.operationId === id)!;
}

describe('endereçamento de campos', () => {
  it('reconhece ancestrais só em fronteiras de caminho', () => {
    expect(isAncestorPath('body.data', 'body.data[].id')).toBe(true);
    expect(isAncestorPath('body.data', 'body.data.id')).toBe(true);
    expect(isAncestorPath('body.tags', 'body.tags{}')).toBe(true);
    expect(isAncestorPath('body.pet', 'body.pet<Cat>.lives')).toBe(true);
    expect(isAncestorPath('body.data', 'body.dataset')).toBe(false);
    expect(isAncestorPath('body.data', 'body.data')).toBe(false);
    expect(splitFieldId('res:body.a')).toEqual({ side: 'res', path: 'body.a' });
  });

  it('lista os campos de primeiro nível de cada lado', () => {
    expect(fieldRoots(op(features, 'listPets'), 'req').map((f) => [f.path, f.required])).toEqual([['query.kind', false]]);
    expect(fieldRoots(op(features, 'createPet'), 'req').map((f) => [f.path, f.required])).toEqual([['body', true]]);
    expect(fieldRoots(op(features, 'createPet'), 'res').map((f) => [f.path, f.required])).toEqual([
      ['body', true],
      ['header.Location', false],
    ]);
  });

  it('abre arrays pelos campos do item, uniões pelas variantes e objetos com herança', () => {
    const items = { kind: 'array' as const, items: { kind: 'named' as const, name: 'Pet' } };
    expect(childrenOf(features, items, 'body.items').map((c) => c.path)).toEqual(['body.items[]<Cat>', 'body.items[]<Dog>']);
    expect(childrenOf(features, { kind: 'named', name: 'Dog' }, 'x').map((c) => `${c.label}${c.required ? '!' : ''}`)).toEqual([
      'id!',
      'kind!',
      'name',
      'birthDate',
      'updatedAt',
      'goodBoy!',
      'size',
    ]);
    expect(childrenOf(features, { kind: 'primitive', type: 'string' }, 'x')).toEqual([]);
    // Numa lista de valores simples, o próprio item é o campo.
    expect(childrenOf(features, { kind: 'array', items: { kind: 'primitive', type: 'string' } }, 'body.ids')).toEqual([
      { label: 'item', path: 'body.ids[]', type: { kind: 'primitive', type: 'string' }, required: true },
    ]);
  });

  it('resolve campos profundos e recusa os que não existem', () => {
    const listPets = op(features, 'listPets');
    expect(resolveField(features, listPets, 'res:body.items[]<Dog>.goodBoy')).toMatchObject({
      type: { kind: 'primitive', type: 'boolean' },
      required: true,
    });
    expect(resolveField(features, listPets, 'res:body.page.total')?.type).toMatchObject({ type: 'integer', format: 'int64' });
    expect(resolveField(features, listPets, 'req:query.kind')?.type).toEqual({ kind: 'named', name: 'ListPetsKind' });
    expect(resolveField(features, listPets, 'res:body.nada')).toBeUndefined();
    expect(resolveField(features, listPets, 'res:body.items[]<Bird>.wings')).toBeUndefined();
    expect(resolveField(features, listPets, 'req:query.kindX')).toBeUndefined();
    expect(resolveField(features, listPets, 'xyz:body')).toBeUndefined();
  });

  it('expõe no Contexto a URI, a data/hora e os parâmetros de escopo do token', () => {
    const model = loadApi(
      JSON.stringify({
        openapi: '3.0.3',
        info: { title: 'X', version: '1' },
        paths: { '/x': { get: { operationId: 'getX', security: [{ O: ['consent:consentId', 'accounts'] }], responses: {} } } },
        components: { securitySchemes: { O: { type: 'oauth2', flows: { clientCredentials: { tokenUrl: 'https://t', scopes: { accounts: '' } } } } } },
      }),
    ).model!;
    const getX = op(model, 'getX');
    expect(contextFields(getX).map((f) => f.path)).toEqual(['request.uri', 'now', 'token.scope.consentId']);
    expect(resolveField(model, getX, 'ctx:token.scope.consentId')?.type).toEqual({ kind: 'primitive', type: 'string' });
  });
});
