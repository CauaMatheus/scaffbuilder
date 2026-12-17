// Neutral text utilities.

/** `API Contas - Open Finance Brasil` → `api-contas-open-finance-brasil` (no accents, up to 48 characters). */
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
