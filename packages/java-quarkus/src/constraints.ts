// Bean Validation a partir das restrições da spec (D36).

import type { ApiModel, TypeRef } from '@scaffbuilder/core';
import type { ApiInfo, JavaContext } from './context.ts';
import { stringLiteral, type JavaFile } from './java.ts';

const V = 'jakarta.validation.constraints';

/** Construções de regex do JavaScript que o `java.util.regex` não aceita. */
function javaIncompatibility(pattern: string): string | undefined {
  if (pattern.includes('[^]')) return '[^] (qualquer caractere) não existe em Java';
  if (/\\u\{/.test(pattern)) return '\\u{...} não existe em Java';
  if (/\(\?<([^=!>][^>]*)>/.test(pattern)) {
    const names = [...pattern.matchAll(/\(\?<([^=!][^>]*)>/g)].map((m) => m[1]!);
    if (names.some((n) => !/^[A-Za-z][A-Za-z0-9]*$/.test(n))) return 'nomes de grupo em Java só têm letras e números';
  }
  return undefined;
}

/**
 * Regex para `@Pattern`, que exige casar a string inteira. No OpenAPI o padrão casa em qualquer
 * posição; padrões sem `^...$` ficam entre `.*` para manter esse sentido.
 */
export function javaPattern(pattern: string): string {
  const anchored = pattern.startsWith('^') && pattern.endsWith('$') && !pattern.endsWith('\\$');
  return anchored ? pattern : `(?s).*(?:${pattern}).*`;
}

function decimal(value: number): string {
  return Number.isInteger(value) ? String(value) : String(value);
}

/**
 * Anotações de um campo. `where` só serve para a mensagem de aviso quando um `pattern` não
 * pode ser usado em Java.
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
      if (c.pattern !== undefined && ref.format !== 'date' && ref.format !== 'date-time' && ref.format !== 'uuid') {
        let problem: string | undefined;
        try {
          new RegExp(c.pattern, 'u');
          problem = javaIncompatibility(c.pattern);
        } catch {
          problem = 'não é uma regex válida';
        }
        if (problem) {
          ctx.warnOnce(`pattern-${where}`, `O pattern de ${where} foi ignorado: ${problem} (D36).`);
        } else {
          annotations.push(`@${file.use(`${V}.Pattern`)}(regexp = ${stringLiteral(javaPattern(c.pattern))})`);
        }
      }
    } else if (ref.type === 'integer') {
      if (c.minimum !== undefined) annotations.push(`@${file.use(`${V}.Min`)}(${Math.ceil(c.minimum) + (c.exclusiveMinimum ? 1 : 0)}L)`);
      if (c.maximum !== undefined) annotations.push(`@${file.use(`${V}.Max`)}(${Math.floor(c.maximum) - (c.exclusiveMaximum ? 1 : 0)}L)`);
    } else if (ref.type === 'number') {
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

/** O campo contém DTOs (objeto, união ou lista/mapa deles): a validação precisa descer (`@Valid`). */
function cascades(model: ApiModel, ref: TypeRef): boolean {
  if (ref.kind === 'array') return cascades(model, ref.items);
  if (ref.kind === 'map') return cascades(model, ref.values);
  if (ref.kind !== 'named') return false;
  const kind = model.types.find((t) => t.name === ref.name)?.kind;
  return kind === 'object' || kind === 'union';
}

/**
 * Tipo Java de um campo com as anotações dos itens de listas e mapas: restrições de valores
 * simples (`List<@Size(max = 3) String>`) e `@Valid` para itens que são DTOs (`List<@Valid XDTO>`).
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
