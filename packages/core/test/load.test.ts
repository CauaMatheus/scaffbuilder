import { describe, expect, it } from 'vitest';
import {
  classifyMedia,
  loadApi,
  normalizeMediaType,
  type ApiModel,
  type Diagnostic,
  type NamedType,
  type OperationModel,
} from '../src/index.ts';

/** Monta uma spec 3.0.3 mínima a partir de um objeto (JSON também é YAML válido). */
function load(document: Record<string, unknown>) {
  return loadApi(JSON.stringify({ openapi: '3.0.3', info: { title: 'Teste', version: '1.0.0' }, ...document }));
}

function modelOf(document: Record<string, unknown>): ApiModel {
  const { model } = load(document);
  if (!model) throw new Error('modelo ausente');
  return model;
}

function typeNamed(model: ApiModel, name: string): NamedType {
  const type = model.types.find((t) => t.name === name);
  if (!type) throw new Error(`tipo ${name} não encontrado; existentes: ${model.types.map((t) => t.name).join(', ')}`);
  return type;
}

function operation(model: ApiModel, operationId: string): OperationModel {
  const op = model.operations.find((o) => o.operationId === operationId);
  if (!op) throw new Error(`operação ${operationId} não encontrada`);
  return op;
}

function codes(diagnostics: Diagnostic[]): string[] {
  return diagnostics.map((d) => `${d.severity}:${d.code}`);
}

const ok = { '200': { description: 'ok' } };

describe('leitura do documento', () => {
  it('rejeita YAML inválido apontando a linha', () => {
    const result = loadApi('openapi: 3.0.3\ninfo: [sem fechar\n');
    expect(result.model).toBeUndefined();
    expect(result.diagnostics[0]?.code).toBe('yaml-syntax');
    expect(result.diagnostics[0]?.message).toMatch(/linha \d+/);
  });

  it('rejeita documento que não é objeto', () => {
    expect(codes(loadApi('- a\n- b\n').diagnostics)).toEqual(['error:document-not-object']);
  });

  it('interrompe expansão exponencial de aliases', () => {
    const bomb = [
      'a: &a [x, x, x, x, x, x, x, x, x]',
      'b: &b [*a, *a, *a, *a, *a, *a, *a, *a, *a]',
      'c: &c [*b, *b, *b, *b, *b, *b, *b, *b, *b]',
      'd: &d [*c, *c, *c, *c, *c, *c, *c, *c, *c]',
      'e: [*d, *d, *d, *d, *d, *d, *d, *d, *d]',
    ].join('\n');
    const result = loadApi(bomb);
    expect(result.model).toBeUndefined();
    expect(codes(result.diagnostics)).toEqual(['error:yaml-syntax']);
  });

  it.each([
    ['swagger: "2.0"\ninfo: {title: T, version: "1"}', 'version-unsupported', /Swagger 2\.0/],
    ['openapi: 3.1.0\ninfo: {title: T, version: "1"}', 'version-unsupported', /3\.1\.0/],
    ['openapi: 3.0\ninfo: {title: T, version: "1"}', 'version-unsupported', /aspas/],
    ['info: {title: T, version: "1"}', 'version-missing', /openapi/],
  ])('recusa versões que não são 3.0.x: %s', (text, code, message) => {
    const result = loadApi(text);
    expect(result.model).toBeUndefined();
    expect(result.diagnostics.map((d) => d.code)).toEqual([code]);
    expect(result.diagnostics[0]?.message).toMatch(message);
  });

  it('converte versões numéricas de info para texto', () => {
    const { model } = loadApi('openapi: 3.0.1\ninfo: {title: T, version: 2.5}\npaths: {}');
    expect(model?.info.version).toBe('2.5');
  });
});

