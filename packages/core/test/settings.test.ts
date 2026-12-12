import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  addCall,
  defaultCodeName,
  DEFAULT_ERROR_RULES,
  effectiveSettings,
  emptyFlow,
  loadApi,
  parseProject,
  requiredSecrets,
  serializeProject,
  suggestAuth,
  validateSettings,
  type ApiModel,
  type ApiSettings,
  type ProjectApi,
} from '../src/index.ts';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const fixture = (path: string) => readFileSync(join(repoRoot, 'fixtures/openapi', path), 'utf8');

function spec(document: Record<string, unknown>): string {
  return JSON.stringify({ openapi: '3.0.3', info: { title: 'Core Bancário', version: '1' }, paths: {}, ...document });
}

describe('nome no código', () => {
  it.each([
    ['API Credit-cards-accounts - Open Finance Brasil', 'credit-cards-accounts'],
    ['API Accounts - Open Finance Brasil', 'accounts'],
    ['Synthetic Security Variants', 'synthetic-security-variants'],
    ['Núcleo de Câmbio', 'nucleo-de-cambio'],
    ['123 Serviços', 'api-123-servicos'],
    ['', 'core'],
  ])('%s → %s', (title, expected) => {
    expect(defaultCodeName(title, 'core')).toBe(expected);
  });
});

describe('sugestão de autenticação', () => {
  const model = (path: string) => loadApi(fixture(path)).model!;

  it('pede um TokenProvider quando a spec exige token de usuário', () => {
    expect(suggestAuth(model('synthetic/schema-features.yaml')).auth).toEqual({ kind: 'none' });
    const accounts = suggestAuth(model('synthetic/security-variants.yaml'));
    expect(accounts.auth).toEqual({ kind: 'apiKey', in: 'header', name: 'X-Api-Key' });
  });

  it('usa o tipo mais comum entre as operações e ignora escopos parametrizados', () => {
    const auth = (security: unknown[], schemes: Record<string, unknown>) =>
      suggestAuth(
        loadApi(
          spec({
            paths: {
              '/a': { get: { operationId: 'a', security, responses: {} } },
              '/b': { get: { operationId: 'b', security, responses: {} } },
              '/c': { get: { operationId: 'c', security: [{ Basic: [] }], responses: {} } },
            },
            components: { securitySchemes: { Basic: { type: 'http', scheme: 'basic' }, ...schemes } },
          }),
        ).model!,
      );
    const cc = { CC: { type: 'oauth2', flows: { clientCredentials: { tokenUrl: 'https://t/token', scopes: { read: '' } } } } };
    expect(auth([{ CC: ['read', 'tenant:tenantId'] }], cc).auth).toEqual({
      kind: 'clientCredentials',
      tokenUrl: 'https://t/token',
      scopes: ['read'],
    });
    const oidc = { Oidc: { type: 'openIdConnect', openIdConnectUrl: 'https://t/.well-known' } };
    const user = auth([{ Basic: [], Oidc: ['openid'] }], oidc);
    expect(user.auth).toEqual({ kind: 'custom' });
    expect(user.reason).toMatch(/TokenProvider/);
  });
});

describe('configurações efetivas', () => {
  const text = spec({
    servers: [{ url: 'https://{env}.banco.test/v1', variables: { env: { default: 'api' } } }, { url: 'https://hml.banco.test/v1' }],
    security: [{ CC: [] }],
    paths: { '/a': { get: { operationId: 'a', responses: {} } } },
    components: { securitySchemes: { CC: { type: 'oauth2', flows: { clientCredentials: { tokenUrl: 'https://t/token', scopes: {} } } } } },
  });
  const api = (settings?: ApiSettings): ProjectApi => ({ id: 'core', fileName: 'core.json', text, ...(settings ? { settings } : {}) });
  const model = loadApi(text).model!;

  it('aplica padrões e sugestões da spec', () => {
    expect(effectiveSettings(api(), model)).toEqual({
      codeName: 'core-bancario',
      baseUrl: 'https://api.banco.test/v1',
      baseUrlSource: 'spec',
      auth: { kind: 'clientCredentials', tokenUrl: 'https://t/token', scopes: [] },
      authSuggested: true,
      authReason: 'A spec usa OAuth2 client credentials.',
      timeoutMs: 10000,
      concurrency: 10,
      projection: 'used-fields',
      validateResponses: false,
      mtls: false,
      errorRules: DEFAULT_ERROR_RULES,
      secrets: ['CORE_BANCARIO_CLIENT_ID', 'CORE_BANCARIO_CLIENT_SECRET'],
    });
  });

  it('respeita o que foi escolhido', () => {
    const effective = effectiveSettings(api({ codeName: 'core', server: 1, auth: { kind: 'propagate' }, timeoutMs: 3000 }), model);
    expect(effective).toMatchObject({
      codeName: 'core',
      baseUrl: 'https://hml.banco.test/v1',
      auth: { kind: 'propagate' },
      authSuggested: false,
      timeoutMs: 3000,
      secrets: [],
    });
    expect(effectiveSettings(api({ baseUrl: 'http://localhost:8081' }), model)).toMatchObject({ baseUrl: 'http://localhost:8081', baseUrlSource: 'custom' });
  });

  it('nomeia os segredos pelo nome no código', () => {
    expect(requiredSecrets('core-bancario', { kind: 'basic' })).toEqual(['CORE_BANCARIO_USERNAME', 'CORE_BANCARIO_PASSWORD']);
    expect(requiredSecrets('x', { kind: 'apiKey', in: 'header', name: 'K' })).toEqual(['X_API_KEY']);
    expect(requiredSecrets('x', { kind: 'bearer' })).toEqual(['X_TOKEN']);
    expect(requiredSecrets('x', { kind: 'custom' })).toEqual([]);
  });
});

