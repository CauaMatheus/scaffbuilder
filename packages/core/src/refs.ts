// Resolution of internal `$ref`s. External references (`other-file.yaml#/...`) are not supported
// in v1: the user drags one file at a time, and the browser has no access to its neighbors.

import type { Diagnostics } from './diagnostics.ts';
import { get, isObject, parseRef, toPointer } from './pointer.ts';

export interface Resolved {
  value: unknown;
  /** Canonical pointer of the node found (after following every `$ref`). */
  pointer: string;
}

export class Refs {
  private readonly root: Record<string, unknown>;
  private readonly diagnostics: Diagnostics;

  constructor(root: Record<string, unknown>, diagnostics: Diagnostics) {
    this.root = root;
    this.diagnostics = diagnostics;
  }

  /**
   * Follows `$ref` until it reaches a node that is not a reference. Returns `undefined` (and
   * records an error) when the reference is external, invalid, missing or forms a cycle.
   */
  follow(node: unknown, pointer: string): Resolved | undefined {
    const visited = new Set<string>();
    let value = node;
    let current = pointer;

    while (isObject(value) && typeof value.$ref === 'string') {
      const ref = value.$ref;
      const segments = parseRef(ref);
      if (segments === undefined) {
        if (ref.startsWith('#')) {
          this.diagnostics.error('ref-invalid', `Referência inválida: "${ref}".`, current);
        } else {
          this.diagnostics.error(
            'ref-external',
            `Referência externa "${ref}" não é suportada: só referências dentro do próprio arquivo (#/...).`,
            current,
          );
        }
        return undefined;
      }

      const target = toPointer(segments);
      if (visited.has(target)) {
        this.diagnostics.error('ref-cycle', `Referência circular em "${ref}".`, current);
        return undefined;
      }
      visited.add(target);

      const next = get(this.root, segments);
      if (next === undefined) {
        this.diagnostics.error('ref-not-found', `Referência "${ref}" não encontrada.`, current);
        return undefined;
      }
      value = next;
      current = target;
    }

    return { value, pointer: current };
  }
}
