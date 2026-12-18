// Java expressions for a flow's links: where a value comes from (source), how it reaches the
// target's type (conversion) and the call guards. Used by the service and the mapper.

import {
  childrenOf,
  contextFields,
  FIXED_NODES,
  fieldRoots,
  isAncestorPath,
  NameRegistry,
  splitFieldId,
  type EndpointPlan,
  type EnumType,
  type FieldInfo,
  type FieldRef,
  type Guard,
  type GuardValue,
  type OperationModel,
  type TypeRef,
} from '@scaffbuilder/core';
import type { ApiInfo, ClassRef, JavaContext } from './context.ts';
import { JavaFile, stringLiteral } from './java.ts';
import { enumConstants, enumFrom, enumValue } from './enums.ts';
import { transformValue } from './transforms.ts';

/** List being iterated: inside it, item fields start from `item`. */
export interface Frame {
  node: string;
  /** Field of the list, such as `res:body.contas`. */
  list: string;
  item: string;
  /** Usage key (to know which parameters a method needs). */
  key: string;
}

export interface Scope {
  /** Response of each available call: expression and usage key. */
  calls: Map<string, { expr: string; key: string }>;
  /** Input parameters (`query.page`) and the body (`body`): variable. */
  inputs: Map<string, string>;
  frames: Frame[];
  /** Open lists, to name the item variables. */
  depth: number;
}

/** Why a value comes out as `null`: in English for the generated code, in Portuguese for the UI. */
export interface TodoReason {
  code: string;
  ui: string;
}

export interface Value {
  expr: string;
  type: TypeRef;
  api: ApiInfo;
  /** Path, query or header parameter (where `date-time` is `String`). */
  param?: boolean;
  /**
   * Node the data came from (`input`, `context` or a call id). Decides who answers for a value the
   * conversion cannot read: the secondary API (D23) or 400 for the request (D10).
   */
  origin?: string;
}

/** Structural conversion methods (a whole object between APIs), generated in the group's mapper. */
export class Helpers {
  readonly methods = new Map<string, { name: string; code: string }>();
  readonly names = new NameRegistry();
  /** File of the mapper, where the methods live (and their imports). */
  readonly file: JavaFile;

  constructor(file: JavaFile) {
    this.file = file;
  }
}

const NUMERIC_WIDENING: Record<string, Record<string, (v: string, file: JavaFile) => string>> = {
  Integer: {
    Long: (v) => `${v}.longValue()`,
    Double: (v) => `${v}.doubleValue()`,
    BigDecimal: (v, f) => `${f.use('java.math.BigDecimal')}.valueOf(${v})`,
  },
  Long: {
    Double: (v) => `${v}.doubleValue()`,
    BigDecimal: (v, f) => `${f.use('java.math.BigDecimal')}.valueOf(${v})`,
  },
  Float: {
    Double: (v) => `${v}.doubleValue()`,
    BigDecimal: (v, f) => `new ${f.use('java.math.BigDecimal')}(${v}.toString())`,
  },
  Double: {
    BigDecimal: (v, f) => `${f.use('java.math.BigDecimal')}.valueOf(${v})`,
  },
};

const TO_STRING = new Set(['LocalDate', 'UUID', 'Integer', 'Long', 'Double', 'Float', 'Boolean']);

/** The same failure rule written in the mapper's file (imports are per file). */
function failureIn(x: Expressions, failure: string): string {
  const [owner, method] = failure.split('::');
  const fqn = owner === 'ApiException' ? x.ctx.shared('ApiException').fqn : x.ctx.clients.find((c) => c.errors.name === owner)?.errors.fqn;
  return fqn ? `${x.file.use(fqn)}::${method}` : failure;
}

