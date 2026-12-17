// Bean Validation from the spec's constraints (D36).
// The reasons returned here end up in warnings shown in the UI, so they stay in Portuguese.

import type { ApiModel, TypeRef } from '@scaffbuilder/core';
import type { ApiInfo, JavaContext } from './context.ts';
import { stringLiteral, type JavaFile } from './java.ts';

const V = 'jakarta.validation.constraints';

/** JavaScript regex constructs that `java.util.regex` does not accept. */
function javaIncompatibility(pattern: string): string | undefined {
  if (pattern.includes('[^]')) return '[^] (qualquer caractere) não existe em Java';
  if (/\\u\{/.test(pattern)) return '\\u{...} não existe em Java';
  if (/\(\?<([^=!>][^>]*)>/.test(pattern)) {
    const names = [...pattern.matchAll(/\(\?<([^=!][^>]*)>/g)].map((m) => m[1]!);
    if (names.some((n) => !/^[A-Za-z][A-Za-z0-9]*$/.test(n))) return 'nomes de grupo em Java só têm letras e números';
  }
  return undefined;
}

/** Formats whose Java type already validates the value; their `pattern` does not become `@Pattern`. */
const PATTERN_FREE_FORMATS = new Set(['date', 'date-time', 'uuid']);

/** Why a spec `pattern` cannot become `@Pattern`, or `undefined` if it can. */
function patternProblem(pattern: string): string | undefined {
  try {
    new RegExp(pattern, 'u');
    return javaIncompatibility(pattern);
  } catch {
    return 'não é uma regex válida';
  }
}

/** The generated `@Pattern` is the spec's `pattern` unchanged (neither adjusted nor ignored). */
export function patternKeptAsIs(ref: TypeRef): boolean {
  if (ref.kind !== 'primitive' || ref.type !== 'string' || ref.constraints?.pattern === undefined) return true;
  const pattern = ref.constraints.pattern;
  return !PATTERN_FREE_FORMATS.has(ref.format ?? '') && patternProblem(pattern) === undefined && javaPattern(pattern) === pattern;
}

/**
 * Regex for `@Pattern`, which must match the whole string. In OpenAPI the pattern matches at any
 * position; patterns without `^...$` are wrapped in `.*` to keep that meaning.
 */
export function javaPattern(pattern: string): string {
  const anchored = pattern.startsWith('^') && pattern.endsWith('$') && !pattern.endsWith('\\$');
  return anchored ? pattern : `(?s).*(?:${pattern}).*`;
}

const isInt = (value: number | undefined) => value === undefined || Number.isInteger(value);

function decimal(value: number): string {
  return Number.isInteger(value) ? String(value) : String(value);
}

/**
 * Annotations of a field. `where` is only used in the warning message when a `pattern` cannot
 * be used in Java.
 */
export function constraintAnnotations(
  ctx: JavaContext,
  model: ApiModel,
  ref: TypeRef,
  required: boolean,
  file: JavaFile,
  where: string,
): string[] {
  const annotations: string[] = [];
  if (required) annotations.push(`@${file.use(`${V}.NotNull`)}`);
  const c = 'constraints' in ref ? ref.constraints : undefined;

  if (ref.kind === 'primitive' && c) {
    if (ref.type === 'string') {
      if (c.minLength !== undefined || c.maxLength !== undefined) {
        const args = [c.minLength !== undefined ? `min = ${c.minLength}` : '', c.maxLength !== undefined ? `max = ${c.maxLength}` : ''].filter(Boolean);
        annotations.push(`@${file.use(`${V}.Size`)}(${args.join(', ')})`);
      }
      if (c.pattern !== undefined && !PATTERN_FREE_FORMATS.has(ref.format ?? '')) {
        const problem = patternProblem(c.pattern);
        if (problem) {
          ctx.warnOnce(`pattern-${where}`, `O pattern de ${where} foi ignorado: ${problem} (D36).`);
        } else {
          annotations.push(`@${file.use(`${V}.Pattern`)}(regexp = ${stringLiteral(javaPattern(c.pattern))})`);
        }
      }
    } else if (ref.type === 'integer' && !c.exclusiveMinimum && !c.exclusiveMaximum && isInt(c.minimum) && isInt(c.maximum)) {
      if (c.minimum !== undefined) annotations.push(`@${file.use(`${V}.Min`)}(${c.minimum}L)`);
      if (c.maximum !== undefined) annotations.push(`@${file.use(`${V}.Max`)}(${c.maximum}L)`);
    } else if (ref.type === 'integer' || ref.type === 'number') {
      // Exclusive (or non-integer) bounds use @DecimalMin/@DecimalMax, which keep the spec's value (D36, D47).
      if (c.minimum !== undefined) {
        annotations.push(`@${file.use(`${V}.DecimalMin`)}(value = "${decimal(c.minimum)}"${c.exclusiveMinimum ? ', inclusive = false' : ''})`);
      }
      if (c.maximum !== undefined) {
        annotations.push(`@${file.use(`${V}.DecimalMax`)}(value = "${decimal(c.maximum)}"${c.exclusiveMaximum ? ', inclusive = false' : ''})`);
      }
    }
  }
  if ((ref.kind === 'array' || ref.kind === 'map') && c && (c.minItems !== undefined || c.maxItems !== undefined)) {
    const args = [c.minItems !== undefined ? `min = ${c.minItems}` : '', c.maxItems !== undefined ? `max = ${c.maxItems}` : ''].filter(Boolean);
    annotations.push(`@${file.use(`${V}.Size`)}(${args.join(', ')})`);
  }
  // Em listas e mapas, o @Valid vai no tipo do item (List<@Valid XDTO>), ver annotatedType.
  if (ref.kind === 'named' && cascades(model, ref)) annotations.push(`@${file.use('jakarta.validation.Valid')}`);
  return annotations;
}

/** The field holds DTOs (object, union, or a list/map of them): validation must cascade (`@Valid`). */
function cascades(model: ApiModel, ref: TypeRef): boolean {
  if (ref.kind === 'array') return cascades(model, ref.items);
  if (ref.kind === 'map') return cascades(model, ref.values);
  if (ref.kind !== 'named') return false;
  const kind = model.types.find((t) => t.name === ref.name)?.kind;
  return kind === 'object' || kind === 'union';
}

/**
 * Java type of a field with the annotations of list and map items: constraints on simple values
 * (`List<@Size(max = 3) String>`) and `@Valid` for items that are DTOs (`List<@Valid XDTO>`).
 */
export function annotatedType(ctx: JavaContext, api: ApiInfo, ref: TypeRef, file: JavaFile, where: string, param = false): string {
  if (ref.kind !== 'array' && ref.kind !== 'map') return ctx.javaType(api, ref, file, param);
  const inner = ref.kind === 'array' ? ref.items : ref.values;
  const annotations = [
    ...(inner.kind === 'primitive' && inner.constraints ? constraintAnnotations(ctx, api.model, inner, false, file, `${where}[]`) : []),
    ...(inner.kind === 'named' && cascades(api.model, inner) ? [`@${file.use('jakarta.validation.Valid')}`] : []),
  ];
  const element = `${annotations.length > 0 ? `${annotations.join(' ')} ` : ''}${annotatedType(ctx, api, inner, file, `${where}[]`, param)}`;
  return ref.kind === 'array' ? `${file.use('java.util.List')}<${element}>` : `${file.use('java.util.Map')}<String, ${element}>`;
}
