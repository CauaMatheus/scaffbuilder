// Java annotations with nested values (`@A(x = @B(...), y = {...})`), written on one line when
// they fit and, otherwise, with one attribute per line. Texts with line breaks become text blocks.

import { stringLiteral } from './java.ts';

export type JValue =
  /** Value already written in Java: `true`, `10`, `SchemaType.STRING`, `ContaDTO.class`. */
  | { k: 'lit'; text: string }
  | { k: 'str'; value: string }
  | { k: 'ann'; name: string; attrs: Array<[string, JValue]> }
  | { k: 'arr'; items: JValue[] };

const MAX_LINE = 110;

export const lit = (text: string): JValue => ({ k: 'lit', text });
export const str = (value: string): JValue => ({ k: 'str', value });
export const arr = (items: JValue[]): JValue => ({ k: 'arr', items });

/** Annotation; `undefined` attributes are omitted. `name` comes already resolved by `JavaFile.use`. */
export function ann(name: string, attrs: Array<[string, JValue | undefined]> = []): JValue {
  return { k: 'ann', name, attrs: attrs.filter((a): a is [string, JValue] => a[1] !== undefined) };
}

/** Optional text attribute. */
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

/** Text block with the content indented by `indent`; keeps the lines' relative indentation. */
function textBlock(value: string, indent: string): string {
  const lines = value
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => {
      let escaped = line.replace(/\\/g, '\\\\').replace(/"""/g, '\\"""');
      // The compiler would strip trailing spaces; `\s` keeps the last one.
      if (/ $/.test(escaped)) escaped = `${escaped.slice(0, -1)}\\s`;
      return escaped;
    });
  const endsWithNewline = value.endsWith('\n');
  if (endsWithNewline) lines.pop();
  const body = lines.map((line) => (line.length > 0 ? `${indent}${line}` : '')).join('\n');
  return `"""\n${body}${endsWithNewline ? `\n${indent}"""` : '"""'}`;
}

/** Writes the value starting on a line already indented by `indent` (the first line gets no indent). */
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

/** One annotation per line, each indented by `indent`. */
export function renderLines(values: JValue[], indent: string): string[] {
  return values.map((v) => `${indent}${render(v, indent)}`);
}
