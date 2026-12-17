// Settings of each secondary API: what the spec does not say and generation needs to know.
//
// - Code name (D22): `client/<name>` package and prefix for classes that collide.
// - Address: one of the spec's `servers` or a custom URL.
// - Authentication (D14): chosen here, because the spec does not say whether the generated service
//   should use client credentials, forward the received token etc. The spec is only a suggestion.
// - Calls: timeout and fan-out concurrency limit (D9).
// - DTOs: projection (D31) and response validation (D36).
// - Error translation (D23): secondary API status → main API status.
//
// Secrets (passwords, keys, client secret) never stay in the project: generation reads environment
// variables, whose names come from the code name.

import type { Severity } from './diagnostics.ts';
import type { ApiModel, SecuritySchemeModel } from './model.ts';
import { slugifyText } from './text.ts';
import type { Flow, ProjectApi } from './project.ts';

export type ApiAuth =
  | { kind: 'none' }
  | { kind: 'apiKey'; in: 'header' | 'query'; name: string }
  | { kind: 'basic' }
  | { kind: 'bearer' }
  | { kind: 'clientCredentials'; tokenUrl: string; scopes: string[] }
  | { kind: 'propagate' }
  | { kind: 'custom' };

export type AuthKind = ApiAuth['kind'];

/** `from`: secondary API status (`404`), range (`4XX`), `timeout` or `default`. `to`: main API status. */
export interface ErrorRule {
  from: string;
  to: number;
}

export type Projection = 'used-fields' | 'full';

export interface ApiSettings {
  codeName?: string;
  /** Index of the server in the spec's `servers`. */
  server?: number;
  /** Custom URL; takes precedence over `server`. */
  baseUrl?: string;
  auth?: ApiAuth;
  timeoutMs?: number;
  concurrency?: number;
  projection?: Projection;
  validateResponses?: boolean;
  mtls?: boolean;
  errorRules?: ErrorRule[];
}

export const SETTINGS_DEFAULTS = {
  timeoutMs: 10_000,
  concurrency: 10,
  projection: 'used-fields' as Projection,
  validateResponses: false,
  mtls: false,
};

/** Default table (D23): resource not found stays 404; other errors become 500; timeout becomes 504. */
export const DEFAULT_ERROR_RULES: ErrorRule[] = [
  { from: '404', to: 404 },
  { from: '4XX', to: 500 },
  { from: '5XX', to: 500 },
  { from: 'timeout', to: 504 },
];

export interface EffectiveSettings {
  codeName: string;
  baseUrl?: string;
  baseUrlSource: 'custom' | 'spec' | 'none';
  auth: ApiAuth;
  /** `true` when authentication was not chosen and came from the spec's suggestion. */
  authSuggested: boolean;
  authReason: string;
  timeoutMs: number;
  concurrency: number;
  projection: Projection;
  validateResponses: boolean;
  mtls: boolean;
  errorRules: ErrorRule[];
  /** Environment variables that generation will require for the secrets. */
  secrets: string[];
}

const CODE_NAME = /^[a-z][a-z0-9-]*$/;
const ERROR_FROM = /^([1-5]\d\d|[1-5]XX|timeout|default)$/;
const IGNORED_WORDS = new Set(['api', 'apis']);

/** `API Credit-cards-accounts - Open Finance Brasil` → `credit-cards-accounts`. */
export function defaultCodeName(title: string, fallback: string): string {
  const main = title.split(/\s+[-–—|]\s+/)[0] ?? title;
  const slug = slugifyText(main)
    .split('-')
    .filter((word) => word.length > 0 && !IGNORED_WORDS.has(word))
    .join('-');
  const name = slug.length > 0 ? slug : slugifyText(fallback);
  return /^[a-z]/.test(name) ? name : `api-${name}`;
}

function classify(scheme: SecuritySchemeModel | undefined, scopes: string[]): { auth: ApiAuth; userToken: boolean } | undefined {
  if (!scheme) return undefined;
  switch (scheme.type) {
    case 'apiKey':
      return scheme.in === 'cookie'
        ? { auth: { kind: 'custom' }, userToken: false }
        : { auth: { kind: 'apiKey', in: scheme.in, name: scheme.parameterName }, userToken: false };
    case 'http':
      if (scheme.scheme === 'basic') return { auth: { kind: 'basic' }, userToken: false };
      return { auth: { kind: 'bearer' }, userToken: false };
    case 'oauth2': {
      const clientCredentials = scheme.flows.find((f) => f.flow === 'clientCredentials');
      if (clientCredentials && scheme.flows.length === 1) {
        return { auth: { kind: 'clientCredentials', tokenUrl: clientCredentials.tokenUrl ?? '', scopes }, userToken: false };
      }
      return { auth: { kind: 'custom' }, userToken: true };
    }
    case 'openIdConnect':
      return { auth: { kind: 'custom' }, userToken: true };
  }
}

