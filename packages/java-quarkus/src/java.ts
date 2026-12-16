// Utilidades de código Java: identificadores, literais e arquivos com imports.

import type { GeneratedFile } from '@scaffbuilder/core';

const RESERVED = new Set([
  'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'const', 'continue', 'default',
  'do', 'double', 'else', 'enum', 'extends', 'final', 'finally', 'float', 'for', 'goto', 'if', 'implements', 'import',
  'instanceof', 'int', 'interface', 'long', 'native', 'new', 'package', 'private', 'protected', 'public', 'return',
  'short', 'static', 'strictfp', 'super', 'switch', 'synchronized', 'this', 'throw', 'throws', 'transient', 'try',
  'void', 'volatile', 'while', 'true', 'false', 'null', 'var', 'yield', 'record', 'sealed', 'permits', 'when', '_',
]);

/** Nomes que um componente de record não pode ter (JLS 8.10.1): colidem com métodos de Object. */
export const RECORD_FORBIDDEN_COMPONENTS = ['clone', 'finalize', 'getClass', 'hashCode', 'notify', 'notifyAll', 'toString', 'wait'];

export function isReserved(word: string): boolean {
  return RESERVED.has(word);
}

function words(text: string): string[] {
  return text.split(/[^A-Za-z0-9]+/).filter((w) => w.length > 0);
}

/** `x-fapi-interaction-id` → `xFapiInteractionId`; palavras reservadas ganham `_` no fim. */
export function javaIdentifier(text: string): string {
  const parts = words(text);
  let name = parts.map((w, i) => (i === 0 ? w[0]!.toLowerCase() + w.slice(1) : w[0]!.toUpperCase() + w.slice(1))).join('');
  if (name.length === 0) name = 'value';
  if (/^[0-9]/.test(name)) name = `v${name}`;
  return isReserved(name) ? `${name}_` : name;
}

/** `credit cards-accounts` → `CreditCardsAccounts`. */
export function javaTypeName(text: string): string {
  const name = words(text)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join('');
  if (name.length === 0) return 'Type';
  return /^[0-9]/.test(name) ? `T${name}` : name;
}

/** Segmento de pacote: `core-bancario` → `corebancario`. */
export function packageSegment(text: string): string {
  let segment = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (segment.length === 0) segment = 'api';
  if (/^[0-9]/.test(segment)) segment = `p${segment}`;
  return isReserved(segment) ? `${segment}_` : segment;
}

/** Nome de constante de enum: `CONTA-CORRENTE` → `CONTA_CORRENTE`; `1` → `VALUE_1`. */
export function constantName(value: string | number | boolean): string {
  const text = String(value)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
  let name = text
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (name.length === 0) name = 'EMPTY';
  if (/^[0-9]/.test(name)) name = `VALUE_${name}`;
  return isReserved(name.toLowerCase()) ? `${name}_` : name;
}

export function stringLiteral(text: string): string {
  let out = '"';
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (char === '\\') out += '\\\\';
    else if (char === '"') out += '\\"';
    else if (char === '\n') out += '\\n';
    else if (char === '\r') out += '\\r';
    else if (char === '\t') out += '\\t';
    else if (code < 0x20 || code === 0x7f) out += `\\u${code.toString(16).padStart(4, '0')}`;
    else out += char;
  }
  return `${out}"`;
}

/** Texto para Javadoc: sem `*\/`, com no máximo `max` caracteres. */
export function docText(text: string | undefined, max = 400): string | undefined {
  if (!text) return undefined;
  const clean = text
    .replace(/\*\//g, '*&#47;')
    .replace(/@/g, '{@literal @}')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length === 0) return undefined;
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 40))}…`;
}

export function javadoc(text: string | undefined, indent = ''): string {
  const doc = docText(text);
  if (!doc) return '';
  const lines: string[] = [];
  let line = '';
  for (const word of doc.split(' ')) {
    if (line.length + word.length + 1 > 96 && line.length > 0) {
      lines.push(line);
      line = word;
    } else {
      line = line.length > 0 ? `${line} ${word}` : word;
    }
  }
  if (line.length > 0) lines.push(line);
  return `${indent}/**\n${lines.map((l) => `${indent} * ${l}`).join('\n')}\n${indent} */\n`;
}

export function indent(text: string, spaces: number): string {
  const pad = ' '.repeat(spaces);
  return text
    .split('\n')
    .map((line) => (line.length > 0 ? pad + line : line))
    .join('\n');
}

export const GENERATED_HEADER = '// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).';

/**
 * Um arquivo `.java` em construção. `use` devolve o nome a usar no código e registra o import;
 * se dois tipos tiverem o mesmo nome simples, o segundo fica com o nome completo.
 */
export class JavaFile {
  readonly pkg: string;
  private readonly names = new Map<string, string>();
  private readonly imports = new Set<string>();

  constructor(pkg: string) {
    this.pkg = pkg;
  }

  use(fqn: string): string {
    const dot = fqn.lastIndexOf('.');
    const simple = fqn.slice(dot + 1);
    const pkg = fqn.slice(0, dot);
    const known = this.names.get(simple);
    if (known === fqn) return simple;
    if (known) return fqn;
    this.names.set(simple, fqn);
    if (pkg !== this.pkg && pkg !== 'java.lang') this.imports.add(fqn);
    return simple;
  }

  /** Reserva um nome simples declarado neste arquivo, para que imports não o sombreiem. */
  reserveName(simple: string): void {
    this.names.set(simple, `${this.pkg}.${simple}`);
  }

  private importBlock(): string {
    const imports = [...this.imports].sort();
    return imports.length > 0 ? `${imports.map((i) => `import ${i};`).join('\n')}\n\n` : '';
  }

  render(body: string): string {
    return `${GENERATED_HEADER}\npackage ${this.pkg};\n\n${this.importBlock()}${body.trimEnd()}\n`;
  }

  /** `package-info.java`: as anotações do pacote vêm antes da declaração `package`. */
  renderPackageInfo(annotations: string): string {
    return `${GENERATED_HEADER}\n${annotations.trimEnd()}\npackage ${this.pkg};\n\n${this.importBlock()}`.trimEnd() + '\n';
  }
}

export function javaPath(root: 'generated' | 'main', pkg: string, className: string): string {
  return `src/${root}/java/${pkg.replace(/\./g, '/')}/${className}.java`;
}

export function javaSource(pkg: string, className: string, file: JavaFile, body: string): GeneratedFile {
  return { path: javaPath('generated', pkg, className), content: file.render(body) };
}
