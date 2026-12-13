// Anotações Java com valores aninhados (`@A(x = @B(...), y = {...})`), escritas numa linha quando
// cabem e, quando não, com um atributo por linha. Textos com quebra de linha viram text blocks.

import { stringLiteral } from './java.ts';

export type JValue =
  /** Valor já escrito em Java: `true`, `10`, `SchemaType.STRING`, `ContaDTO.class`. */
  | { k: 'lit'; text: string }
  | { k: 'str'; value: string }
  | { k: 'ann'; name: string; attrs: Array<[string, JValue]> }
  | { k: 'arr'; items: JValue[] };

const MAX_LINE = 110;

export const lit = (text: string): JValue => ({ k: 'lit', text });
export const str = (value: string): JValue => ({ k: 'str', value });
export const arr = (items: JValue[]): JValue => ({ k: 'arr', items });

/** Anotação; atributos `undefined` são omitidos. `name` já vem resolvido por `JavaFile.use`. */
export function ann(name: string, attrs: Array<[string, JValue | undefined]> = []): JValue {
  return { k: 'ann', name, attrs: attrs.filter((a): a is [string, JValue] => a[1] !== undefined) };
}

/** Atributo de texto opcional. */
export function optStr(value: string | undefined): JValue | undefined {
  return value === undefined ? undefined : str(value);
}

function inline(value: JValue): string | undefined {
  switch (value.k) {
    case 'lit':
      return value.text;
    case 'str':
      return value.value.includes('\n') ? undefined : stringLiteral(value.value);
    case 'arr': {
      const items = value.items.map(inline);
      if (items.some((i) => i === undefined)) return undefined;
      return items.length === 1 ? items[0] : `{${items.join(', ')}}`;
    }
    case 'ann': {
      if (value.attrs.length === 0) return `@${value.name}`;
      const attrs = value.attrs.map(([key, v]) => {
        const text = inline(v);
        return text === undefined ? undefined : value.attrs.length === 1 && key === 'value' ? text : `${key} = ${text}`;
      });
      if (attrs.some((a) => a === undefined)) return undefined;
      return `@${value.name}(${attrs.join(', ')})`;
    }
  }
}

/** Text block com o conteúdo recuado em `indent`; mantém o recuo relativo das linhas. */
function textBlock(value: string, indent: string): string {
  const lines = value
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => {
      let escaped = line.replace(/\\/g, '\\\\').replace(/"""/g, '\\"""');
      // Espaços no fim da linha seriam removidos pelo compilador; `\s` preserva o último.
      if (/ $/.test(escaped)) escaped = `${escaped.slice(0, -1)}\\s`;
      return escaped;
    });
  const endsWithNewline = value.endsWith('\n');
  if (endsWithNewline) lines.pop();
  const body = lines.map((line) => (line.length > 0 ? `${indent}${line}` : '')).join('\n');
  return `"""\n${body}${endsWithNewline ? `\n${indent}"""` : '"""'}`;
}

/** Escreve o valor começando numa linha já recuada em `indent` (a primeira linha não leva o recuo). */
export function render(value: JValue, indent: string, prefixLength = 0): string {
  const one = inline(value);
  if (one !== undefined && indent.length + prefixLength + one.length <= MAX_LINE) return one;
  const inner = `${indent}    `;
  switch (value.k) {
    case 'lit':
      return value.text;
    case 'str':
      return value.value.includes('\n') ? textBlock(value.value, inner) : stringLiteral(value.value);
    case 'arr':
      if (value.items.length === 1) return render(value.items[0]!, indent, prefixLength);
      return `{\n${value.items.map((item) => `${inner}${render(item, inner)}`).join(',\n')}\n${indent}}`;
    case 'ann': {
      if (value.attrs.length === 1 && value.attrs[0]![0] === 'value') {
        return `@${value.name}(${render(value.attrs[0]![1], indent, value.name.length + 2)})`;
      }
      const attrs = value.attrs.map(([key, v]) => `${inner}${key} = ${render(v, inner, key.length + 3)}`);
      return `@${value.name}(\n${attrs.join(',\n')}\n${indent})`;
    }
  }
}

/** Uma anotação por linha, cada uma recuada em `indent`. */
export function renderLines(values: JValue[], indent: string): string[] {
  return values.map((v) => `${indent}${render(v, indent)}`);
}
