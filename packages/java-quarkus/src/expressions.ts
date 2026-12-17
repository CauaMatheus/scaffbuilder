// Expressões Java para as ligações de um fluxo: de onde vem um valor (origem), como ele chega ao
// tipo do destino (conversão) e as condições das chamadas. Usado pelo service e pelo mapper.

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
import { enumConstants } from './models.ts';
import { transformValue } from './transforms.ts';

/** Lista sendo percorrida: dentro dela, campos de item começam de `item`. */
export interface Frame {
  node: string;
  /** Campo da lista, como `res:body.contas`. */
  list: string;
  item: string;
  /** Chave de uso (para saber que parâmetros um método precisa). */
  key: string;
}

export interface Scope {
  /** Resposta de cada chamada disponível: expressão e chave de uso. */
  calls: Map<string, { expr: string; key: string }>;
  /** Parâmetros de entrada (`query.page`) e o corpo (`body`): variável. */
  inputs: Map<string, string>;
  frames: Frame[];
  /** Listas abertas, para nomear as variáveis de item. */
  depth: number;
}

export interface Value {
  expr: string;
  type: TypeRef;
  api: ApiInfo;
  /** Parâmetro de path, query ou header (onde `date-time` é `String`). */
  param?: boolean;
  /**
   * Nó de onde o dado veio (`input`, `context` ou o id de uma chamada). Decide quem responde por
   * um valor que a conversão não consegue ler: a secundária (D23) ou 400 para a requisição (D10).
   */
  origin?: string;
}

/** Métodos de conversão estrutural (objeto inteiro entre APIs), gerados no mapper do grupo. */
export class Helpers {
  readonly methods = new Map<string, { name: string; code: string }>();
  readonly names = new NameRegistry();
  /** Arquivo do mapper, onde os métodos ficam (e os imports deles). */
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

/** A mesma regra de falha escrita no arquivo do mapper (os imports são por arquivo). */
function failureIn(x: Expressions, failure: string): string {
  const [owner, method] = failure.split('::');
  const fqn = owner === 'ApiException' ? x.ctx.shared('ApiException').fqn : x.ctx.clients.find((c) => c.errors.name === owner)?.errors.fqn;
  return fqn ? `${x.file.use(fqn)}::${method}` : failure;
}

/** Conversões que podem falhar, do tipo Java de origem para o de destino; `t` é o valor (D45). */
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
    if (dto?.form === 'enum' && (dto.type as EnumType).base === 'string') return `${f.use(dto.ref.fqn)}.fromValue(t)`;
    return undefined;
  }
  // Funções, para só registrar o import de BigDecimal quando a conversão é usada.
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

