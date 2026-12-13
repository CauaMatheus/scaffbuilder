// Compara a spec da principal com o documento OpenAPI gerado pelo Quarkus (D47).
// Uso: node scripts/compare-openapi.ts <spec.yaml> <openapi.yaml gerado>
// Para obter o documento gerado: mvn package -Dquarkus.smallrye-openapi.store-schema-directory=target/openapi

import { readFileSync } from 'node:fs';
import { Diagnostics } from '../packages/core/src/diagnostics.ts';
import { readYaml } from '../packages/core/src/yaml.ts';
import { NORMALIZAÇÕES, OpenApiDiff } from './openapi-diff.ts';

export function readSpec(path: string): Record<string, unknown> {
  const diagnostics = new Diagnostics();
  const root = readYaml(readFileSync(path, 'utf8'), diagnostics);
  if (!root) throw new Error(`não foi possível ler ${path}`);
  return root;
}

export function compareOpenApi(specPath: string, generatedPath: string): string[] {
  return new OpenApiDiff(readSpec(specPath), readSpec(generatedPath)).run();
}

if (import.meta.main) {
  const [spec, generated] = process.argv.slice(2);
  if (!spec || !generated) {
    console.error('uso: node scripts/compare-openapi.ts <spec.yaml> <openapi.yaml gerado>');
    process.exit(2);
  }
  const differences = compareOpenApi(spec, generated);
  for (const line of differences) console.log(line);
  console.log(differences.length === 0 ? 'equivalentes' : `${differences.length} diferença(s)`);
  console.log(`\nNão contam como diferença:\n${NORMALIZAÇÕES.map((n) => `- ${n}`).join('\n')}`);
  process.exit(differences.length === 0 ? 0 : 1);
}
