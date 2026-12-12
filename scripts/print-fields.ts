// Mostra a árvore de campos (endereçamento lado:caminho) de operações de uma spec.
// Uso: node scripts/print-fields.ts <spec.yaml> <operationId> [operationId…]

import { readFileSync } from 'node:fs';
import { childrenOf, fieldRoots, loadApi, type FieldInfo, type TypeRef } from '../packages/core/src/index.ts';

const [file, ...operations] = process.argv.slice(2);
if (!file) {
  console.error('Uso: node scripts/print-fields.ts <spec.yaml> <operationId> [operationId…]');
  process.exit(2);
}
const model = loadApi(readFileSync(file, 'utf8')).model;
if (!model) process.exit(1);

const format = (t: TypeRef): string =>
  t.kind === 'primitive' ? `${t.type}${t.format ? `(${t.format})` : ''}` : t.kind === 'named' ? t.name : t.kind === 'array' ? `${format(t.items)}[]` : t.kind;

function walk(field: FieldInfo, side: string, depth: number): void {
  console.log(`${'  '.repeat(depth)}${side}:${field.path} ${format(field.type)}${field.required ? ' *' : ''}`);
  if (depth > 6) return;
  for (const child of childrenOf(model!, field.type, field.path)) walk(child, side, depth + 1);
}

for (const operation of model.operations.filter((o) => operations.includes(o.operationId))) {
  console.log(`== ${operation.operationId} ${operation.method.toUpperCase()} ${operation.path}`);
  for (const root of fieldRoots(operation, 'req')) walk(root, 'req', 1);
  for (const root of fieldRoots(operation, 'res')) walk(root, 'res', 1);
}
