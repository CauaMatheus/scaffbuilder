import { useSpecs } from '../state/specs.ts';
import { ApiCard } from './ApiCard.tsx';

export function Sidebar() {
  const apis = useSpecs((s) => s.apis);
  const principalId = useSpecs((s) => s.principalId);
  const principal = apis.find((a) => a.id === principalId);
  const secondaries = apis.filter((a) => a.id !== principalId);

  return (
    <aside className="flex w-88 shrink-0 flex-col gap-3 overflow-y-auto border-r border-slate-200 bg-slate-50 p-3">
      {apis.length === 0 && (
        <p className="text-sm text-slate-600">
          Arraste specs OpenAPI 3.0 (<code>.yaml</code>, <code>.yml</code> ou <code>.json</code>) para a tela, ou use
          “Adicionar specs”.
        </p>
      )}

      {principal ? (
        <div>
          <h2 className="mb-1 text-xs font-medium text-slate-500">API principal: escolha um endpoint</h2>
          <ApiCard api={principal} principal />
        </div>
      ) : (
        apis.length > 0 && (
          <p className="rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            Escolha qual API o serviço gerado vai expor: use “Tornar principal” numa delas.
          </p>
        )
      )}

      {secondaries.length > 0 && (
        <div className="flex flex-col gap-3">
          <h2 className="text-xs font-medium text-slate-500">
            {principal ? 'APIs secundárias: arraste operações para o canvas' : 'APIs carregadas'}
          </h2>
          {secondaries.map((api) => (
            <ApiCard key={api.id} api={api} principal={false} />
          ))}
        </div>
      )}
    </aside>
  );
}
