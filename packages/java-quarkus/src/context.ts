// Context shared by the parts of the Java generator: packages (D21), class names (D22),
// Java types (D24) and the shape of each DTO (D18).

import {
  mappableContent,
  NameRegistry,
  objectProperties,
  type ApiModel,
  type ClientPlan,
  type EndpointPlan,
  type GenerationPlan,
  type GenerationReport,
  type GroupPlan,
  type NamedType,
  type OperationModel,
  type PropertyModel,
  type TypeRef,
  type TypeUse,
} from '@scaffbuilder/core';
import { javaIdentifier, javaTypeName, packageSegment, RECORD_FORBIDDEN_COMPONENTS, type JavaFile } from './java.ts';
import { optionProblems, type JavaOptions } from './options.ts';

export interface ClassRef {
  pkg: string;
  name: string;
  fqn: string;
}

export function classRef(pkg: string, name: string): ClassRef {
  return { pkg, name, fqn: `${pkg}.${name}` };
}

export interface PropertyInfo {
  json: string;
  java: string;
  type: TypeRef;
  required: boolean;
  description?: string;
  /** The property as it is in the spec (required, read-only, deprecated…), for the documentation (D47). */
  model: PropertyModel;
}

/** How a named type becomes Java (D18). `object`: a union that cannot be modeled, used as `Object`. */
export type DtoForm = 'record' | 'class' | 'enum' | 'interface' | 'object';

export interface DtoInfo {
  type: NamedType;
  ref: ClassRef;
  form: DtoForm;
  /** Properties in constructor order (inherited ones first). */
  properties: PropertyInfo[];
  /** Extended parent class (only for `class`). */
  parent?: string;
  /** Unions (interfaces) this type implements. */
  unions: string[];
  /** The interface can be `sealed`: all variants are in the same package. */
  sealed?: boolean;
}

export interface ApiInfo {
  apiId: string;
  model: ApiModel;
  role: 'server' | 'client';
  title: string;
  dtos: Map<string, DtoInfo>;
}

export interface ClientInfo extends ApiInfo {
  role: 'client';
  plan: ClientPlan;
  codeName: string;
  /** Class prefix of this API: `CoreBancario`. */
  prefix: string;
  pkg: string;
  client: ClassRef;
  errors: ClassRef;
  /** Authentication filter (apiKey, basic, fixed bearer, TokenProvider). */
  auth?: ClassRef;
  tokenProvider?: ClassRef;
  defaultTokenProvider?: ClassRef;
  /** Prefix of this API's config properties: `scaffbuilder.clients.core-bancario`. */
  configPrefix: string;
}

export interface GroupInfo {
  plan: GroupPlan;
  prefix: string;
  pkg: { resource: string; service: string; mapper: string };
  resource: ClassRef;
  service: ClassRef;
  hooks: ClassRef;
  defaultHooks: ClassRef;
  mapper: ClassRef;
  endpoints: EndpointPlan[];
}

/**
 * Classes of the `shared` package and the subpackage of each one, grouped by role (D52). In the
 * feature layout, `shared` also holds the `dto` of the types several features use (D21).
 */
const SHARED_CLASSES = {
  CallInfo: 'call',
  Calls: 'call',
  Parallel: 'concurrent',
  Tasks: 'concurrent',
  RequestContext: 'context',
  RequestContexts: 'context',
  ApiException: 'error',
  ApiExceptionMapper: 'error',
  ErrorResponses: 'error',
  JacksonCustomizer: 'json',
  JsonStreams: 'json',
  UtcDateTime: 'json',
  OpenApiPaths: 'openapi',
  Scopes: 'security',
  Guards: 'util',
  Nulls: 'util',
  Transforms: 'util',
  OutputValidator: 'validation',
  ResponseValidator: 'validation',
} as const;

export type SharedClass = keyof typeof SHARED_CLASSES;
export type SharedGroup = (typeof SHARED_CLASSES)[SharedClass];
export const SHARED_CLASS_NAMES = Object.keys(SHARED_CLASSES) as SharedClass[];

/** Names an enum cannot have without shadowing types used in the generated code. */
const TAKEN_SIMPLE_NAMES = new Set([
  'String', 'Integer', 'Long', 'Boolean', 'Double', 'Float', 'Object', 'Number', 'Math', 'System', 'Override', 'Deprecated',
  'List', 'Map', 'Set', 'UUID', 'LocalDate', 'LocalDateTime', 'BigDecimal', 'Optional', 'Objects', 'Valid', 'Response',
  'RestResponse', 'Path', 'GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'Inject', 'Future', 'Supplier', 'Function', 'Type',
]);

