// JSON Pointer (RFC 6901), usado para identificar cada nó da spec e para resolver `$ref` internos.

export function escapeSegment(segment: string): string {
  return segment.replace(/~/g, '~0').replace(/\//g, '~1');
}

export function unescapeSegment(segment: string): string {
  return segment.replace(/~1/g, '/').replace(/~0/g, '~');
}

/** Acrescenta segmentos a um pointer: `child('#/paths', '/accounts')` → `#/paths/~1accounts`. */
export function child(pointer: string, ...segments: Array<string | number>): string {
  return segments.reduce<string>((acc, s) => `${acc}/${escapeSegment(String(s))}`, pointer);
}

/** Segmentos de um pointer no formato de `$ref` interno (`#/a/b`). `undefined` se não for interno. */
export function parseRef(ref: string): string[] | undefined {
  if (ref === '#') return [];
  if (!ref.startsWith('#/')) return undefined;
  let body: string;
  try {
    body = decodeURIComponent(ref.slice(2));
  } catch {
    return undefined;
  }
  return body.split('/').map(unescapeSegment);
}

export function get(root: unknown, segments: string[]): unknown {
  let node: unknown = root;
  for (const segment of segments) {
    if (Array.isArray(node)) {
      const index = Number(segment);
      if (!Number.isInteger(index)) return undefined;
      node = node[index];
    } else if (isObject(node)) {
      if (!Object.hasOwn(node, segment)) return undefined;
      node = node[segment];
    } else {
      return undefined;
    }
  }
  return node;
}

export function toPointer(segments: string[]): string {
  return child('#', ...segments);
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