const AUTH_REASONS: Record<AuthKind, string> = {
  none: 'A spec não exige autenticação.',
  apiKey: 'A spec exige uma chave de API.',
  basic: 'A spec exige autenticação basic.',
  bearer: 'A spec exige um token bearer.',
  clientCredentials: 'A spec usa OAuth2 client credentials.',
  propagate: '',
  custom:
    'A spec exige um token de usuário (authorization code ou OpenID Connect). A geração cria um TokenProvider para você implementar; se o token recebido na principal servir, escolha "repassar o token".',
};

/**
 * Authentication suggested by the spec: the type used by most operations (in the first
 * alternative of each one). Parameterized scopes (`consent:consentId`) are left out.
 */
export function suggestAuth(model: ApiModel): { auth: ApiAuth; reason: string } {
  const schemes = new Map(model.securitySchemes.map((s) => [s.name, s]));
  const votes = new Map<string, { auth: ApiAuth; count: number }>();
  for (const operation of model.operations) {
    const requirement = operation.security[0];
    if (!requirement || requirement.schemes.length === 0) continue;
    const classified = requirement.schemes
      .map((s) => classify(schemes.get(s.scheme), s.scopes.filter((x) => !x.parameter).map((x) => x.raw)))
      .filter((c) => c !== undefined);
    const chosen = classified.find((c) => c.userToken) ?? classified[0];
    if (!chosen) continue;
    const key = JSON.stringify(chosen.auth);
    const entry = votes.get(key) ?? { auth: chosen.auth, count: 0 };
    entry.count++;
    votes.set(key, entry);
  }
  const best = [...votes.values()].sort((a, b) => b.count - a.count)[0];
  const auth: ApiAuth = best?.auth ?? { kind: 'none' };
  return { auth, reason: AUTH_REASONS[auth.kind] };
}

function envPrefix(codeName: string): string {
  return codeName.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
}

export function requiredSecrets(codeName: string, auth: ApiAuth): string[] {
  const prefix = envPrefix(codeName);
  switch (auth.kind) {
    case 'apiKey':
      return [`${prefix}_API_KEY`];
    case 'basic':
      return [`${prefix}_USERNAME`, `${prefix}_PASSWORD`];
    case 'bearer':
      return [`${prefix}_TOKEN`];
    case 'clientCredentials':
      return [`${prefix}_CLIENT_ID`, `${prefix}_CLIENT_SECRET`];
    default:
      return [];
  }
}

function resolveServer(model: ApiModel | undefined, index: number): string | undefined {
  const server = model?.servers[index];
  if (!server) return undefined;
  return server.url.replace(/\{([^}]+)\}/g, (whole, name: string) => server.variables?.[name] ?? whole);
}

/** Settings of an API with defaults and suggestions applied. */
export function effectiveSettings(api: ProjectApi, model: ApiModel | undefined): EffectiveSettings {
  const settings = api.settings ?? {};
  const codeName = settings.codeName ?? defaultCodeName(model?.info.title ?? '', api.id);
  const suggestion = model ? suggestAuth(model) : { auth: { kind: 'none' } as ApiAuth, reason: AUTH_REASONS.none };
  const auth = settings.auth ?? suggestion.auth;
  const specUrl = resolveServer(model, settings.server ?? 0);
  const baseUrl = settings.baseUrl ?? specUrl;
  return {
    codeName,
    ...(baseUrl !== undefined ? { baseUrl } : {}),
    baseUrlSource: settings.baseUrl !== undefined ? 'custom' : specUrl !== undefined ? 'spec' : 'none',
    auth,
    authSuggested: settings.auth === undefined,
    authReason: settings.auth === undefined ? suggestion.reason : '',
    timeoutMs: settings.timeoutMs ?? SETTINGS_DEFAULTS.timeoutMs,
    concurrency: settings.concurrency ?? SETTINGS_DEFAULTS.concurrency,
    projection: settings.projection ?? SETTINGS_DEFAULTS.projection,
    validateResponses: settings.validateResponses ?? SETTINGS_DEFAULTS.validateResponses,
    mtls: settings.mtls ?? SETTINGS_DEFAULTS.mtls,
    errorRules: settings.errorRules ?? DEFAULT_ERROR_RULES,
    secrets: requiredSecrets(codeName, auth),
  };
}