function typeRefNames(ref: TypeRef | undefined, out: Set<string>): void {
  if (!ref) return;
  if (ref.kind === 'array') typeRefNames(ref.items, out);
  else if (ref.kind === 'map') typeRefNames(ref.values, out);
  else if (ref.kind === 'named') out.add(ref.name);
}

/** Up to how many resources a shared DTO gets its own folder inside `common` (D48). */
export const MAX_RESOURCES_PER_SHARED_PACKAGE = 3;

/** Resource of a path: the last fixed segment (`/accounts/{accountId}/balances` → `balances`). */
function resourceSegment(path: string): string {
  const fixed = path.split('/').filter((s) => s.length > 0 && !s.includes('{'));
  return fixed[fixed.length - 1] ?? 'root';
}

interface TypeUsage {
  /** Resources (D48) whose operations reach the type, including through error responses. */
  resources: Set<string>;
  /** Feature packages (D21) whose operations reach the type. */
  features: Set<string>;
  /** Reached by an input or a success response; `false` when it only appears in error responses. */
  outsideErrors: boolean;
}

/**
 * Where each named type of the main API is used, following the spec from the operations:
 * parameters, body and responses, down through properties, inheritance and variants. Depends only
 * on the spec (D20).
 */
function typeUsages(model: ApiModel, featureOf: (operationId: string) => string, resourceOf: (path: string) => string): Map<string, TypeUsage> {
  const byName = new Map(model.types.map((t) => [t.name, t]));
  const reach = (start: Set<string>): Set<string> => {
    const seen = new Set<string>();
    const pending = [...start];
    while (pending.length > 0) {
      const name = pending.pop()!;
      if (seen.has(name)) continue;
      seen.add(name);
      const type = byName.get(name);
      const next = new Set<string>();
      if (type?.kind === 'object') {
        for (const parent of type.parents) next.add(parent);
        for (const property of type.properties) typeRefNames(property.type, next);
        if (type.additionalProperties.kind === 'typed') typeRefNames(type.additionalProperties.type, next);
      } else if (type?.kind === 'union') {
        for (const variant of type.variants) typeRefNames(variant, next);
        for (const property of type.commonProperties) typeRefNames(property.type, next);
      }
      pending.push(...next);
    }
    return seen;
  };
  const usages = new Map<string, TypeUsage>();
  for (const operation of model.operations) {
    const regular = new Set<string>();
    const errors = new Set<string>();
    for (const parameter of operation.parameters) typeRefNames(parameter.type, regular);
    typeRefNames(mappableContent(operation.requestBody?.contents)?.type, regular);
    for (const response of operation.responses) typeRefNames(mappableContent(response.contents)?.type, response.status.startsWith('2') ? regular : errors);
    const reachedRegular = reach(regular);
    for (const name of new Set([...reachedRegular, ...reach(errors)])) {
      if (!usages.has(name)) usages.set(name, { resources: new Set(), features: new Set(), outsideErrors: false });
      const usage = usages.get(name)!;
      usage.resources.add(resourceOf(operation.path));
      usage.features.add(featureOf(operation.operationId));
      if (reachedRegular.has(name)) usage.outsideErrors = true;
    }
  }
  return usages;
}

/** Folder names of a spec's resources (D48): package segments, with `common` and `error` reserved. */
function resourceNames(model: ApiModel): Map<string, string> {
  const names = new Map<string, string>();
  const registry = new NameRegistry();
  for (const reserved of ['common', 'error']) registry.reserve(reserved);
  for (const raw of [...new Set(model.operations.map((o) => resourceSegment(o.path)))].sort()) names.set(raw, registry.reserve(packageSegment(raw)));
  return names;
}

/**
 * Folder of a DTO inside its base package, by the resources that use it (D48): used by one
 * resource, its folder; by up to three, `common.<resources>`; by more, `common`; only in error
 * responses, `error`.
 */
function resourceFolder(usage: TypeUsage | undefined): string {
  if (!usage) return 'common';
  if (!usage.outsideErrors) return 'error';
  const resources = [...usage.resources].sort();
  if (resources.length === 1) return resources[0]!;
  if (resources.length <= MAX_RESOURCES_PER_SHARED_PACKAGE) return `common.${resources.join('_')}`;
  return 'common';
}

