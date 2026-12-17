// Código Java das transformações (D10) e da tabela de valores de enum (D42). Cada nó é uma função
// pura: a expressão sai onde a saída é usada, no escopo de quem usa. As que podem falhar (texto
// para número, data, UUID…) transformam a falha no erro de quem mandou o dado: a tabela de erros
// da secundária (D23) ou 400, para a entrada da principal.

import {
  analyzeTransforms,
  resolveField,
  type EnumType,
  type Flow,
  type TransformAnalysis,
  type TypedValue,
  type TypeRef,
} from '@scaffbuilder/core';
import type { ApiInfo } from './context.ts';
import type { Expressions, Scope, Value } from './expressions.ts';
import { javaIdentifier, javaTypeName, stringLiteral } from './java.ts';
import { enumConstants } from './models.ts';

const cache = new WeakMap<Flow, Map<string, TransformAnalysis>>();

/** Análise do núcleo para as transformações do fluxo do endpoint (tipos, origens, destinos). */
export function transformAnalysis(x: Expressions): Map<string, TransformAnalysis> {
  const flow = x.endpoint.flow;
  let analysis = cache.get(flow);
  if (!analysis) {
    analysis = analyzeTransforms(
      flow,
      (ref) => {
        const info = x.node(ref.node);
        const field = info ? resolveField(info.api.model, info.operation, ref.field) : undefined;
        return info && field ? { apiId: info.api.apiId, model: info.api.model, type: field.type } : undefined;
      },
      { apiId: x.ctx.principal.apiId, model: x.ctx.principal.model },
    );
    cache.set(flow, analysis);
  }
  return analysis;
}

/** Conversões que podem falhar, do tipo Java de origem para o de destino; `t` é o valor. */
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
        return `${f.use(x.ctx.shared('Transforms').fqn)}.parseBoolean(t)`;
      case 'LocalDate':
        return `${f.use('java.time.LocalDate')}.parse(t.trim())`;
      case 'LocalDateTime':
        return `${f.use(x.ctx.shared('UtcDateTime').fqn)}.parse(t.trim())`;
      case 'UUID':
        return `${f.use('java.util.UUID')}.fromString(t.trim())`;
    }
    const dto = target.kind === 'named' ? targetApi.dtos.get(target.name) : undefined;
    if (dto?.form === 'enum') return `${f.use(dto.ref.fqn)}.fromValue(t)`;
    return undefined;
  }
  const narrowing: Record<string, Record<string, string>> = {
    BigDecimal: { Integer: 't.intValueExact()', Long: 't.longValueExact()', Double: 't.doubleValue()', Float: 't.floatValue()' },
    Long: { Integer: 'Math.toIntExact(t)' },
    Double: { Integer: `${big()}.valueOf(t).intValueExact()`, Long: `${big()}.valueOf(t).longValueExact()`, Float: 't.floatValue()' },
    Float: { Integer: `new ${big()}(t.toString()).intValueExact()`, Long: `new ${big()}(t.toString()).longValueExact()` },
  };
  return narrowing[from]?.[to];
}

/** Valor da spec (texto) como literal Java do tipo do destino. */
function literal(x: Expressions, raw: string, type: TypeRef, api: ApiInfo): string {
  const f = x.file;
  const dto = type.kind === 'named' ? api.dtos.get(type.name) : undefined;
  if (dto?.form === 'enum') {
    const constant = enumConstants(dto.type as EnumType).find((c) => String(c.value) === raw);
    return constant ? `${f.use(dto.ref.fqn)}.${constant.name}` : `null /* TODO: ${raw} não é valor de ${dto.ref.name} */`;
  }
  switch (x.typeKey(api, type)) {
    case 'Integer':
    case 'Boolean':
      return raw;
    case 'Long':
      return `${raw}L`;
    case 'Double':
      return `${raw}d`;
    case 'Float':
      return `${raw}f`;
    case 'BigDecimal':
      return `new ${f.use('java.math.BigDecimal')}(${stringLiteral(raw)})`;
    case 'LocalDate':
      return `${f.use('java.time.LocalDate')}.parse(${stringLiteral(raw)})`;
    case 'LocalDateTime':
      return `${f.use(x.ctx.shared('UtcDateTime').fqn)}.parse(${stringLiteral(raw)})`;
    case 'UUID':
      return `${f.use('java.util.UUID')}.fromString(${stringLiteral(raw)})`;
    default:
      return stringLiteral(raw);
  }
}

