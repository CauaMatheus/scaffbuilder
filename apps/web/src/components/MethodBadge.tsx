import type { HttpMethod } from '@scaffbuilder/core';

const COLORS: Record<HttpMethod, string> = {
  get: 'bg-emerald-100 text-emerald-800',
  post: 'bg-sky-100 text-sky-800',
  put: 'bg-amber-100 text-amber-800',
  patch: 'bg-violet-100 text-violet-800',
  delete: 'bg-rose-100 text-rose-800',
  options: 'bg-slate-100 text-slate-700',
  head: 'bg-slate-100 text-slate-700',
  trace: 'bg-slate-100 text-slate-700',
};

export function MethodBadge({ method }: { method: HttpMethod }) {
  return (
    <span className={`inline-block w-14 shrink-0 rounded px-1 py-0.5 text-center font-mono text-[10px] font-medium ${COLORS[method]}`}>
      {method.toUpperCase()}
    </span>
  );
}