/** Enums go in an `enums` subpackage of their folder (D53); `enum` is a reserved word in Java. */
function kindPackage(pkg: string, type: NamedType): string {
  return type.kind === 'enum' ? `${pkg}.enums` : pkg;
}

export class JavaContext {
  readonly plan: GenerationPlan;
  readonly options: JavaOptions;
  readonly report: GenerationReport;
  readonly base: string;
  readonly principal: ApiInfo;
  readonly clients: ClientInfo[] = [];
  readonly groups: GroupInfo[] = [];
  readonly sharedPkg: string;
  /** `true` when the main API validates tokens with OIDC (D12). */
  readonly principalOidc: boolean;
  private readonly reported = new Set<string>();

  constructor(plan: GenerationPlan, options: JavaOptions, report: GenerationReport) {
    this.plan = plan;
    this.options = options;
    this.report = report;
    this.base = options.basePackage;
    this.sharedPkg = `${this.base}.shared`;
    for (const problem of optionProblems(options)) report.add({ severity: 'error', code: 'java-option-invalid', message: problem });

    // Groups of the main API (one resource and one service per group, D22).
    const prefixes = new NameRegistry();
    const segments = new NameRegistry();
    for (const reserved of ['api', 'service', 'mapper', 'dto', 'client', 'shared']) segments.reserve(reserved);
    for (const group of plan.principal.groups) {
      const prefix = prefixes.reserve(javaTypeName(group.name));
      const segment = segments.reserve(packageSegment(group.name));
      const feature = options.layout === 'feature';
      const pkg = feature
        ? { resource: `${this.base}.${segment}`, service: `${this.base}.${segment}`, mapper: `${this.base}.${segment}` }
        : { resource: `${this.base}.api`, service: `${this.base}.service`, mapper: `${this.base}.mapper` };
      this.groups.push({
        plan: group,
        prefix,
        pkg,
        resource: classRef(pkg.resource, `${prefix}Resource`),
        service: classRef(pkg.service, `${prefix}Service`),
        // The extension points live apart from the orchestration (D53).
        hooks: classRef(`${pkg.service}.hook`, `${prefix}Hooks`),
        defaultHooks: classRef(`${pkg.service}.hook`, `Default${prefix}Hooks`),
        mapper: classRef(pkg.mapper, `${prefix}Mapper`),
        endpoints: plan.endpoints.filter((e) => e.group === group.name),
      });
    }

    // Package of the main API's DTOs. The base is `dto.server` by layer; by feature, the `dto` of
    // the only feature that uses the type, or `shared.dto` (D21). Inside it, the resource folder
    // (D48) and, for enums, `enums` (D53). Everything comes from the spec, never from the
    // mappings (D20).
    const principalModel = plan.principal.model;
    const principalResources = resourceNames(principalModel);
    const usages = typeUsages(
      principalModel,
      (operationId) => this.groups.find((g) => g.plan.operations.includes(operationId))?.pkg.resource ?? this.base,
      (path) => principalResources.get(resourceSegment(path))!,
    );
    const serverDtoPackage = (type: NamedType) => {
      const usage = usages.get(type.name);
      const base =
        options.layout === 'layer' ? `${this.base}.dto.server` : usage?.features.size === 1 ? `${[...usage.features][0]}.dto` : `${this.base}.shared.dto`;
      return kindPackage(`${base}.${resourceFolder(usage)}`, type);
    };

    // Simple names, with a prefix for secondary API classes that collide (D22).
    const simple = (type: NamedType) => {
      const name = javaTypeName(type.name);
      if (type.kind === 'enum') return TAKEN_SIMPLE_NAMES.has(name) || Object.hasOwn(SHARED_CLASSES, name) ? `${name}Enum` : name;
      return `${name}DTO`;
    };
    const apis: Array<{ apiId: string; model: ApiModel; types: TypeUse[] }> = [
      { apiId: plan.principal.apiId, model: principalModel, types: plan.principal.types },
      ...plan.clients.map((c) => ({ apiId: c.apiId, model: c.model, types: c.types })),
    ];
    const owners = new Map<string, Set<string>>();
    for (const api of apis) {
      for (const use of api.types) {
        const type = api.model.types.find((t) => t.name === use.name);
        if (!type) continue;
        const name = simple(type);
        if (!owners.has(name)) owners.set(name, new Set());
        owners.get(name)!.add(api.apiId);
      }
    }
    const collides = (name: string) => (owners.get(name)?.size ?? 0) > 1;

    this.principal = {
      apiId: plan.principal.apiId,
      model: principalModel,
      role: 'server',
      title: principalModel.info.title,
      dtos: this.buildDtos(principalModel, plan.principal.types, (type) => classRef(serverDtoPackage(type), simple(type))),
    };

    for (const client of plan.clients) {
      const codeName = client.settings.codeName;
      const prefix = javaTypeName(codeName);
      const segment = packageSegment(codeName);
      const pkg = `${this.base}.client.${segment}`;
      const dtoPkg = options.layout === 'feature' ? `${pkg}.dto` : `${this.base}.dto.clients.${segment}`;
      // The same resource folders as the main API (D48, D53), over the secondary's whole spec: the
      // package does not depend on which operations the flows call (D20).
      const clientResources = resourceNames(client.model);
      const clientUsages = typeUsages(client.model, () => dtoPkg, (path) => clientResources.get(resourceSegment(path))!);
      const auth = client.settings.auth.kind;
      const info: ClientInfo = {
        apiId: client.apiId,
        model: client.model,
        role: 'client',
        title: client.model.info.title,
        plan: client,
        codeName,
        prefix,
        pkg,
        client: classRef(pkg, `${prefix}Client`),
        errors: classRef(pkg, `${prefix}Errors`),
        configPrefix: `scaffbuilder.clients.${codeName}`,
        dtos: this.buildDtos(client.model, client.types, (type) => {
          const name = simple(type);
          return classRef(kindPackage(`${dtoPkg}.${resourceFolder(clientUsages.get(type.name))}`, type), collides(name) ? `${prefix}${name}` : name);
        }),
      };
      if (auth === 'apiKey' || auth === 'basic' || auth === 'bearer' || auth === 'custom') info.auth = classRef(pkg, `${prefix}Auth`);
      if (auth === 'custom') {
        info.tokenProvider = classRef(pkg, `${prefix}TokenProvider`);
        info.defaultTokenProvider = classRef(pkg, `Default${prefix}TokenProvider`);
      }
      this.clients.push(info);
    }

    this.principalOidc = principalModel.operations.some((o) =>
      o.security.some((r) => r.schemes.some((s) => {
        const scheme = principalModel.securitySchemes.find((x) => x.name === s.scheme);
        return scheme?.type === 'openIdConnect' || scheme?.type === 'oauth2';
      })),
    );
  }

