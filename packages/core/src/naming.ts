// Nomes neutros de tipos: PascalCase, só letras, dígitos e `_`, começando por letra.
// Palavras reservadas e sufixos (como `DTO`) são responsabilidade de cada Factory.

/** `accounts-get_balance` → `AccountsGetBalance`; preserva maiúsculas internas (`accountId` → `AccountId`). */
export function pascalCase(text: string): string {
  return text
    .split(/[^A-Za-z0-9]+/)
    .filter((part) => part.length > 0)
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join('');
}

/** Primeira letra minúscula: `GetBalance` → `getBalance`. */
export function camelCase(text: string): string {
  const pascal = pascalCase(text);
  return pascal.length > 0 ? pascal[0]!.toLowerCase() + pascal.slice(1) : pascal;
}

/** Converte um nome da spec num nome de tipo válido. Nomes que começam com dígito ganham `T`. */
export function toTypeName(text: string): string {
  const pascal = pascalCase(text);
  if (pascal.length === 0) return 'Type';
  return /^[0-9]/.test(pascal) ? `T${pascal}` : pascal;
}

/**
 * Registro de nomes já usados. Reservar o mesmo nome duas vezes devolve o nome com sufixo
 * numérico (`Pet`, `Pet2`, `Pet3`), na ordem em que os pedidos chegam, que é determinística.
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