describe('referências', () => {
  it('não segue referências externas e continua montando o modelo', () => {
    const result = load({
      paths: {},
      components: { schemas: { A: { type: 'object', properties: { b: { $ref: 'outro.yaml#/B' } } } } },
    });
    expect(codes(result.diagnostics)).toEqual(['error:ref-external']);
    const a = typeNamed(result.model!, 'A');
    expect(a.kind === 'object' && a.properties[0]?.type).toEqual({ kind: 'any' });
  });

  it('aponta referências que não existem', () => {
    const result = load({ paths: {}, components: { schemas: { A: { $ref: '#/components/schemas/Nada' } } } });
    expect(codes(result.diagnostics)).toEqual(['error:ref-not-found']);
  });

  it('detecta ciclos de $ref sem objeto no meio', () => {
    const result = load({
      paths: {},
      components: { schemas: { A: { $ref: '#/components/schemas/B' }, B: { $ref: '#/components/schemas/A' } } },
    });
    expect(result.diagnostics.map((d) => d.code)).toContain('ref-cycle');
  });

  it('aceita schemas recursivos através de objetos', () => {
    const result = load({
      paths: {},
      components: {
        schemas: {
          Node: {
            type: 'object',
            properties: { children: { type: 'array', items: { $ref: '#/components/schemas/Node' } } },
          },
        },
      },
    });
    expect(result.diagnostics).toEqual([]);
    const node = typeNamed(result.model!, 'Node');
    expect(node.kind === 'object' && node.properties[0]?.type).toEqual({
      kind: 'array',
      items: { kind: 'named', name: 'Node' },
    });
  });

  it('dá um só nome a um schema inline compartilhado, a partir do componente onde ele está', () => {
    const model = modelOf({
      paths: {
        '/a': { get: { operationId: 'getA', responses: { default: { $ref: '#/components/responses/Erro' } } } },
        '/b': { get: { operationId: 'getB', responses: { default: { $ref: '#/components/responses/Erro' } } } },
      },
      components: {
        responses: {
          Erro: {
            description: 'erro',
            content: { 'application/json': { schema: { type: 'object', properties: { code: { type: 'string' } } } } },
          },
        },
      },
    });
    expect(model.types.map((t) => t.name)).toEqual(['ErroBody']);
    expect(operation(model, 'getB').responses[0]?.contents[0]?.type).toEqual({ kind: 'named', name: 'ErroBody' });
  });
});

