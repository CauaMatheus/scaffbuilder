// Neutral type names: PascalCase, only letters, digits and `_`, starting with a letter.
// Reserved words and suffixes (such as `DTO`) are each Factory's responsibility.

/** `accounts-get_balance` → `AccountsGetBalance`; keeps inner capitals (`accountId` → `AccountId`). */
export function pascalCase(text: string): string {
  return text
    .split(/[^A-Za-z0-9]+/)
    .filter((part) => part.length > 0)
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join('');
}

/** Lowercase first letter: `GetBalance` → `getBalance`. */
export function camelCase(text: string): string {
  const pascal = pascalCase(text);
  return pascal.length > 0 ? pascal[0]!.toLowerCase() + pascal.slice(1) : pascal;
}

/** Converts a spec name into a valid type name. Names starting with a digit get a `T`. */
export function toTypeName(text: string): string {
  const pascal = pascalCase(text);
  if (pascal.length === 0) return 'Type';
  return /^[0-9]/.test(pascal) ? `T${pascal}` : pascal;
}

/**
 * Registry of names already in use. Reserving the same name twice returns the name with a numeric
 * suffix (`Pet`, `Pet2`, `Pet3`), in the order the requests arrive, which is deterministic.
 */
export class NameRegistry {
  private readonly used = new Set<string>();

  has(name: string): boolean {
    return this.used.has(name);
  }

  reserve(preferred: string): string {
    let name = preferred;
    for (let i = 2; this.used.has(name); i++) name = `${preferred}${i}`;
    this.used.add(name);
    return name;
  }
}