describe('validação das configurações', () => {
  const principalText = spec({
    info: { title: 'Principal', version: '1' },
    paths: { '/p': { get: { operationId: 'p', responses: { '200': { description: 'ok' }, '404': { description: 'n' }, '5XX': { description: 'e' } } } } },
  });
  const secondaryText = spec({
    servers: [{ url: 'https://core.test' }],
    security: [{ Key: [] }],
    paths: { '/a': { get: { operationId: 'a', responses: {} } } },
    components: { securitySchemes: { Key: { type: 'apiKey', in: 'header', name: 'X-Key' } } },
  });
  const models = new Map<string, ApiModel>([
    [principalText, loadApi(principalText).model!],
    [secondaryText, loadApi(secondaryText).model!],
    ['sem-servidor', loadApi(spec({ info: { title: 'Outra', version: '1' } })).model!],
  ]);

  function check(settings: ApiSettings, extra: ProjectApi[] = []) {
    const flow = addCall(emptyFlow(), 'core', 'a', { x: 0, y: 0 }).flow;
    return validateSettings(
      {
        apis: [{ id: 'principal', fileName: 'p', text: principalText }, { id: 'core', fileName: 'c', text: secondaryText, settings }, ...extra],
        principalId: 'principal',
        flows: { p: flow },
      },
      (api) => models.get(api.text),
    ).map((d) => `${d.severity}:${d.code}`);
  }

  it('aceita a configuração padrão', () => {
    expect(check({})).toEqual([]);
  });

  it('aponta nome, endereço, autenticação e chamadas inválidos', () => {
    expect(check({ codeName: '9x' })).toEqual(['error:settings-codename-invalid']);
    expect(check({ codeName: 'outra' }, [{ id: 'outra', fileName: 'o', text: 'sem-servidor' }])).toEqual([
      'error:settings-codename-duplicate',
      'error:settings-codename-duplicate',
      'warning:settings-baseurl-missing',
    ]);
    expect(check({ baseUrl: 'core.test' })).toEqual(['error:settings-baseurl-invalid']);
    expect(check({ server: 3 })).toEqual(['error:settings-baseurl-invalid']);
    expect(check({ auth: { kind: 'apiKey', in: 'header', name: ' ' } })).toEqual(['error:settings-auth-invalid']);
    expect(check({ auth: { kind: 'clientCredentials', tokenUrl: '', scopes: [] } })).toEqual(['error:settings-auth-invalid']);
    expect(check({ auth: { kind: 'none' } })).toEqual(['warning:settings-auth-none']);
    expect(check({ timeoutMs: 10, concurrency: 0 })).toEqual(['error:settings-calls-invalid', 'error:settings-calls-invalid']);
  });

  it('confere a tabela de erros contra a spec da principal', () => {
    expect(check({ errorRules: [{ from: '404', to: 404 }, { from: '5XX', to: 503 }] })).toEqual([]);
    // 500 é coberto pelo 5XX que a principal declara.
    expect(check({ errorRules: [{ from: '4xx', to: 500 }, { from: '404', to: 404 }, { from: '404', to: 404 }] })).toEqual([
      'error:settings-error-rule-invalid',
      'error:settings-error-rule-invalid',
    ]);
    expect(check({ errorRules: [{ from: '4XX', to: 422 }] })).toEqual(['warning:settings-error-status-undeclared']);
    expect(check({ errorRules: [{ from: 'timeout', to: 700 }] })).toEqual(['error:settings-error-rule-invalid', 'warning:settings-error-status-undeclared']);
  });
});

describe('configurações no arquivo de projeto', () => {
  it('grava, lê de volta e descarta o que for inválido', () => {
    const settings: ApiSettings = { codeName: 'core', auth: { kind: 'apiKey', in: 'query', name: 'k' }, errorRules: [{ from: '404', to: 404 }] };
    const project = { apis: [{ id: 'core', fileName: 'c', text: 't', settings }], flows: {} };
    const parsed = parseProject(serializeProject(project));
    expect(parsed.ok && parsed.project.apis[0]?.settings).toEqual(settings);

    const messy = parseProject(
      JSON.stringify({
        format: 'scaffbuilder-project',
        formatVersion: 4,
        apis: [{ id: 'x', fileName: 'x', text: 't', settings: { auth: { kind: 'magia' }, timeoutMs: 'muito', mtls: true, errorRules: [{ from: '404' }] } }],
        flows: {},
      }),
    );
    expect(messy.ok && messy.project.apis[0]?.settings).toEqual({ mtls: true, errorRules: [] });
  });
});