/** Conversions that may fail, from the source Java type to the target's; `t` is the value (D45). */
function failingConversion(x: Expressions, from: string, to: string, target: TypeRef, targetApi: ApiInfo): string | undefined {
  const f = x.file;
  const big = () => f.use('java.math.BigDecimal');
  if (from === 'String') {
    switch (to) {
      case 'Integer':
        return 'Integer.valueOf(t.trim())';
      case 'Long':
        return 'Long.valueOf(t.trim())';
      case 'Double':
        return 'Double.valueOf(t.trim())';
      case 'Float':
        return 'Float.valueOf(t.trim())';
      case 'BigDecimal':
        return `new ${big()}(t.trim())`;
      case 'Boolean':
        x.ctx.useShared('Transforms');
        return `${f.use(x.ctx.shared('Transforms').fqn)}.parseBoolean(t)`;
      case 'LocalDate':
        return `${f.use('java.time.LocalDate')}.parse(t.trim())`;
      case 'LocalDateTime':
        return `${f.use(x.ctx.shared('UtcDateTime').fqn)}.parse(t.trim())`;
      case 'UUID':
        return `${f.use('java.util.UUID')}.fromString(t.trim())`;
    }
    const dto = target.kind === 'named' ? targetApi.dtos.get(target.name) : undefined;
    if (dto?.form === 'enum' && (dto.type as EnumType).base === 'string') return enumFrom(dto.type as EnumType, f.use(dto.ref.fqn), 't');
    return undefined;
  }
  // Functions, so the BigDecimal import is only registered when the conversion is used.
  const narrowing: Record<string, Record<string, () => string>> = {
    BigDecimal: { Integer: () => 't.intValueExact()', Long: () => 't.longValueExact()', Double: () => 't.doubleValue()', Float: () => 't.floatValue()' },
    Long: { Integer: () => 'Math.toIntExact(t)' },
    Double: { Integer: () => `${big()}.valueOf(t).intValueExact()`, Long: () => `${big()}.valueOf(t).longValueExact()`, Float: () => 't.floatValue()' },
    Float: { Integer: () => `new ${big()}(t.toString()).intValueExact()`, Long: () => `new ${big()}(t.toString()).longValueExact()` },
  };
  return narrowing[from]?.[to]?.();
}

function ownerName(ref: TypeRef): string | undefined {
  if (ref.kind === 'array') return ownerName(ref.items);
  if (ref.kind === 'map') return ownerName(ref.values);
  return ref.kind === 'named' ? ref.name : undefined;
}

/** Chain of fields from the root to `path`. */
export function fieldChain(model: ApiInfo['model'], operation: OperationModel, side: 'req' | 'res', path: string): FieldInfo[] | undefined {
  const chain: FieldInfo[] = [];
  let current = fieldRoots(operation, side).find((r) => r.path === path || isAncestorPath(r.path, path));
  while (current && chain.length < 40) {
    chain.push(current);
    if (current.path === path) return chain;
    current = childrenOf(model, current.type, current.path)
      .filter((c) => c.path === path || isAncestorPath(c.path, path))
      .sort((a, b) => b.path.length - a.path.length)[0];
  }
  return undefined;
}

export class Expressions {
  readonly ctx: JavaContext;
  readonly endpoint: EndpointPlan;
  readonly file: JavaFile;
  readonly mapper: ClassRef;
  readonly helpers: Helpers;
  /** Keys of the sources in use (`context`, `input:query.page`, `call:call-1`, `loop:loop-1`, `item`). */
  readonly used = new Set<string>();
  private readonly principalOperation: OperationModel;

  constructor(ctx: JavaContext, endpoint: EndpointPlan, file: JavaFile, mapper: ClassRef, helpers: Helpers) {
    this.ctx = ctx;
    this.endpoint = endpoint;
    this.file = file;
    this.mapper = mapper;
    this.helpers = helpers;
    this.principalOperation = ctx.plan.principal.model.operations.find((o) => o.operationId === endpoint.operationId)!;
  }

  get nulls(): string {
    return this.file.use(this.ctx.shared('Nulls').fqn);
  }

  /**
   * `null` with a TODO in the generated code, plus a warning in the UI. The reason comes in English
   * for the code and in Portuguese for the UI.
   */
  todo(reason: TodoReason, where: string): string {
    this.ctx.warnOnce(`todo-${this.endpoint.operationId}-${where}-${reason.code}`, `${this.endpoint.operationId}: ${where} sai null no código gerado (${reason.ui}).`);
    return `null /* TODO: ${reason.code.replace(/\*\//g, '* /')} */`;
  }

  /** API and operation of a flow node. */
  node(node: string): { api: ApiInfo; operation: OperationModel } | undefined {
    if (node === FIXED_NODES.input || node === FIXED_NODES.output || node === FIXED_NODES.context) {
      return { api: this.ctx.principal, operation: this.principalOperation };
    }
    const call = this.endpoint.calls.find((c) => c.id === node);
    const api = call ? this.ctx.client(call.apiId) : undefined;
    const operation = api?.model.operations.find((o) => o.operationId === call!.operationId);
    return api && operation ? { api, operation } : undefined;
  }