  private buildDtos(model: ApiModel, uses: TypeUse[], refOf: (type: NamedType) => ClassRef): Map<string, DtoInfo> {
    const byName = new Map(model.types.map((t) => [t.name, t]));
    const selected = new Map(uses.map((u) => [u.name, u]));
    const parents = new Set<string>();
    for (const use of uses) {
      const type = byName.get(use.name);
      if (type?.kind === 'object') for (const parent of type.parents) if (selected.has(parent)) parents.add(parent);
    }
    const dtos = new Map<string, DtoInfo>();
    const registries = new Map<string, NameRegistry>();
    for (const use of uses) {
      const type = byName.get(use.name);
      if (!type) continue;
      let ref = refOf(type);
      if (!registries.has(ref.pkg)) registries.set(ref.pkg, new NameRegistry());
      const unique = registries.get(ref.pkg)!.reserve(ref.name);
      if (unique !== ref.name) ref = classRef(ref.pkg, unique);

      let form: DtoForm;
      let properties: PropertyInfo[] = [];
      let parent: string | undefined;
      if (type.kind === 'enum') form = 'enum';
      else if (type.kind === 'union') {
        const objectVariants = type.variants.every((v) => v.kind === 'named' && byName.get(v.name)?.kind === 'object' && selected.has(v.name));
        form = objectVariants ? 'interface' : 'object';
        if (!objectVariants) {
          this.warnOnce(`union-${model.info.title}-${type.name}`, `A união ${type.name} (${model.info.title}) tem variantes que não são objetos; o campo fica como Object.`);
        }
      } else {
        form = type.parents.length > 0 || parents.has(type.name) ? 'class' : 'record';
        parent = type.parents.find((p) => selected.has(p));
        const all = objectProperties(model, type.name);
        const keep = use.properties === 'all' ? undefined : new Set(use.properties);
        const names = new NameRegistry();
        for (const forbidden of RECORD_FORBIDDEN_COMPONENTS) names.reserve(forbidden);
        properties = all
          .filter((p) => !keep || keep.has(p.name))
          .map((p) => ({
            json: p.name,
            java: names.reserve(javaIdentifier(p.name)),
            type: p.type,
            required: p.required && !p.type.nullable,
            ...(p.description ? { description: p.description } : {}),
            model: p,
          }));
        if (type.additionalProperties.kind === 'typed') {
          this.warnOnce(`additional-${model.info.title}-${type.name}`, `As propriedades adicionais de ${type.name} (${model.info.title}) são ignoradas pelo DTO gerado.`, 'info');
        }
      }
      dtos.set(type.name, { type, ref, form, properties, unions: [], ...(parent ? { parent } : {}) });
    }
    for (const dto of dtos.values()) {
      if (dto.form !== 'interface' || dto.type.kind !== 'union') continue;
      const variants = dto.type.variants.map((v) => (v.kind === 'named' ? dtos.get(v.name) : undefined)).filter((v) => v !== undefined);
      for (const variant of variants) variant.unions.push(dto.type.name);
      dto.sealed = variants.every((v) => v.ref.pkg === dto.ref.pkg);
    }
    return dtos;
  }