describe('tipos', () => {
  it('trata componentes primitivos como transparentes, preservando extensões', () => {
    const model = modelOf({
      paths: {},
      components: {
        schemas: {
          Money: { type: 'string', pattern: '^\\d+\\.\\d{2}$', 'x-cds-type': 'AmountString' },
          Price: { type: 'object', properties: { amount: { $ref: '#/components/schemas/Money' } } },
        },
      },
    });
    expect(model.types.map((t) => t.name)).toEqual(['Price']);
    const price = typeNamed(model, 'Price');
    expect(price.kind === 'object' && price.properties[0]?.type).toEqual({
      kind: 'primitive',
      type: 'string',
      constraints: { pattern: '^\\d+\\.\\d{2}$' },
      extensions: { 'x-cds-type': 'AmountString' },
    });
  });

  it('trata allOf de um $ref com descrição como alias', () => {
    const model = modelOf({
      paths: {},
      components: {
        schemas: {
          Base: { type: 'object', properties: { id: { type: 'string' } } },
          Alias: { allOf: [{ $ref: '#/components/schemas/Base' }, { type: 'object', description: 'só descreve' }] },
          Holder: { type: 'object', properties: { a: { $ref: '#/components/schemas/Alias' } } },
        },
      },
    });
    expect(model.types.map((t) => t.name)).toEqual(['Base', 'Holder']);
    const holder = typeNamed(model, 'Holder');
    expect(holder.kind === 'object' && holder.properties[0]?.type).toEqual({ kind: 'named', name: 'Base' });
  });

  it('trata allOf com propriedades próprias como herança', () => {
    const model = modelOf({
      paths: {},
      components: {
        schemas: {
          Base: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } },
          Child: {
            allOf: [
              { $ref: '#/components/schemas/Base' },
              { type: 'object', required: ['extra'], properties: { extra: { type: 'integer', format: 'int32' } } },
            ],
          },
        },
      },
    });
    expect(typeNamed(model, 'Child')).toMatchObject({
      kind: 'object',
      parents: ['Base'],
      properties: [{ name: 'extra', required: true, type: { kind: 'primitive', type: 'integer', format: 'int32' } }],
    });
  });

  it('monta uniões com discriminator', () => {
    const model = modelOf({
      paths: {},
      components: {
        schemas: {
          Cat: { type: 'object', properties: { kind: { type: 'string' } } },
          Dog: { type: 'object', properties: { kind: { type: 'string' } } },
          Pet: {
            oneOf: [{ $ref: '#/components/schemas/Cat' }, { $ref: '#/components/schemas/Dog' }],
            discriminator: { propertyName: 'kind', mapping: { cat: '#/components/schemas/Cat' } },
          },
        },
      },
    });
    expect(typeNamed(model, 'Pet')).toMatchObject({
      kind: 'union',
      mode: 'oneOf',
      variants: [
        { kind: 'named', name: 'Cat' },
        { kind: 'named', name: 'Dog' },
      ],
      discriminator: { propertyName: 'kind', mapping: { cat: '#/components/schemas/Cat' } },
    });
  });

  it('dá nome a variantes inline de uma união', () => {
    const model = modelOf({
      paths: {},
      components: {
        schemas: {
          Reason: {
            oneOf: [
              { type: 'object', properties: { rejected: { type: 'string' } } },
              { type: 'object', properties: { revoked: { type: 'string' } } },
            ],
          },
        },
      },
    });
    expect(model.types.map((t) => t.name)).toEqual(['Reason', 'ReasonVariant1', 'ReasonVariant2']);
  });

  it('monta enums inline com nome derivado do dono e infere o tipo base', () => {
    const model = modelOf({
      paths: {},
      components: {
        schemas: {
          Account: {
            type: 'object',
            properties: {
              status: { type: 'string', enum: ['ACTIVE', 'CLOSED'] },
              level: { enum: [1, 2, 3] },
              flag: { enum: ['A', null] },
            },
          },
        },
      },
    });
    expect(typeNamed(model, 'AccountStatus')).toMatchObject({ kind: 'enum', base: 'string', values: ['ACTIVE', 'CLOSED'] });
    expect(typeNamed(model, 'AccountLevel')).toMatchObject({ kind: 'enum', base: 'integer', values: [1, 2, 3] });
    const account = typeNamed(model, 'Account');
    expect(account.kind === 'object' && account.properties[2]?.type).toEqual({
      kind: 'named',
      name: 'AccountFlag',
      nullable: true,
    });
  });

  it('distingue mapas, objetos fechados e objetos livres', () => {
    const model = modelOf({
      paths: {},
      components: {
        schemas: {
          Holder: {
            type: 'object',
            properties: {
              labels: { type: 'object', additionalProperties: { type: 'string' } },
              free: { type: 'object' },
              closed: { type: 'object', additionalProperties: false, properties: { a: { type: 'string' } } },
              typed: {
                type: 'object',
                properties: { a: { type: 'string' } },
                additionalProperties: { type: 'integer' },
              },
            },
          },
        },
      },
    });
    const holder = typeNamed(model, 'Holder');
    if (holder.kind !== 'object') throw new Error('Holder deveria ser objeto');
    expect(holder.properties.map((p) => p.type)).toEqual([
      { kind: 'map', values: { kind: 'primitive', type: 'string' } },
      { kind: 'map', values: { kind: 'any' } },
      { kind: 'named', name: 'HolderClosed' },
      { kind: 'named', name: 'HolderTyped' },
    ]);
    expect(typeNamed(model, 'HolderClosed')).toMatchObject({ additionalProperties: { kind: 'forbidden' } });
    expect(typeNamed(model, 'HolderTyped')).toMatchObject({
      additionalProperties: { kind: 'typed', type: { kind: 'primitive', type: 'integer' } },
    });
  });

  it('ajusta nomes de componente inválidos e guarda o original', () => {
    const result = load({
      paths: {},
      components: {
        schemas: {
          'Level-Code': { type: 'object', properties: { a: { type: 'string' } } },
          '422Error': { type: 'object', properties: { b: { type: 'string' } } },
        },
      },
    });
    expect(result.model!.types.map((t) => [t.name, t.originalName])).toEqual([
      ['LevelCode', 'Level-Code'],
      ['T422Error', '422Error'],
    ]);
    expect(codes(result.diagnostics)).toEqual(['info:type-name-adjusted', 'info:type-name-adjusted']);
  });

  it('não deixa um nome sintético tomar o nome de um componente', () => {
    const model = modelOf({
      paths: {
        '/a': {
          get: {
            operationId: 'getA',
            responses: {
              '200': {
                description: 'ok',
                content: { 'application/json': { schema: { type: 'object', properties: { x: { type: 'string' } } } } },
              },
            },
          },
        },
      },
      components: { schemas: { GetAResponse200: { type: 'object', properties: { y: { type: 'string' } } } } },
    });
    expect(model.types.map((t) => [t.name, t.synthetic])).toEqual([
      ['GetAResponse200', false],
      ['GetAResponse2002', true],
    ]);
  });

  it('marca nullable e avisa sobre not e tipos desconhecidos', () => {
    const result = load({
      paths: {},
      components: {
        schemas: {
          Holder: {
            type: 'object',
            properties: {
              a: { type: 'string', nullable: true },
              b: { not: { type: 'string' } },
              c: { type: 'date' },
            },
          },
        },
      },
    });
    const holder = typeNamed(result.model!, 'Holder');
    expect(holder.kind === 'object' && holder.properties.map((p) => p.type)).toEqual([
      { kind: 'primitive', type: 'string', nullable: true },
      { kind: 'any' },
      { kind: 'any' },
    ]);
    expect(codes(result.diagnostics)).toEqual(['warning:schema-not-unsupported', 'warning:schema-type-unknown']);
  });
});