  /** Java expression that reads a source field, or `undefined` (with a warning) if it can't. */
  source(ref: FieldRef, scope: Scope, where: string): Value | string {
    const principal = this.ctx.principal;
    const { side, path } = splitFieldId(ref.field);
    // Output of a transform (D10): computed here, in the scope of whoever uses it.
    if (this.endpoint.flow.transforms.some((t) => t.id === ref.node)) return transformValue(this, ref.node, scope, where);
    if (ref.node === FIXED_NODES.context) {
      this.used.add('context');
      const type = contextFields(this.principalOperation).find((f) => f.path === path)?.type ?? { kind: 'primitive', type: 'string' };
      if (path === 'request.uri') return { expr: 'context.requestUri()', type, api: principal, origin: 'context' };
      if (path === 'now') return { expr: 'context.now()', type, api: principal, origin: 'context' };
      if (path.startsWith('token.scope.')) {
        return { expr: `context.scope(${stringLiteral(path.slice('token.scope.'.length))})`, type, api: principal, origin: 'context' };
      }
      return this.todo({ code: `unknown context field ${path}`, ui: `campo de contexto desconhecido ${path}` }, where);
    }
    const info = this.node(ref.node);
    if (!info || (side !== 'req' && side !== 'res')) return this.todo({ code: `unknown source ${ref.node}`, ui: `origem ${ref.node} desconhecida` }, where);
    const chain = fieldChain(info.api.model, info.operation, side, path);
    if (!chain) return this.todo({ code: `field ${ref.field} does not exist`, ui: `campo ${ref.field} não existe` }, where);

    let expr: string | undefined;
    let start = 1;
    let param = false;
    for (let i = scope.frames.length - 1; i >= 0 && expr === undefined; i--) {
      const frame = scope.frames[i]!;
      if (frame.node !== ref.node) continue;
      const listPath = splitFieldId(frame.list).path;
      const index = chain.findIndex((s) => s.path === listPath);
      if (index < 0) continue;
      expr = frame.item;
      this.used.add(frame.key);
      start = index + 1;
      if (chain[start]?.path === `${listPath}[]`) start++;
    }
    if (expr === undefined) {
      const root = chain[0]!;
      if (ref.node === FIXED_NODES.input) {
        const variable = scope.inputs.get(root.path);
        if (!variable) return this.todo({ code: `input ${root.path} is not available`, ui: `entrada ${root.path} indisponível` }, where);
        this.used.add(`input:${root.path}`);
        expr = variable;
        param = root.path !== 'body';
      } else if (root.path === 'body') {
        const call = scope.calls.get(ref.node);
        if (!call) return this.todo({ code: `response of ${ref.node} is not available here`, ui: `resposta de ${ref.node} indisponível aqui` }, where);
        this.used.add(call.key);
        expr = call.expr;
      } else {
        return this.todo({ code: 'response headers of secondary APIs are not generated yet', ui: 'headers de resposta de secundárias ainda não são gerados' }, where);
      }
    }

    for (let i = start; i < chain.length; i++) {
      const parent = chain[i - 1]!;
      const step = chain[i]!;
      const relation = step.path.slice(parent.path.length);
      const itemStep = relation.startsWith('[]');
      if (itemStep && i !== start) return this.todo({ code: `${ref.field} is an item field outside a for-each or a paired list`, ui: `${ref.field} é campo de item fora de um "Para cada" ou de uma lista pareada` }, where);
      if (relation === '[]' || relation.startsWith('{}')) {
        return this.todo(
          relation === '[]'
            ? { code: 'list item outside a paired list', ui: 'item de lista fora de uma lista pareada' }
            : { code: 'map values are not generated yet', ui: 'valores de mapa ainda não são gerados' },
          where,
        );
      }
      if (relation.startsWith('<')) {
        const variant = step.type.kind === 'named' ? info.api.dtos.get(step.type.name) : undefined;
        if (!variant) return this.todo({ code: `variant ${step.label} has no class`, ui: `variante ${step.label} sem classe` }, where);
        expr = `${this.nulls}.as(${expr}, ${this.file.use(variant.ref.fqn)}.class)`;
        continue;
      }
      const owner = ownerName(parent.type);
      const property = owner ? this.ctx.property(info.api, owner, step.label) : undefined;
      if (!property) return this.todo({ code: `property ${step.label} is not in the DTO`, ui: `propriedade ${step.label} fora do DTO` }, where);
      expr = `${this.nulls}.get(${expr}, v -> v.${property.java}())`;
      param = false;
    }
    const last = chain[chain.length - 1]!;
    return { expr, type: last.type, api: info.api, ...(param ? { param } : {}), origin: ref.node };
  }

  /** Who answers for a value from `origin` that could not be converted: the secondary API or 400. */
  failure(origin: string | undefined): string {
    const call = origin ? this.endpoint.calls.find((c) => c.id === origin) : undefined;
    const client = call ? this.ctx.client(call.apiId) : undefined;
    return client ? `${this.file.use(client.errors.fqn)}::failure` : `${this.file.use(this.ctx.shared('ApiException').fqn)}::invalidInput`;
  }

