// Leitura do YAML (ou JSON) de uma spec, com proteções contra documentos maliciosos:
// tamanho máximo e limite de aliases, para evitar expansão exponencial ("billion laughs").

import { LineCounter, parseDocument } from 'yaml';
import type { Diagnostics } from './diagnostics.ts';
import { isObject } from './pointer.ts';

export const MAX_SPEC_BYTES = 20 * 1024 * 1024;
const MAX_ALIAS_COUNT = 100;

export function readYaml(text: string, diagnostics: Diagnostics): Record<string, unknown> | undefined {
  if (text.length > MAX_SPEC_BYTES) {
    diagnostics.error(
      'yaml-too-large',
      `O arquivo tem ${text.length} caracteres; o limite é ${MAX_SPEC_BYTES}.`,
      '#',
    );
    return undefined;
  }

  const lineCounter = new LineCounter();
  const document = parseDocument(text, { uniqueKeys: true, prettyErrors: false, lineCounter });
  if (document.errors.length > 0) {
    for (const error of document.errors) {
      const position = lineCounter.linePos(error.pos[0]);
      const where = ` (linha ${position.line}, coluna ${position.col})`;
      diagnostics.error('yaml-syntax', `YAML inválido${where}: ${error.message}`, '#');
    }
    return undefined;
  }

  let value: unknown;
  try {
    value = document.toJS({ maxAliasCount: MAX_ALIAS_COUNT });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    diagnostics.error('yaml-syntax', `YAML inválido: ${message}`, '#');
    return undefined;
  }

  if (!isObject(value)) {
    diagnostics.error('document-not-object', 'O documento não é um objeto OpenAPI.', '#');
    return undefined;
  }
  return value;
}