describe('operações', () => {
  it('junta parâmetros do path e da operação, com a operação sobrescrevendo', () => {
    const model = modelOf({
      paths: {
        '/items/{id}': {
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'X-Trace', in: 'header', schema: { type: 'string' } },
          ],
          get: {
            operationId: 'getItem',
            parameters: [
              { name: 'x-trace', in: 'header', required: true, schema: { type: 'string', format: 'uuid' } },
              { name: 'expand', in: 'query', schema: { type: 'boolean' } },
            ],
            responses: ok,
          },
        },
      },
    });
    expect(operation(model, 'getItem').parameters.map((p) => [p.in, p.name, p.required])).toEqual([
      ['path', 'id', true],
      ['header', 'x-trace', true],
      ['query', 'expand', false],
    ]);
  });

  it('ignora headers reservados declarados como parâmetro', () => {
    const result = load({
      paths: {
        '/a': {
          get: {
            operationId: 'getA',
            parameters: [
              { name: 'Authorization', in: 'header', required: true, schema: { type: 'string' } },
              { name: 'Accept', in: 'header', schema: { type: 'string' } },
            ],
            responses: ok,
          },
        },
      },
    });
    expect(operation(result.model!, 'getA').parameters).toEqual([]);
    expect(codes(result.diagnostics)).toEqual(['info:parameter-header-reserved', 'info:parameter-header-reserved']);
  });

  it('valida parâmetros de path contra o template', () => {
    const result = load({
      paths: {
        '/a/{id}/{other}': {
          get: {
            operationId: 'getA',
            parameters: [
              { name: 'id', in: 'path', schema: { type: 'string' } },
              { name: 'ghost', in: 'path', required: true, schema: { type: 'string' } },
            ],
            responses: ok,
          },
        },
      },
    });
    expect(codes(result.diagnostics)).toEqual([
      'warning:path-parameter-not-required',
      'error:path-parameter-undeclared',
      'warning:path-parameter-not-in-path',
    ]);
    expect(operation(result.model!, 'getA').parameters.map((p) => [p.name, p.required])).toEqual([
      ['id', true],
      ['ghost', true],
      ['other', true],
    ]);
  });

  it('gera operationId ausente e renomeia repetidos', () => {
    const result = load({
      paths: {
        '/users/{userId}/orders': {
          parameters: [{ name: 'userId', in: 'path', required: true, schema: { type: 'string' } }],
          get: { responses: ok },
        },
        '/a': { get: { operationId: 'same', responses: ok } },
        '/b': { get: { operationId: 'same', responses: ok } },
      },
    });
    expect(result.model!.operations.map((o) => o.operationId)).toEqual(['getUsersUserIdOrders', 'same', 'same2']);
    expect(codes(result.diagnostics)).toEqual(['warning:operation-id-missing', 'error:operation-id-duplicate']);
  });

  it('dá nomes a corpos e respostas inline a partir da operação ou do componente', () => {
    const inline = { type: 'object', properties: { v: { type: 'string' } } };
    const model = modelOf({
      paths: {
        '/a': {
          post: {
            operationId: 'createA',
            requestBody: { $ref: '#/components/requestBodies/NewA' },
            responses: {
              '2XX': { description: 'ok', content: { 'application/json': { schema: inline } } },
              '400': { description: 'erro', content: { 'application/json': { schema: inline } } },
            },
          },
        },
      },
      components: {
        requestBodies: { NewA: { required: true, content: { 'application/json': { schema: inline } } } },
      },
    });
    expect(model.types.map((t) => t.name)).toEqual(['CreateAResponse2XX', 'CreateAResponse400', 'NewABody']);
    expect(operation(model, 'createA').requestBody?.required).toBe(true);
  });

  it('normaliza e classifica media types', () => {
    expect(normalizeMediaType('Application/JSON; charset=utf-8')).toEqual({ mediaType: 'application/json', kind: 'json' });
    expect(
      [
        'application/problem+json',
        'application/jwt',
        'application/xml',
        'application/x-www-form-urlencoded',
        'multipart/form-data',
        'text/plain',
        'image/png',
        'application/vnd.custom',
      ].map(classifyMedia),
    ).toEqual(['json', 'jwt', 'xml', 'form', 'multipart', 'text', 'binary', 'other']);
  });
});