  /** `Transforms.convert(value, t -> conversion, failure)`: the conversion that may fail, with the right error. */
  fallible(value: Value, conversion: string, failure = this.failure(value.origin)): string {
    this.ctx.useShared('Transforms');
    return `${this.file.use(this.ctx.shared('Transforms').fqn)}.convert(${value.expr}, t -> ${conversion}, ${failure})`;
  }

  /** Name of a value's Java type, without registering an import (to compare types). */
  typeKey(api: ApiInfo, ref: TypeRef, param = false): string {
    return this.ctx.javaType(api, ref, new JavaFile('scaffbuilder.key'), param);
  }

  /**
   * Converts the value to the target's type (D45): losslessly when possible, and parsing the value
   * when it comes as text (number, date, UUID, enum) or narrowing numbers. Those may fail, and the
   * failure becomes an error of whoever sent the data. What does not convert by itself comes out as
   * `null` with a TODO.
   */
  convert(value: Value, target: TypeRef, targetApi: ApiInfo, where: string, targetParam = false, depth = 0, failure?: string): string {
    const source = this.typeKey(value.api, value.type, value.param ?? false);
    const destination = this.typeKey(targetApi, target, targetParam);
    if (source === destination) return value.expr;
    const v = depth === 0 ? 'v' : `v${depth + 1}`;
    const map = (body: string) => `${this.nulls}.get(${value.expr}, ${v} -> ${body})`;
    const sourceDto = value.type.kind === 'named' ? value.api.dtos.get(value.type.name) : undefined;
    const targetDto = target.kind === 'named' ? targetApi.dtos.get(target.name) : undefined;

    if (destination === 'String') {
      if (sourceDto?.form === 'enum') {
        const from = sourceDto.type as EnumType;
        return map(from.base === 'string' ? enumValue(from, v) : `String.valueOf(${enumValue(from, v)})`);
      }
      if (source === 'LocalDateTime') return map(`${this.file.use(this.ctx.shared('UtcDateTime').fqn)}.format(${v})`);
      if (source === 'BigDecimal') return map(`${v}.toPlainString()`);
      if (TO_STRING.has(source)) return map(`${v}.toString()`);
    }
    const widen = NUMERIC_WIDENING[source]?.[destination];
    if (widen) return map(widen(v, this.file));
    if (source === 'LocalDateTime' && destination === 'LocalDate') return map(`${v}.toLocalDate()`);
    const fallible = failingConversion(this, source, destination, target, targetApi);
    if (fallible) return this.fallible(value, fallible, failure);
    if (sourceDto?.form === 'enum' && targetDto?.form === 'enum') {
      const from = sourceDto.type as EnumType;
      const to = targetDto.type as EnumType;
      if (from.base === to.base && from.values.every((x) => to.values.includes(x))) {
        return map(enumFrom(to, this.file.use(targetDto.ref.fqn), enumValue(from, v)));
      }
      return this.todo(
        {
          code: `the values of ${sourceDto.ref.name} and ${targetDto.ref.name} differ and need a value table (D42)`,
          ui: `os valores de ${sourceDto.ref.name} e ${targetDto.ref.name} são diferentes e precisam de uma tabela de valores (D42)`,
        },
        where,
      );
    }
    if (value.type.kind === 'array' && target.kind === 'array') {
      const x = depth === 0 ? 'x' : `x${depth + 1}`;
      const element = this.convert(
        { expr: x, type: value.type.items, api: value.api, ...(value.origin ? { origin: value.origin } : {}) },
        target.items,
        targetApi,
        `${where}[]`,
        false,
        depth + 1,
        failure,
      );
      if (element.startsWith('null /* TODO')) return element;
      return map(`${v}.stream().map(${x} -> ${element}).toList()`);
    }
    if (sourceDto && targetDto && (sourceDto.form === 'record' || sourceDto.form === 'class') && (targetDto.form === 'record' || targetDto.form === 'class')) {
      const method = this.structural(value.api, sourceDto.type.name, targetApi, targetDto.type.name, where, failure ?? this.failure(value.origin));
      return `${this.file.use(this.mapper.fqn)}.${method}(${value.expr})`;
    }
    return this.todo({ code: `converting ${source} to ${destination} needs a transform (D10)`, ui: `converter ${source} em ${destination} precisa de uma transformação (D10)` }, where);
  }