/** Quem responde por um dado inválido: a secundária de onde ele veio, ou 400 para a entrada da principal. */
function failureFor(x: Expressions, analysis: TransformAnalysis): string {
  const origin = analysis.effectiveSources[0];
  const call = origin ? x.endpoint.calls.find((c) => c.id === origin.node) : undefined;
  const client = call ? x.ctx.client(call.apiId) : undefined;
  return client ? `${x.file.use(client.errors.fqn)}::failure` : `${x.file.use(x.ctx.shared('ApiException').fqn)}::invalidInput`;
}

/** Método estático no mapper do grupo, para tabelas de valores e código livre. */
function helperMethod(x: Expressions, id: string, build: (name: string) => string): string {
  const key = `${x.endpoint.operationId}:${id}`;
  let entry = x.helpers.methods.get(key);
  if (!entry) {
    const name = x.helpers.names.reserve(`${javaIdentifier(x.endpoint.operationId)}${javaTypeName(id)}`);
    entry = { name, code: '' };
    x.helpers.methods.set(key, entry);
    entry.code = build(name);
  }
  return `${x.file.use(x.mapper.fqn)}.${entry.name}`;
}

/** Valor da saída de uma transformação, a partir das entradas no escopo atual. */
export function transformValue(x: Expressions, id: string, scope: Scope, where: string): Value | string {
  const analysis = transformAnalysis(x).get(id);
  if (!analysis) return x.todo(`a transformação ${id} não existe`, where);
  const t = analysis.transform;
  const out = analysis.output;
  const outApi = out ? x.ctx.api(out.apiId) : undefined;
  const f = x.file;
  const transforms = () => f.use(x.ctx.shared('Transforms').fqn);
  const at = `${where} (${id})`;
  const input = (port: string): Value | undefined => {
    const source = analysis.sources.get(port);
    if (!source) return undefined;
    const value = x.source(source, scope, `${at}.${port}`);
    return typeof value === 'string' ? undefined : value;
  };
  const key = (v: Value) => x.typeKey(v.api, v.type, v.param ?? false);
  const asString = (v: Value) => x.convert(v, { kind: 'primitive', type: 'string' }, x.ctx.principal, at);
  const result = (expr: string, typed: TypedValue | undefined, api: ApiInfo | undefined): Value | string =>
    typed && api ? { expr, type: typed.type, api } : x.todo(`a saída de ${id} não tem tipo`, where);
  const string: TypedValue = { apiId: x.ctx.principal.apiId, model: x.ctx.principal.model, type: { kind: 'primitive', type: 'string' } };
  const value = input('valor');

  switch (t.fn) {
    case 'convert': {
      if (!value || !out || !outApi) return x.todo(`${id} sem entrada ou sem tipo de saída`, where);
      const from = key(value);
      const to = x.typeKey(outApi, out.type);
      if (from === to) return { ...value, param: false, type: out.type, api: outApi };
      const conversion = failingConversion(x, from, to, out.type, outApi);
      if (conversion) return result(`${transforms()}.convert(${value.expr}, t -> ${conversion}, ${failureFor(x, analysis)})`, out, outApi);
      return result(x.convert(value, out.type, outApi, at), out, outApi);
    }
    case 'formatNumber': {
      if (!value) return x.todo(`${id} sem entrada`, where);
      const big = f.use('java.math.BigDecimal');
      const from = key(value);
      const decimal =
        from === 'BigDecimal'
          ? value.expr
          : from === 'String'
            ? `${transforms()}.convert(${value.expr}, t -> new ${big}(t.trim()), ${failureFor(x, analysis)})`
            : `${x.nulls}.get(${value.expr}, t -> ${from === 'Float' ? `new ${big}(t.toString())` : `${big}.valueOf(t)`})`;
      const rounding = `${f.use('java.math.RoundingMode')}.${t.rounding ?? 'HALF_EVEN'}`;
      return result(`${transforms()}.formatNumber(${decimal}, ${t.decimals ?? 2}, ${rounding})`, string, x.ctx.principal);
    }
    case 'formatDate': {
      if (!value) return x.todo(`${id} sem entrada`, where);
      // Data/hora de parâmetro chega como texto (D24): é lida antes de formatar.
      const temporal =
        key(value) === 'String'
          ? `${transforms()}.convert(${value.expr}, t -> ${f.use(x.ctx.shared('UtcDateTime').fqn)}.parse(t.trim()), ${failureFor(x, analysis)})`
          : value.expr;
      return result(`${transforms()}.formatDate(${temporal}, ${stringLiteral(t.pattern ?? 'dd/MM/yyyy')})`, string, x.ctx.principal);
    }
    case 'concat': {
      const parts = (t.inputs ?? []).map((port) => input(port)).filter((v): v is Value => !!v).map(asString);
      if (parts.length === 0) return x.todo(`${id} sem entradas`, where);
      return result(`${transforms()}.concat(${stringLiteral(t.separator ?? '')}, ${parts.join(', ')})`, string, x.ctx.principal);
    }
    case 'constant':
      if (!out || !outApi || t.value === undefined) return x.todo(`${id} sem valor ou sem tipo`, where);
      return result(literal(x, t.value, out.type, outApi), out, outApi);
    case 'default': {
      if (!value || t.value === undefined) return x.todo(`${id} sem entrada ou sem valor padrão`, where);
      const fallback = literal(x, t.value, value.type, value.api);
      return { ...value, expr: `${f.use('java.util.Objects')}.requireNonNullElse(${value.expr}, ${fallback})` };
    }
    case 'coalesce': {
      const values = (t.inputs ?? []).map((port) => input(port)).filter((v): v is Value => !!v);
      const first = values[0];
      if (!first) return x.todo(`${id} sem entradas`, where);
      const exprs = values.map((v) => x.convert(v, first.type, first.api, at, first.param ?? false));
      return { ...first, expr: exprs.length === 1 ? exprs[0]! : `${transforms()}.firstNonNull(${exprs.join(', ')})` };
    }
    case 'enumTable': {
      const from = value?.type.kind === 'named' ? value.api.dtos.get(value.type.name) : undefined;
      const to = out?.type.kind === 'named' && outApi ? outApi.dtos.get(out.type.name) : undefined;
      if (!value || from?.form !== 'enum' || to?.form !== 'enum') return x.todo(`${id} precisa de um enum na entrada e na saída (D42)`, where);
      const method = helperMethod(x, id, (name) => {
        const h = x.helpers.file;
        const source = h.use(from.ref.fqn);
        const target = h.use(to.ref.fqn);
        const targets = enumConstants(to.type as EnumType);
        const cases = enumConstants(from.type as EnumType).map((c) => {
          const mapped = t.table?.[String(c.value)];
          const constant = targets.find((d) => String(d.value) === mapped);
          return `            case ${c.name} -> ${constant ? `${target}.${constant.name}` : `null; // TODO: ${String(c.value)} sem valor na tabela`}`;
        });
        return `    /** Tabela de valores de ${id} em ${x.endpoint.operationId} (D42). */
    public static ${target} ${name}(${source} value) {
        if (value == null) {
            return null;
        }
        return switch (value) {
${cases.map((c) => (c.endsWith(';') || c.includes('// TODO') ? c : `${c};`)).join('\n')}
        };
    }`;
      });
      return result(`${method}(${value.expr})`, out, outApi);
    }
    case 'code': {
      if (!out || !outApi) return x.todo(`${id} sem tipo de saída`, where);
      if (t.language && t.language !== 'java') {
        x.ctx.report.add({ severity: 'error', code: 'java-transform-language', message: `${x.endpoint.operationId}: o código livre de ${id} está em ${t.language}; este alvo gera Java (D10).` });
        return 'null';
      }
      const ports = t.inputs ?? [];
      const values = ports.map((port) => input(port));
      const method = helperMethod(x, id, (name) => {
        const h = x.helpers.file;
        const params = ports.map((port, i) => {
          const v = values[i];
          return `${v ? x.ctx.javaType(v.api, v.type, h, v.param ?? false) : 'Object'} ${javaIdentifier(port)}`;
        });
        const code = (t.code ?? '').trim();
        let body: string;
        if (code.length === 0) {
          x.ctx.warnOnce(`code-${x.endpoint.operationId}-${id}`, `${x.endpoint.operationId}: o código livre de ${id} está vazio; o método devolve null com TODO (D10).`);
          body = `        return null; // TODO: escreva o código livre de ${id} (D10)`;
        } else {
          const statements = /\breturn\b/.test(code) || code.includes(';') ? code : `return ${code};`;
          body = statements
            .split('\n')
            .map((line) => (line.trim().length > 0 ? `        ${line}` : ''))
            .join('\n');
        }
        return `    /** Código livre de ${id} em ${x.endpoint.operationId} (D10). Erros aparecem ao compilar o projeto. */
    public static ${x.ctx.javaType(outApi, out.type, h)} ${name}(${params.join(', ')}) {
${body}
    }`;
      });
      return result(`${method}(${values.map((v) => v?.expr ?? 'null').join(', ')})`, out, outApi);
    }
  }
}