export type SettingsDiagnosticCode =
  | 'settings-codename-invalid'
  | 'settings-codename-duplicate'
  | 'settings-baseurl-invalid'
  | 'settings-baseurl-missing'
  | 'settings-auth-invalid'
  | 'settings-auth-none'
  | 'settings-calls-invalid'
  | 'settings-error-rule-invalid'
  | 'settings-error-status-undeclared';

export type SettingsSection = 'codeName' | 'baseUrl' | 'auth' | 'calls' | 'errors';

export interface SettingsDiagnostic {
  severity: Severity;
  code: SettingsDiagnosticCode;
  message: string;
  api: string;
  section: SettingsSection;
}

function isHttpUrl(text: string): boolean {
  return /^https?:\/\/[^\s/]+/i.test(text);
}

/** Validates the settings of the project's secondary APIs. */
export function validateSettings(
  project: { apis: ProjectApi[]; principalId?: string; flows: Record<string, Flow> },
  modelOf: (api: ProjectApi) => ApiModel | undefined,
): SettingsDiagnostic[] {
  const diagnostics: SettingsDiagnostic[] = [];
  const principal = project.apis.find((a) => a.id === project.principalId);
  const principalModel = principal ? modelOf(principal) : undefined;
  const codeNames = new Map<string, string[]>();
  for (const api of project.apis) {
    const name = effectiveSettings(api, modelOf(api)).codeName;
    codeNames.set(name, [...(codeNames.get(name) ?? []), api.id]);
  }

  for (const api of project.apis) {
    if (api.id === project.principalId) continue;
    const model = modelOf(api);
    if (!model) continue;
    const settings = api.settings ?? {};
    const effective = effectiveSettings(api, model);
    const add = (severity: Severity, code: SettingsDiagnosticCode, section: SettingsSection, message: string) =>
      diagnostics.push({ severity, code, message, api: api.id, section });

    if (!CODE_NAME.test(effective.codeName)) {
      add('error', 'settings-codename-invalid', 'codeName', `O nome no código "${effective.codeName}" deve começar com letra e ter só letras minúsculas, números e hífen.`);
    } else if ((codeNames.get(effective.codeName) ?? []).length > 1) {
      add('error', 'settings-codename-duplicate', 'codeName', `O nome no código "${effective.codeName}" é usado por mais de uma API.`);
    }

    if (settings.baseUrl !== undefined && !isHttpUrl(settings.baseUrl)) {
      add('error', 'settings-baseurl-invalid', 'baseUrl', `O endereço "${settings.baseUrl}" não é uma URL http ou https.`);
    } else if (settings.baseUrl === undefined && settings.server !== undefined && !model.servers[settings.server]) {
      add('error', 'settings-baseurl-invalid', 'baseUrl', 'O servidor escolhido não existe mais na spec.');
    } else if (effective.baseUrlSource === 'none') {
      add('warning', 'settings-baseurl-missing', 'baseUrl', 'A spec não declara servidores; informe o endereço ou a geração deixa a URL para configurar.');
    }

    const auth = effective.auth;
    if (auth.kind === 'apiKey' && auth.name.trim() === '') {
      add('error', 'settings-auth-invalid', 'auth', 'A chave de API precisa do nome do header ou do parâmetro.');
    }
    if (auth.kind === 'clientCredentials' && !isHttpUrl(auth.tokenUrl)) {
      add('error', 'settings-auth-invalid', 'auth', 'Client credentials precisa da URL de token (http ou https).');
    }
    if (auth.kind === 'none' && suggestAuth(model).auth.kind !== 'none') {
      add('warning', 'settings-auth-none', 'auth', 'A spec exige autenticação, mas esta API está configurada sem nenhuma.');
    }

    if (!Number.isInteger(effective.timeoutMs) || effective.timeoutMs < 100) {
      add('error', 'settings-calls-invalid', 'calls', 'O timeout deve ser um número inteiro de pelo menos 100 ms.');
    }
    if (!Number.isInteger(effective.concurrency) || effective.concurrency < 1) {
      add('error', 'settings-calls-invalid', 'calls', 'O limite de concorrência deve ser um número inteiro de pelo menos 1.');
    }

    const seen = new Set<string>();
    for (const rule of effective.errorRules) {
      if (!ERROR_FROM.test(rule.from)) {
        add('error', 'settings-error-rule-invalid', 'errors', `"${rule.from}" não é um status (404), uma faixa (4XX), "timeout" ou "default".`);
      } else if (seen.has(rule.from)) {
        add('error', 'settings-error-rule-invalid', 'errors', `A tabela de erros tem mais de uma regra para ${rule.from}.`);
      }
      seen.add(rule.from);
      if (!Number.isInteger(rule.to) || rule.to < 100 || rule.to > 599) {
        add('error', 'settings-error-rule-invalid', 'errors', `${rule.to} não é um status HTTP válido.`);
      }
    }

    // The translated status must be declared in the main API operations that call this API.
    if (principalModel) {
      const usedBy = Object.entries(project.flows)
        .filter(([, flow]) => flow.calls.some((c) => c.apiId === api.id))
        .map(([key]) => principalModel.operations.find((o) => o.operationId === key))
        .filter((o) => o !== undefined);
      const declares = (status: number) =>
        usedBy.every((op) =>
          op.responses.some((r) => r.status === String(status) || r.status === `${String(status)[0]}XX` || r.status === 'default'),
        );
      for (const status of new Set(effective.errorRules.map((r) => r.to))) {
        if (usedBy.length > 0 && Number.isInteger(status) && !declares(status)) {
          add('warning', 'settings-error-status-undeclared', 'errors', `O status ${status} não está declarado em todas as operações da principal que chamam esta API.`);
        }
      }
    }
  }
  return diagnostics;
}

