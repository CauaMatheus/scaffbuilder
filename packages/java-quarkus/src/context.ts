// Contexto compartilhado pelas partes do gerador Java: pacotes (D21), nomes de classes (D22),
// tipos Java (D24) e a forma de cada DTO (D18).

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
  /** A propriedade como está na spec (obrigatória, só leitura, descontinuada…), para a documentação (D47). */
  model: PropertyModel;
}

/** Como um tipo nomeado vira Java (D18). `object`: união que não dá para modelar, usada como `Object`. */
export type DtoForm = 'record' | 'class' | 'enum' | 'interface' | 'object';

export interface DtoInfo {
  type: NamedType;
  ref: ClassRef;
  form: DtoForm;
  /** Propriedades na ordem do construtor (herdadas primeiro). */
  properties: PropertyInfo[];
  /** Classe mãe estendida (só `class`). */
  parent?: string;
  /** Uniões (interfaces) que este tipo implementa. */
  unions: string[];
  /** A interface pode ser `sealed`: todas as variantes estão no mesmo pacote. */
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
  /** Prefixo de classes desta API: `CoreBancario`. */
  prefix: string;
  pkg: string;
  client: ClassRef;
  errors: ClassRef;
  /** Filtro de autenticação (apiKey, basic, bearer fixo, TokenProvider). */
  auth?: ClassRef;
  tokenProvider?: ClassRef;
  defaultTokenProvider?: ClassRef;
  /** Prefixo das propriedades de config desta API: `scaffbuilder.clients.core-bancario`. */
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

const SHARED_CLASSES = [
  'ApiException',
  'ApiExceptionMapper',
  'CallInfo',
  'Calls',
  'ErrorResponses',
  'Guards',
  'JacksonCustomizer',
  'JsonStreams',
  'Nulls',
  'OutputValidator',
  'Parallel',
  'RequestContext',
  'RequestContexts',
  'ResponseValidator',
  'Scopes',
  'Tasks',
  'Transforms',
  'UtcDateTime',
] as const;

export type SharedClass = (typeof SHARED_CLASSES)[number];

/** Nomes que um enum não pode ter sem sombrear tipos usados no código gerado. */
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

/** Até quantos recursos um DTO compartilhado ganha uma pasta própria dentro de `common` (D48). */
export const MAX_RESOURCES_PER_SHARED_PACKAGE = 3;

/** Recurso de um path: o último segmento fixo (`/accounts/{accountId}/balances` → `balances`). */
function resourceSegment(path: string): string {
  const fixed = path.split('/').filter((s) => s.length > 0 && !s.includes('{'));
  return fixed[fixed.length - 1] ?? 'root';
}

interface TypeUsage {
  /** Recursos (D48) cujas operações alcançam o tipo, inclusive pelas respostas de erro. */
  resources: Set<string>;
  /** Pacotes das funcionalidades (D21) cujas operações alcançam o tipo. */
  features: Set<string>;
  /** Alcançado por entrada ou resposta de sucesso; `false` quando só aparece em respostas de erro. */
  outsideErrors: boolean;
}

/**
 * Onde cada tipo nomeado da principal é usado, seguindo a spec a partir das operações: parâmetros,
 * corpo e respostas, descendo por propriedades, heranças e variantes. Depende só da spec (D20).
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

export class JavaContext {
  readonly plan: GenerationPlan;
  readonly options: JavaOptions;
  readonly report: GenerationReport;
  readonly base: string;
  readonly principal: ApiInfo;
  readonly clients: ClientInfo[] = [];
  readonly groups: GroupInfo[] = [];
  readonly sharedPkg: string;
  /** `true` quando a principal valida tokens com OIDC (D12). */
  readonly principalOidc: boolean;
  private readonly reported = new Set<string>();

  constructor(plan: GenerationPlan, options: JavaOptions, report: GenerationReport) {
    this.plan = plan;
    this.options = options;
    this.report = report;
    this.base = options.basePackage;
    this.sharedPkg = `${this.base}.shared`;
    for (const problem of optionProblems(options)) report.add({ severity: 'error', code: 'java-option-invalid', message: problem });

    // Grupos da principal (um resource e um service por grupo, D22).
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
        hooks: classRef(pkg.service, `${prefix}Hooks`),
        defaultHooks: classRef(pkg.service, `Default${prefix}Hooks`),
        mapper: classRef(pkg.mapper, `${prefix}Mapper`),
        endpoints: plan.endpoints.filter((e) => e.group === group.name),
      });
    }

    // Pacote dos DTOs da principal. A base é `dto.server` por camada; por funcionalidade, o `dto`
    // da única funcionalidade que usa o tipo, ou `shared.dto` (D21). Dentro dela, o recurso (D48):
    // usado por um recurso, a pasta dele; por até três, `common.<recursos>`; por mais, `common`;
    // só em respostas de erro, `error`. Tudo sai da spec, nunca dos mapeamentos (D20).
    const principalModel = plan.principal.model;
    const resourceNames = new Map<string, string>();
    const resourceRegistry = new NameRegistry();
    for (const reserved of ['common', 'error']) resourceRegistry.reserve(reserved);
    for (const raw of [...new Set(principalModel.operations.map((o) => resourceSegment(o.path)))].sort()) {
      resourceNames.set(raw, resourceRegistry.reserve(packageSegment(raw)));
    }
    const usages = typeUsages(
      principalModel,
      (operationId) => this.groups.find((g) => g.plan.operations.includes(operationId))?.pkg.resource ?? this.base,
      (path) => resourceNames.get(resourceSegment(path))!,
    );
    const serverDtoPackage = (name: string) => {
      const usage = usages.get(name);
      const base =
        options.layout === 'layer' ? `${this.base}.dto.server` : usage?.features.size === 1 ? `${[...usage.features][0]}.dto` : `${this.base}.shared.dto`;
      if (!usage) return `${base}.common`;
      if (!usage.outsideErrors) return `${base}.error`;
      const resources = [...usage.resources].sort();
      if (resources.length === 1) return `${base}.${resources[0]}`;
      if (resources.length <= MAX_RESOURCES_PER_SHARED_PACKAGE) return `${base}.common.${resources.join('_')}`;
      return `${base}.common`;
    };

    // Nomes simples, com prefixo para classes de secundárias que colidem (D22).
    const simple = (type: NamedType) => {
      const name = javaTypeName(type.name);
      if (type.kind === 'enum') return TAKEN_SIMPLE_NAMES.has(name) || SHARED_CLASSES.includes(name as SharedClass) ? `${name}Enum` : name;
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
      dtos: this.buildDtos(principalModel, plan.principal.types, (type) => classRef(serverDtoPackage(type.name), simple(type))),
    };

    for (const client of plan.clients) {
      const codeName = client.settings.codeName;
      const prefix = javaTypeName(codeName);
      const segment = packageSegment(codeName);
      const pkg = `${this.base}.client.${segment}`;
      const dtoPkg = options.layout === 'feature' ? `${pkg}.dto` : `${this.base}.dto.clients.${segment}`;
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
          return classRef(dtoPkg, collides(name) ? `${prefix}${name}` : name);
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
    return classRef(this.sharedPkg, name);
  }

  /** Classes de `shared` geradas só quando algum código as usa (as partes rodam antes do projeto). */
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
   * Tipo Java de um campo (D24). `param`: em parâmetros de path, query e header, `date-time`
   * fica `String`, porque a conversão automática do JAX-RS não aceita o `Z` do fuso.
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