  warnOnce(key: string, message: string, severity: 'warning' | 'info' = 'warning'): void {
    if (this.reported.has(key)) return;
    this.reported.add(key);
    this.report.add({ severity, code: 'java-generation', message });
  }

  shared(name: SharedClass): ClassRef {
    return classRef(this.sharedPackage(SHARED_CLASSES[name]), name);
  }

  /** Subpackage of `shared` for a group of classes (D52): `<base>.shared.error`. */
  sharedPackage(group: SharedGroup): string {
    return `${this.sharedPkg}.${group}`;
  }

  /** `shared` classes generated only when some code uses them (the parts run before the project). */
  readonly usedShared = new Set<SharedClass>();

  useShared(name: SharedClass): void {
    this.usedShared.add(name);
  }

  api(apiId: string): ApiInfo | undefined {
    return apiId === this.principal.apiId ? this.principal : this.clients.find((c) => c.apiId === apiId);
  }

  client(apiId: string): ClientInfo | undefined {
    return this.clients.find((c) => c.apiId === apiId);
  }

  group(operationId: string): GroupInfo {
    return this.groups.find((g) => g.plan.operations.includes(operationId))!;
  }

  property(api: ApiInfo, typeName: string, json: string): PropertyInfo | undefined {
    return api.dtos.get(typeName)?.properties.find((p) => p.json === json);
  }

  /**
   * Java type of a field (D24). `param`: in path, query and header parameters, `date-time` stays
   * `String`, because JAX-RS's automatic conversion does not accept the `Z` offset.
   */
  javaType(api: ApiInfo, ref: TypeRef, file: JavaFile, param = false): string {
    switch (ref.kind) {
      case 'primitive':
        switch (ref.type) {
          case 'string':
            if (ref.format === 'date') return file.use('java.time.LocalDate');
            if (ref.format === 'date-time') return param ? 'String' : file.use('java.time.LocalDateTime');
            if (ref.format === 'uuid') return file.use('java.util.UUID');
            return 'String';
          case 'integer':
            return ref.format === 'int64' ? 'Long' : 'Integer';
          case 'number':
            if (ref.format === 'float') return 'Float';
            if (ref.format === 'double') return 'Double';
            return file.use('java.math.BigDecimal');
          case 'boolean':
            return 'Boolean';
        }
        break;
      case 'array':
        return `${file.use('java.util.List')}<${this.javaType(api, ref.items, file, param)}>`;
      case 'map':
        return `${file.use('java.util.Map')}<String, ${this.javaType(api, ref.values, file, param)}>`;
      case 'any':
        return 'Object';
      case 'named': {
        const dto = api.dtos.get(ref.name);
        if (!dto) {
          this.warnOnce(`missing-${api.apiId}-${ref.name}`, `O tipo ${ref.name} (${api.title}) não foi incluído na geração; o campo fica como Object.`);
          return 'Object';
        }
        return dto.form === 'object' ? 'Object' : file.use(dto.ref.fqn);
      }
    }
    return 'Object';
  }
}