  /** Static method in the mapper that copies an object from another API, matching the properties by JSON name (D8). */
  private structural(sourceApi: ApiInfo, sourceName: string, targetApi: ApiInfo, targetName: string, where: string, failure: string): string {
    // One method per data source: a read failure inside the object follows the same rule.
    const key = `${sourceApi.apiId}:${sourceName}->${targetApi.apiId}:${targetName}|${failure}`;
    const existing = this.helpers.methods.get(key);
    if (existing) return existing.name;
    const sourceDto = sourceApi.dtos.get(sourceName)!;
    const targetDto = targetApi.dtos.get(targetName)!;
    const name = this.helpers.names.reserve(`convert${sourceDto.ref.name}To${targetDto.ref.name}`);
    const entry = { name, code: '' };
    this.helpers.methods.set(key, entry);
    const mapperFile = this.helpers.file;
    const nested = new Expressions(this.ctx, this.endpoint, mapperFile, this.mapper, this.helpers);
    const args = targetDto.properties.map((tp) => {
      const sp = sourceDto.properties.find((p) => p.json === tp.json);
      if (!sp) return tp.required ? `null /* TODO: ${tp.json} does not exist in ${sourceName} */` : 'null';
      return nested.convert({ expr: `source.${sp.java}()`, type: sp.type, api: sourceApi }, tp.type, targetApi, `${where}.${tp.json}`, false, 1, failureIn(nested, failure));
    });
    const sourceClass = mapperFile.use(sourceDto.ref.fqn);
    const targetClass = mapperFile.use(targetDto.ref.fqn);
    entry.code = `    /** ${sourceDto.type.name} (${sourceApi.title}) → ${targetDto.type.name}, matching the properties by JSON name. */
    public static ${targetClass} ${name}(${sourceClass} source) {
        if (source == null) {
            return null;
        }
        return new ${targetClass}(${args.length > 0 ? `\n${args.map((a) => `                ${a}`).join(',\n')})` : ')'};
    }`;
    return name;
  }

  private literal(value: GuardValue, type: TypeRef, api: ApiInfo): string {
    const dto = type.kind === 'named' ? api.dtos.get(type.name) : undefined;
    if (dto?.form === 'enum') {
      const constant = enumConstants(dto.type as EnumType).find((c) => c.value === value);
      return constant ? `${this.file.use(dto.ref.fqn)}.${constant.name}` : stringLiteral(String(value));
    }
    const java = this.typeKey(api, type);
    if (typeof value === 'boolean') return String(value);
    if (typeof value === 'number') {
      if (java === 'Long') return `${Math.trunc(value)}L`;
      if (java === 'BigDecimal') return `new ${this.file.use('java.math.BigDecimal')}("${value}")`;
      if (java === 'Double') return Number.isInteger(value) ? `${value}.0` : String(value);
      if (java === 'Float') return `${value}f`;
      return String(Math.trunc(value));
    }
    return stringLiteral(value);
  }

  /** Boolean expression of a call guard (D9). */
  guard(guard: Guard, scope: Scope, where: string): string {
    const value = this.source(guard.field, scope, where);
    if (typeof value === 'string') return 'false /* TODO: guard without a field */';
    const guards = this.file.use(this.ctx.shared('Guards').fqn);
    const java = this.typeKey(value.api, value.type, value.param ?? false);
    const comparable = java === 'String' || java === 'Integer' || java === 'Long' || java === 'Double' || java === 'Float' || java === 'BigDecimal' || java === 'Boolean' ||
      (value.type.kind === 'named' && value.api.dtos.get(value.type.name)?.form === 'enum');
    const subject = comparable ? value.expr : this.convert(value, { kind: 'primitive', type: 'string' }, value.api, where);
    const literalOf = (v: GuardValue) => (comparable ? this.literal(v, value.type, value.api) : stringLiteral(String(v)));
    const values = Array.isArray(guard.value) ? guard.value : guard.value === undefined ? [] : [guard.value];
    switch (guard.operator) {
      case 'isTrue':
        return `${guards}.isTrue(${value.expr})`;
      case 'isFalse':
        return `${guards}.isFalse(${value.expr})`;
      case 'exists':
        return `${guards}.exists(${value.expr})`;
      case 'notExists':
        return `!${guards}.exists(${value.expr})`;
      case 'equals':
        return `${guards}.equalTo(${subject}, ${literalOf(values[0]!)})`;
      case 'notEquals':
        return `!${guards}.equalTo(${subject}, ${literalOf(values[0]!)})`;
      case 'in':
        return `${guards}.in(${subject}, ${values.map(literalOf).join(', ')})`;
    }
  }
}
