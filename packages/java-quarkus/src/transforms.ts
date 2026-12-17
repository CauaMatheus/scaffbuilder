// Java code of the transforms (D10) and of the enum value table (D42). Each node is a pure
// function: the expression is emitted where the output is used, in the user's scope. Reading a
// number from a text (in formatNumber) may fail, and the failure becomes an error of whoever sent
// the data, as in the links' conversions (D45).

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
import type { Expressions, Scope, TodoReason, Value } from './expressions.ts';
import { javaIdentifier, javaTypeName, stringLiteral } from './java.ts';
import { enumConstants } from './models.ts';

const cache = new WeakMap<Flow, Map<string, TransformAnalysis>>();

const noInput = (id: string): TodoReason => ({ code: `${id} has no input`, ui: `${id} sem entrada` });
const noInputs = (id: string): TodoReason => ({ code: `${id} has no inputs`, ui: `${id} sem entradas` });

/** The core's analysis of the transforms in the endpoint's flow (types, sources, targets). */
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

/** Value from the project (text) as a Java literal of the target's type. */
function literal(x: Expressions, raw: string, type: TypeRef, api: ApiInfo): string {
  const f = x.file;
  const dto = type.kind === 'named' ? api.dtos.get(type.name) : undefined;
  if (dto?.form === 'enum') {
    const constant = enumConstants(dto.type as EnumType).find((c) => String(c.value) === raw);
    return constant ? `${f.use(dto.ref.fqn)}.${constant.name}` : `null /* TODO: ${raw} is not a value of ${dto.ref.name} */`;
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

/** Static method in the group's mapper, for value tables and free code. */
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

/** Value of a transform's output, from the inputs in the current scope. */
export function transformValue(x: Expressions, id: string, scope: Scope, where: string): Value | string {
  const analysis = transformAnalysis(x).get(id);
  if (!analysis) return x.todo({ code: `transform ${id} does not exist`, ui: `a transformação ${id} não existe` }, where);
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
  const origin = analysis.effectiveSources[0]?.node;
  const result = (expr: string, typed: TypedValue | undefined, api: ApiInfo | undefined): Value | string =>
    typed && api ? { expr, type: typed.type, api, ...(origin ? { origin } : {}) } : x.todo({ code: `the output of ${id} has no type`, ui: `a saída de ${id} não tem tipo` }, where);
  const string: TypedValue = { apiId: x.ctx.principal.apiId, model: x.ctx.principal.model, type: { kind: 'primitive', type: 'string' } };
  const value = input('valor');

  switch (t.fn) {
    case 'formatNumber': {
      if (!value) return x.todo(noInput(id), where);
      // The BigDecimal import is only added when the input is not a BigDecimal yet.
      const big = () => f.use('java.math.BigDecimal');
      const from = key(value);
      const decimal =
        from === 'BigDecimal'
          ? value.expr
          : from === 'String'
            ? x.fallible(value, `new ${big()}(t.trim())`)
            : `${x.nulls}.get(${value.expr}, t -> ${from === 'Float' ? `new ${big()}(t.toString())` : `${big()}.valueOf(t)`})`;
      const rounding = `${f.use('java.math.RoundingMode')}.${t.rounding ?? 'HALF_EVEN'}`;
      return result(`${transforms()}.formatNumber(${decimal}, ${t.decimals ?? 2}, ${rounding})`, string, x.ctx.principal);
    }
    case 'formatDate': {
      if (!value) return x.todo(noInput(id), where);
      // A parameter's date-time arrives as text (D24): it is parsed before formatting.
      const temporal =
        key(value) === 'String' ? x.fallible(value, `${f.use(x.ctx.shared('UtcDateTime').fqn)}.parse(t.trim())`) : value.expr;
      return result(`${transforms()}.formatDate(${temporal}, ${stringLiteral(t.pattern ?? 'dd/MM/yyyy')})`, string, x.ctx.principal);
    }
    case 'concat': {
      const parts = (t.inputs ?? []).map((port) => input(port)).filter((v): v is Value => !!v).map(asString);
      if (parts.length === 0) return x.todo(noInputs(id), where);
      return result(`${transforms()}.concat(${stringLiteral(t.separator ?? '')}, ${parts.join(', ')})`, string, x.ctx.principal);
    }
    case 'constant':
      if (!out || !outApi || t.value === undefined) return x.todo({ code: `${id} has no value or no type`, ui: `${id} sem valor ou sem tipo` }, where);
      return result(literal(x, t.value, out.type, outApi), out, outApi);
    case 'default': {
      if (!value || t.value === undefined) return x.todo({ code: `${id} has no input or no default value`, ui: `${id} sem entrada ou sem valor padrão` }, where);
      const fallback = literal(x, t.value, value.type, value.api);
      return { ...value, expr: `${f.use('java.util.Objects')}.requireNonNullElse(${value.expr}, ${fallback})` };
    }
    case 'coalesce': {
      const values = (t.inputs ?? []).map((port) => input(port)).filter((v): v is Value => !!v);
      const first = values[0];
      if (!first) return x.todo(noInputs(id), where);
      const exprs = values.map((v) => x.convert(v, first.type, first.api, at, first.param ?? false));
      return { ...first, expr: exprs.length === 1 ? exprs[0]! : `${transforms()}.firstNonNull(${exprs.join(', ')})` };
    }
    case 'enumTable': {
      const from = value?.type.kind === 'named' ? value.api.dtos.get(value.type.name) : undefined;
      const to = out?.type.kind === 'named' && outApi ? outApi.dtos.get(out.type.name) : undefined;
      if (!value || from?.form !== 'enum' || to?.form !== 'enum') return x.todo({ code: `${id} needs an enum on the input and on the output (D42)`, ui: `${id} precisa de um enum na entrada e na saída (D42)` }, where);
      const method = helperMethod(x, id, (name) => {
        const h = x.helpers.file;
        const source = h.use(from.ref.fqn);
        const target = h.use(to.ref.fqn);
        const targets = enumConstants(to.type as EnumType);
        const cases = enumConstants(from.type as EnumType).map((c) => {
          const mapped = t.table?.[String(c.value)];
          const constant = targets.find((d) => String(d.value) === mapped);
          return `            case ${c.name} -> ${constant ? `${target}.${constant.name}` : `null; // TODO: ${String(c.value)} has no value in the table`}`;
        });
        return `    /** Value table of ${id} in ${x.endpoint.operationId} (D42). */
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
      if (!out || !outApi) return x.todo({ code: `${id} has no output type`, ui: `${id} sem tipo de saída` }, where);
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
          body = `        return null; // TODO: write the free code of ${id} (D10)`;
        } else {
          const statements = /\breturn\b/.test(code) || code.includes(';') ? code : `return ${code};`;
          body = statements
            .split('\n')
            .map((line) => (line.trim().length > 0 ? `        ${line}` : ''))
            .join('\n');
        }
        return `    /** Free code of ${id} in ${x.endpoint.operationId} (D10). Errors show up when the project compiles. */
    public static ${x.ctx.javaType(outApi, out.type, h)} ${name}(${params.join(', ')}) {
${body}
    }`;
      });
      return result(`${method}(${values.map((v) => v?.expr ?? 'null').join(', ')})`, out, outApi);
    }
  }
}