describe('segurança', () => {
  const schemes = {
    Key: { type: 'apiKey', in: 'header', name: 'X-Key' },
    Bearer: { type: 'http', scheme: 'Bearer' },
    OAuth: {
      type: 'oauth2',
      flows: {
        clientCredentials: { tokenUrl: 'https://t', scopes: { 'reports:write': 'escrita', openId: 'grafia errada' } },
      },
    },
  };

  it('distingue segurança da operação, global e ausente', () => {
    const withGlobal = modelOf({
      security: [{ Key: [] }],
      paths: {
        '/a': { get: { operationId: 'a', responses: ok } },
        '/b': { get: { operationId: 'b', security: [], responses: ok } },
      },
      components: { securitySchemes: schemes },
    });
    expect(operation(withGlobal, 'a')).toMatchObject({ securitySource: 'global', security: [{ schemes: [{ scheme: 'Key' }] }] });
    expect(operation(withGlobal, 'b')).toMatchObject({ securitySource: 'operation', security: [] });

    const without = modelOf({ paths: { '/a': { get: { operationId: 'a', responses: ok } } } });
    expect(operation(without, 'a')).toMatchObject({ securitySource: 'none', security: [] });
  });

  it('representa alternativas (OU) de esquemas combinados (E)', () => {
    const model = modelOf({
      paths: { '/a': { get: { operationId: 'a', security: [{ Bearer: [] }, { Key: [], OAuth: [] }, {}], responses: ok } } },
      components: { securitySchemes: schemes },
    });
    expect(operation(model, 'a').security.map((r) => r.schemes.map((s) => s.scheme))).toEqual([
      ['Bearer'],
      ['Key', 'OAuth'],
      [],
    ]);
    expect(model.securitySchemes.find((s) => s.name === 'Bearer')).toMatchObject({ type: 'http', scheme: 'bearer' });
  });

  it('separa escopos parametrizados dos declarados com dois-pontos', () => {
    const result = load({
      paths: {
        '/a': {
          get: { operationId: 'a', security: [{ OAuth: ['reports:write', 'consent:consentId', 'openId'] }], responses: ok },
        },
      },
      components: { securitySchemes: schemes },
    });
    expect(operation(result.model!, 'a').security[0]?.schemes[0]?.scopes).toEqual([
      { raw: 'reports:write', base: 'reports:write' },
      { raw: 'consent:consentId', base: 'consent', parameter: 'consentId' },
      { raw: 'openId', base: 'openId' },
    ]);
    // `openId` está declarado no esquema, mas o OpenID Connect só conhece `openid`.
    expect(codes(result.diagnostics)).toEqual(['warning:scope-case-mismatch']);
  });

  it('aponta esquemas desconhecidos e inválidos', () => {
    const result = load({
      paths: { '/a': { get: { operationId: 'a', security: [{ Nada: [] }], responses: ok } } },
      components: { securitySchemes: { Mtls: { type: 'mutualTLS' }, Broken: { type: 'apiKey' } } },
    });
    expect(codes(result.diagnostics)).toEqual([
      'error:security-scheme-invalid',
      'error:security-scheme-invalid',
      'error:security-scheme-unknown',
    ]);
  });
});

