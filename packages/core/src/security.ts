// Security schemes and per-operation requirements (D12–D14).

import type { Diagnostics } from './diagnostics.ts';
import type { OAuth2FlowModel, ScopeModel, SecurityRequirementModel, SecuritySchemeModel } from './model.ts';
import { child, isObject } from './pointer.ts';
import type { Refs } from './refs.ts';
import { extractExtensions } from './schemas.ts';

const FLOW_ORDER = ['authorizationCode', 'clientCredentials', 'implicit', 'password'] as const;
const PARAMETER_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Scopes that often show up without being declared in the scheme. */
const WELL_KNOWN_SCOPES = ['openid'];

function optionalString(key: string, value: unknown): Record<string, string> {
  return typeof value === 'string' ? { [key]: value } : {};
}

export function buildSecuritySchemes(
  root: Record<string, unknown>,
  refs: Refs,
  diagnostics: Diagnostics,
): SecuritySchemeModel[] {
  const components = isObject(root.components) ? root.components : {};
  const schemes = isObject(components.securitySchemes) ? components.securitySchemes : {};
  const result: SecuritySchemeModel[] = [];

  for (const [name, raw] of Object.entries(schemes)) {
    const resolved = refs.follow(raw, child('#/components/securitySchemes', name));
    if (!resolved || !isObject(resolved.value)) continue;
    const node = resolved.value;
    const common = {
      name,
      ...optionalString('description', node.description),
      ...(extractExtensions(node) ? { extensions: extractExtensions(node) } : {}),
    };
    const invalid = (reason: string) =>
      diagnostics.error('security-scheme-invalid', `Esquema de segurança "${name}": ${reason}`, resolved.pointer);

    switch (node.type) {
      case 'apiKey': {
        if ((node.in !== 'query' && node.in !== 'header' && node.in !== 'cookie') || typeof node.name !== 'string') {
          invalid('`apiKey` precisa de `in` (query, header ou cookie) e `name`.');
          break;
        }
        result.push({ ...common, type: 'apiKey', in: node.in, parameterName: node.name });
        break;
      }
      case 'http': {
        if (typeof node.scheme !== 'string') {
          invalid('`http` precisa de `scheme`.');
          break;
        }
        result.push({
          ...common,
          type: 'http',
          scheme: node.scheme.toLowerCase(),
          ...optionalString('bearerFormat', node.bearerFormat),
        });
        break;
      }
      case 'oauth2': {
        const flowsNode = isObject(node.flows) ? node.flows : {};
        const flows: OAuth2FlowModel[] = [];
        for (const flow of FLOW_ORDER) {
          const f = flowsNode[flow];
          if (!isObject(f)) continue;
          const scopes = isObject(f.scopes)
            ? Object.entries(f.scopes).map(([scope, description]) => ({
                name: scope,
                ...optionalString('description', description),
              }))
            : [];
          flows.push({
            flow,
            ...optionalString('authorizationUrl', f.authorizationUrl),
            ...optionalString('tokenUrl', f.tokenUrl),
            ...optionalString('refreshUrl', f.refreshUrl),
            scopes,
          });
        }
        if (flows.length === 0) invalid('`oauth2` sem nenhum fluxo conhecido.');
        result.push({ ...common, type: 'oauth2', flows });
        break;
      }
      case 'openIdConnect': {
        if (typeof node.openIdConnectUrl !== 'string') {
          invalid('`openIdConnect` precisa de `openIdConnectUrl`.');
          break;
        }
        result.push({ ...common, type: 'openIdConnect', openIdConnectUrl: node.openIdConnectUrl });
        break;
      }
      case 'mutualTLS':
        invalid('`mutualTLS` só existe no OpenAPI 3.1; no 3.0, configure mTLS por client (D14).');
        break;
      default:
        invalid(`tipo desconhecido ${JSON.stringify(node.type)}.`);
    }
  }
  return result;
}

function declaredScopes(scheme: SecuritySchemeModel | undefined): Set<string> {
  if (scheme?.type !== 'oauth2') return new Set();
  return new Set(scheme.flows.flatMap((flow) => flow.scopes.map((s) => s.name)));
}

/**
 * A scope with `:` that is not declared in the scheme is parameterized: `consent:consentId`.
 * Scopes declared with `:` (such as `reports:write`) stay literal.
 */
export function parseScope(raw: string, declared: Set<string>): ScopeModel {
  if (!declared.has(raw)) {
    const index = raw.indexOf(':');
    const parameter = raw.slice(index + 1);
    if (index > 0 && PARAMETER_NAME.test(parameter)) return { raw, base: raw.slice(0, index), parameter };
  }
  return { raw, base: raw };
}

export function buildRequirements(
  list: unknown,
  pointer: string,
  schemes: Map<string, SecuritySchemeModel>,
  diagnostics: Diagnostics,
): SecurityRequirementModel[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((requirement, i) => {
    if (!isObject(requirement)) return [];
    const requirementPointer = child(pointer, i);
    return [
      {
        schemes: Object.entries(requirement).map(([schemeName, rawScopes]) => {
          const scheme = schemes.get(schemeName);
          if (!scheme) {
            diagnostics.error(
              'security-scheme-unknown',
              `Esquema de segurança "${schemeName}" não está em components/securitySchemes.`,
              requirementPointer,
            );
          }
          const declared = declaredScopes(scheme);
          const known = [...declared, ...WELL_KNOWN_SCOPES];
          const scopes = (Array.isArray(rawScopes) ? rawScopes : [])
            .filter((s): s is string => typeof s === 'string')
            .map((raw) => {
              const similar = known.find((k) => k !== raw && k.toLowerCase() === raw.toLowerCase());
              // `openid` is defined by OpenID Connect and only exists in lowercase, even if the spec declares another spelling.
              const wellKnown = WELL_KNOWN_SCOPES.includes(similar ?? '');
              if (similar && (wellKnown || !declared.has(raw))) {
                diagnostics.warning(
                  'scope-case-mismatch',
                  `O escopo "${raw}" difere de "${similar}" só em maiúsculas e minúsculas.`,
                  requirementPointer,
                );
              }
              return parseScope(raw, declared);
            });
          return { scheme: schemeName, scopes };
        }),
      },
    ];
  });
}
