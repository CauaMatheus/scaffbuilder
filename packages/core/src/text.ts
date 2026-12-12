// Utilidades de texto neutras.

/** `API Contas - Open Finance Brasil` → `api-contas-open-finance-brasil` (sem acentos, até 48 caracteres). */
export function slugifyText(text: string): string {
  const slug = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
  return slug.length > 0 ? slug : 'api';
}
