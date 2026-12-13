// Ponto de entrada: texto de uma spec → modelo neutro + diagnósticos.

import { Diagnostics } from './diagnostics.ts';
import type { ApiInfo, ApiModel, LoadResult, SecuritySchemeModel, ServerModel, TagModel } from './model.ts';
import { buildOperations } from './operations.ts';
import { isObject } from './pointer.ts';
import { Refs } from './refs.ts';
import { extractExtensions, SchemaBuilder } from './schemas.ts';
import { buildSecuritySchemes } from './security.ts';
import { readYaml } from './yaml.ts';

const SUPPORTED_VERSION = /^3\.0\.\d+$/;

/**
 * Lê uma spec OpenAPI 3.0.x (YAML ou JSON). O resultado é determinístico: o mesmo texto produz
 * o mesmo modelo (D3). `model` só fica ausente quando o documento não pode ser lido; erros que
 * não impedem montar o modelo aparecem em `diagnostics`.
 */
export function loadApi(text: string): LoadResult {
  const diagnostics = new Diagnostics();
  const root = readYaml(text, diagnostics);
  if (!root) return { diagnostics: diagnostics.items };

  const version = root.openapi;
  if (typeof version !== 'string') {
    if (root.swagger !== undefined) {
      diagnostics.error('version-unsupported', 'Swagger 2.0 não é suportado; converta a spec para OpenAPI 3.0.', '#/swagger');
    } else if (version !== undefined) {
      diagnostics.error(
        'version-unsupported',
        `Versão ${JSON.stringify(version)} inválida; escreva a versão entre aspas, como "3.0.3".`,
        '#/openapi',
      );
    } else {
      diagnostics.error('version-missing', 'O documento não tem o campo `openapi`.', '#');
    }
    return { diagnostics: diagnostics.items };
  }
  if (!SUPPORTED_VERSION.test(version)) {
    diagnostics.error(
      'version-unsupported',
      `OpenAPI ${version} não é suportado; o scaffbuilder lê OpenAPI 3.0.x (D25).`,
      '#/openapi',
    );
    return { diagnostics: diagnostics.items };
  }

  const refs = new Refs(root, diagnostics);
  const schemas = new SchemaBuilder(root, refs, diagnostics);
  const securitySchemes = buildSecuritySchemes(root, refs, diagnostics);
  schemas.buildComponents();
  const operations = buildOperations({
    root,
    refs,
    schemas,
    diagnostics,
    securitySchemes: new Map<string, SecuritySchemeModel>(securitySchemes.map((s) => [s.name, s])),
  });

  const info = isObject(root.info) ? root.info : {};
  const extensions = extractExtensions(root);
  const model: ApiModel = {
    modelVersion: 1,
    openapiVersion: version,
    info: {
      title: scalarToString(info.title) ?? '',
      version: scalarToString(info.version) ?? '',
      ...(typeof info.description === 'string' ? { description: info.description } : {}),
      ...buildInfoExtras(info),
    },
    servers: buildServers(root.servers),
    tags: buildTags(root.tags, operations.flatMap((o) => o.tags)),
    securitySchemes,
    operations,
    types: schemas.namedTypes(),
    ...(extensions ? { extensions } : {}),
  };
  return { model, diagnostics: diagnostics.items };
}

function scalarToString(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return undefined;
}

function buildServers(raw: unknown): ServerModel[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((server) => {
    if (!isObject(server) || typeof server.url !== 'string') return [];
    const variables = isObject(server.variables)
      ? Object.fromEntries(
          Object.entries(server.variables).flatMap(([name, v]) =>
            isObject(v) && scalarToString(v.default) !== undefined ? [[name, scalarToString(v.default)!]] : [],
          ),
        )
      : undefined;
    return [
      {
        url: server.url,
        ...(typeof server.description === 'string' ? { description: server.description } : {}),
        ...(variables && Object.keys(variables).length > 0 ? { variables } : {}),
      },
    ];
  });
}

/** Tags declaradas na raiz, mais as usadas nas operações sem declaração, na ordem em que aparecem. */
function buildTags(raw: unknown, used: string[]): TagModel[] {
  const tags: TagModel[] = [];
  const seen = new Set<string>();
  if (Array.isArray(raw)) {
    for (const tag of raw) {
      if (!isObject(tag) || typeof tag.name !== 'string' || seen.has(tag.name)) continue;
      seen.add(tag.name);
      tags.push({ name: tag.name, ...(typeof tag.description === 'string' ? { description: tag.description } : {}) });
    }
  }
  for (const name of used) {
    if (seen.has(name)) continue;
    seen.add(name);
    tags.push({ name });
  }
  return tags;
}

/** Termos de uso, contato e licença do `info`, para a documentação gerada (D47). */
function buildInfoExtras(info: Record<string, unknown>): Pick<ApiInfo, 'termsOfService' | 'contact' | 'license'> {
  const text = (value: unknown) => (typeof value === 'string' ? value : undefined);
  const extras: Pick<ApiInfo, 'termsOfService' | 'contact' | 'license'> = {};
  const terms = text(info.termsOfService);
  if (terms !== undefined) extras.termsOfService = terms;
  if (isObject(info.contact)) {
    const contact: NonNullable<ApiInfo['contact']> = {};
    for (const key of ['name', 'url', 'email'] as const) {
      const value = text(info.contact[key]);
      if (value !== undefined) contact[key] = value;
    }
    if (Object.keys(contact).length > 0) extras.contact = contact;
  }
  if (isObject(info.license) && typeof info.license.name === 'string') {
    const url = text(info.license.url);
    extras.license = { name: info.license.name, ...(url !== undefined ? { url } : {}) };
  }
  return extras;
}