describe('documentação (D47)', () => {
  it('guarda contato, licença, termos e exemplos', () => {
    const { model } = loadApi(
      JSON.stringify({
        openapi: '3.0.3',
        info: {
          title: 'Teste',
          version: '1.0.0',
          termsOfService: 'https://exemplo.test/termos',
          contact: { name: 'Time', email: 'time@exemplo.test' },
          license: { name: 'Apache 2.0', url: 'https://www.apache.org/licenses/LICENSE-2.0' },
        },
        paths: {
          '/a': {
            get: {
              operationId: 'a',
              parameters: [{ name: 'q', in: 'query', example: 'x', schema: { type: 'string', example: 'y' } }],
              responses: { '200': { description: 'ok', content: { 'application/json': { schema: { $ref: '#/components/schemas/A' } } } } },
            },
          },
        },
        components: {
          schemas: {
            A: { type: 'object', example: { n: 1 }, properties: { n: { type: 'integer', example: 1 }, l: { type: 'array', items: { type: 'string' }, example: ['a'] } } },
          },
        },
      }),
    );
    expect(model!.info).toEqual({
      title: 'Teste',
      version: '1.0.0',
      termsOfService: 'https://exemplo.test/termos',
      contact: { name: 'Time', email: 'time@exemplo.test' },
      license: { name: 'Apache 2.0', url: 'https://www.apache.org/licenses/LICENSE-2.0' },
    });
    const parameter = operation(model!, 'a').parameters[0]!;
    expect(parameter.example).toBe('x');
    expect(parameter.type).toMatchObject({ kind: 'primitive', example: 'y' });
    const type = typeNamed(model!, 'A');
    expect(type.example).toEqual({ n: 1 });
    expect(type.kind === 'object' && type.properties.map((p) => p.type.example)).toEqual([1, ['a']]);
  });

  it('guarda o nome do componente de parâmetros, corpos, respostas e headers usados por $ref', () => {
    const model = modelOf({
      paths: {
        '/a': {
          post: {
            operationId: 'a',
            parameters: [{ $ref: '#/components/parameters/Id' }, { name: 'q', in: 'query', schema: { type: 'string' } }],
            requestBody: { $ref: '#/components/requestBodies/Corpo' },
            responses: { '200': { $ref: '#/components/responses/Ok' }, '400': { description: 'erro' } },
          },
        },
      },
      components: {
        parameters: { Id: { name: 'x-id', in: 'header', required: true, schema: { type: 'string' } } },
        requestBodies: { Corpo: { content: { 'application/json': { schema: { type: 'object', properties: { a: { type: 'string' } } } } } } },
        headers: { Correlacao: { schema: { type: 'string' } } },
        responses: { Ok: { description: 'ok', headers: { 'x-id': { $ref: '#/components/headers/Correlacao' } } } },
      },
    });
    const op = operation(model, 'a');
    expect(op.parameters.map((p) => p.component)).toEqual(['Id', undefined]);
    expect(op.requestBody?.component).toBe('Corpo');
    expect(op.responses.map((r) => r.component)).toEqual(['Ok', undefined]);
    expect(op.responses[0]?.headers[0]?.component).toBe('Correlacao');
  });
});