/** Cadeia de campos da raiz até `path`. */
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
  /** Chaves das origens usadas (`context`, `input:query.page`, `call:call-1`, `loop:loop-1`, `item`). */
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

  todo(reason: string, where: string): string {
    this.ctx.warnOnce(`todo-${this.endpoint.operationId}-${where}-${reason}`, `${this.endpoint.operationId}: ${where} sai null no código gerado (${reason}).`);
    return `null /* TODO: ${reason.replace(/\*\//g, '* /')} */`;
  }

  /** API e operação de um nó do fluxo. */
  node(node: string): { api: ApiInfo; operation: OperationModel } | undefined {
    if (node === FIXED_NODES.input || node === FIXED_NODES.output || node === FIXED_NODES.context) {
      return { api: this.ctx.principal, operation: this.principalOperation };
    }
    const call = this.endpoint.calls.find((c) => c.id === node);
    const api = call ? this.ctx.client(call.apiId) : undefined;
    const operation = api?.model.operations.find((o) => o.operationId === call!.operationId);
    return api && operation ? { api, operation } : undefined;
  }

  /** Expressão Java que lê um campo de origem, ou `undefined` (com aviso) se não der. */
  source(ref: FieldRef, scope: Scope, where: string): Value | string {
    const principal = this.ctx.principal;
    const { side, path } = splitFieldId(ref.field);
    // Saída de uma transformação (D10): calculada aqui, no escopo de quem usa.
    if (this.endpoint.flow.transforms.some((t) => t.id === ref.node)) return transformValue(this, ref.node, scope, where);
    if (ref.node === FIXED_NODES.context) {
      this.used.add('context');
      const type = contextFields(this.principalOperation).find((f) => f.path === path)?.type ?? { kind: 'primitive', type: 'string' };
      if (path === 'request.uri') return { expr: 'context.requestUri()', type, api: principal, origin: 'context' };
      if (path === 'now') return { expr: 'context.now()', type, api: principal, origin: 'context' };
      if (path.startsWith('token.scope.')) {
        return { expr: `context.scope(${stringLiteral(path.slice('token.scope.'.length))})`, type, api: principal, origin: 'context' };
      }
      return this.todo(`campo de contexto desconhecido ${path}`, where);
    }
    const info = this.node(ref.node);
    if (!info || (side !== 'req' && side !== 'res')) return this.todo(`origem ${ref.node} desconhecida`, where);
    const chain = fieldChain(info.api.model, info.operation, side, path);
    if (!chain) return this.todo(`campo ${ref.field} não existe`, where);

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
        if (!variable) return this.todo(`entrada ${root.path} indisponível`, where);
        this.used.add(`input:${root.path}`);
        expr = variable;
        param = root.path !== 'body';
      } else if (root.path === 'body') {
        const call = scope.calls.get(ref.node);
        if (!call) return this.todo(`resposta de ${ref.node} indisponível aqui`, where);
        this.used.add(call.key);
        expr = call.expr;
      } else {
        return this.todo('headers de resposta de secundárias ainda não são gerados', where);
      }
    }

    for (let i = start; i < chain.length; i++) {
      const parent = chain[i - 1]!;
      const step = chain[i]!;
      const relation = step.path.slice(parent.path.length);
      const itemStep = relation.startsWith('[]');
      if (itemStep && i !== start) return this.todo(`${ref.field} é campo de item fora de um "Para cada" ou de uma lista pareada`, where);
      if (relation === '[]' || relation.startsWith('{}')) {
        return this.todo(relation === '[]' ? 'item de lista fora de uma lista pareada' : 'valores de mapa ainda não são gerados', where);
      }
      if (relation.startsWith('<')) {
        const variant = step.type.kind === 'named' ? info.api.dtos.get(step.type.name) : undefined;
        if (!variant) return this.todo(`variante ${step.label} sem classe`, where);
        expr = `${this.nulls}.as(${expr}, ${this.file.use(variant.ref.fqn)}.class)`;
        continue;
      }
      const owner = ownerName(parent.type);
      const property = owner ? this.ctx.property(info.api, owner, step.label) : undefined;
      if (!property) return this.todo(`propriedade ${step.label} fora do DTO`, where);
      expr = `${this.nulls}.get(${expr}, v -> v.${property.java}())`;
      param = false;
    }
    const last = chain[chain.length - 1]!;
    return { expr, type: last.type, api: info.api, ...(param ? { param } : {}), origin: ref.node };
  }

  /** Quem responde por um valor de `origin` que não pôde ser convertido: a secundária ou 400. */
  failure(origin: string | undefined): string {
    const call = origin ? this.endpoint.calls.find((c) => c.id === origin) : undefined;
    const client = call ? this.ctx.client(call.apiId) : undefined;
    return client ? `${this.file.use(client.errors.fqn)}::failure` : `${this.file.use(this.ctx.shared('ApiException').fqn)}::invalidInput`;
  }

  /** `Transforms.convert(valor, t -> conversão, falha)`: a conversão que pode falhar, com o erro certo. */
  fallible(value: Value, conversion: string, failure = this.failure(value.origin)): string {
    this.ctx.useShared('Transforms');
    return `${this.file.use(this.ctx.shared('Transforms').fqn)}.convert(${value.expr}, t -> ${conversion}, ${failure})`;
  }

  /** Nome do tipo Java de um valor, sem registrar import (para comparar tipos). */
  typeKey(api: ApiInfo, ref: TypeRef, param = false): string {
    return this.ctx.javaType(api, ref, new JavaFile('scaffbuilder.chave'), param);
  }

  /**
   * Converte o valor para o tipo do destino (D45): sem perda quando dá, e lendo o valor quando ele
   * vem como texto (número, data, UUID, enum) ou estreitando números. Essas podem falhar, e a falha
   * vira erro de quem mandou o dado. O que não converte sozinho sai `null` com TODO.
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
      if (sourceDto?.form === 'enum') return map((sourceDto.type as EnumType).base === 'string' ? `${v}.value()` : `String.valueOf(${v}.value())`);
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
        return map(`${this.file.use(targetDto.ref.fqn)}.fromValue(${v}.value())`);
      }
      return this.todo(`os valores de ${sourceDto.ref.name} e ${targetDto.ref.name} são diferentes e precisam de uma tabela de valores (D42)`, where);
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
    return this.todo(`converter ${source} em ${destination} precisa de uma transformação (D10)`, where);
  }

  /** Método estático no mapper que copia um objeto de outra API casando as propriedades pelo nome no JSON (D8). */
  private structural(sourceApi: ApiInfo, sourceName: string, targetApi: ApiInfo, targetName: string, where: string, failure: string): string {
    // Um método por origem do dado: uma falha de leitura dentro do objeto segue a mesma regra.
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
      if (!sp) return tp.required ? `null /* TODO: ${tp.json} não existe em ${sourceName} */` : 'null';
      return nested.convert({ expr: `source.${sp.java}()`, type: sp.type, api: sourceApi }, tp.type, targetApi, `${where}.${tp.json}`, false, 1, failureIn(nested, failure));
    });
    const sourceClass = mapperFile.use(sourceDto.ref.fqn);
    const targetClass = mapperFile.use(targetDto.ref.fqn);
    entry.code = `    /** ${sourceDto.type.name} (${sourceApi.title}) → ${targetDto.type.name}, casando as propriedades pelo nome no JSON. */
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

  /** Expressão booleana da condição de uma chamada (D9). */
  guard(guard: Guard, scope: Scope, where: string): string {
    const value = this.source(guard.field, scope, where);
    if (typeof value === 'string') return 'false /* TODO: condição sem campo */';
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