const AUTH_KINDS = new Set<string>(['none', 'apiKey', 'basic', 'bearer', 'clientCredentials', 'propagate', 'custom']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeAuth(raw: unknown): ApiAuth | undefined {
  if (!isRecord(raw) || typeof raw.kind !== 'string' || !AUTH_KINDS.has(raw.kind)) return undefined;
  switch (raw.kind) {
    case 'apiKey':
      return { kind: 'apiKey', in: raw.in === 'query' ? 'query' : 'header', name: typeof raw.name === 'string' ? raw.name : '' };
    case 'clientCredentials':
      return {
        kind: 'clientCredentials',
        tokenUrl: typeof raw.tokenUrl === 'string' ? raw.tokenUrl : '',
        scopes: Array.isArray(raw.scopes) ? raw.scopes.filter((s): s is string => typeof s === 'string') : [],
      };
    default:
      return { kind: raw.kind as 'none' | 'basic' | 'bearer' | 'propagate' | 'custom' };
  }
}

/** Reads the settings from a project file, discarding whatever is invalid. */
export function normalizeSettings(raw: unknown): ApiSettings | undefined {
  if (!isRecord(raw)) return undefined;
  const settings: ApiSettings = {};
  if (typeof raw.codeName === 'string') settings.codeName = raw.codeName;
  if (typeof raw.server === 'number') settings.server = raw.server;
  if (typeof raw.baseUrl === 'string') settings.baseUrl = raw.baseUrl;
  const auth = normalizeAuth(raw.auth);
  if (auth) settings.auth = auth;
  if (typeof raw.timeoutMs === 'number') settings.timeoutMs = raw.timeoutMs;
  if (typeof raw.concurrency === 'number') settings.concurrency = raw.concurrency;
  if (raw.projection === 'used-fields' || raw.projection === 'full') settings.projection = raw.projection;
  if (typeof raw.validateResponses === 'boolean') settings.validateResponses = raw.validateResponses;
  if (typeof raw.mtls === 'boolean') settings.mtls = raw.mtls;
  if (Array.isArray(raw.errorRules)) {
    settings.errorRules = raw.errorRules
      .filter((r): r is { from: string; to: number } => isRecord(r) && typeof r.from === 'string' && typeof r.to === 'number')
      .map((r) => ({ from: r.from, to: r.to }));
  }
  return Object.keys(settings).length > 0 ? settings : undefined;
}
