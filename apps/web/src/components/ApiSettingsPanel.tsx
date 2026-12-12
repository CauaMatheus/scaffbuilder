import {
  DEFAULT_ERROR_RULES,
  effectiveSettings,
  suggestAuth,
  validateSettings,
  type ApiAuth,
  type ApiSettings,
  type AuthKind,
  type ErrorRule,
  type SettingsSection,
} from '@scaffbuilder/core';
import type { ReactNode } from 'react';
import { useFlows } from '../state/flows.ts';
import { modelOf, useSpecs } from '../state/specs.ts';

const AUTH_LABELS: Record<AuthKind, string> = {
  none: 'Nenhuma',
  apiKey: 'Chave de API',
  basic: 'Basic (usuário e senha)',
  bearer: 'Bearer fixo',
  clientCredentials: 'OAuth2 client credentials',
  propagate: 'Repassar o token recebido na principal',
  custom: 'TokenProvider implementado por você',
};

const SEVERITY_STYLE = { error: 'text-rose-700', warning: 'text-amber-700', info: 'text-slate-600' } as const;

/** Remove chaves `undefined`, para o arquivo de projeto guardar só o que foi escolhido. */
function clean(settings: ApiSettings): ApiSettings {
  return Object.fromEntries(Object.entries(settings).filter(([, v]) => v !== undefined)) as ApiSettings;
}

function parseNumber(text: string): number | undefined {
  const trimmed = text.trim();
  return trimmed === '' ? undefined : Number(trimmed);
}

/**
 * Painel com as configurações de uma API secundária: o que a spec não diz e a geração precisa
 * saber. Campos de texto gravam ao sair do campo, para não regravar o projeto a cada tecla.
 */
export function ApiSettingsPanel({ apiId, onClose }: { apiId: string; onClose: () => void }) {
  const apis = useSpecs((s) => s.apis);
  const principalId = useSpecs((s) => s.principalId);
  const updateSettings = useSpecs((s) => s.updateSettings);
  const flows = useFlows((s) => s.flows);
  const api = apis.find((a) => a.id === apiId);
  const model = modelOf(api);
  // A principal não tem essas configurações: ela é o contrato exposto, não uma API chamada.
  if (!api || !model || apiId === principalId) return null;

  const settings = api.settings ?? {};
  const effective = effectiveSettings(api, model);
  const suggestion = suggestAuth(model);
  const diagnostics = validateSettings({ apis, flows, ...(principalId ? { principalId } : {}) }, modelOf).filter((d) => d.api === apiId);
  const problemsOf = (section: SettingsSection) => diagnostics.filter((d) => d.section === section);
  const update = (patch: Partial<ApiSettings>) => {
    const next = clean({ ...settings, ...patch });
    updateSettings(apiId, Object.keys(next).length > 0 ? next : undefined);
  };

  const changeAuthKind = (kind: AuthKind) => {
    const base = suggestion.auth.kind === kind ? suggestion.auth : undefined;
    const auth: ApiAuth =
      kind === 'apiKey'
        ? (base ?? { kind: 'apiKey', in: 'header', name: '' })
        : kind === 'clientCredentials'
          ? (base ?? { kind: 'clientCredentials', tokenUrl: '', scopes: [] })
          : { kind };
    update({ auth });
  };

  const rules = effective.errorRules;
  const setRules = (next: ErrorRule[]) => update({ errorRules: next });
  const input = 'w-full rounded border border-slate-300 px-2 py-1 text-xs';
  const field = (value: string | number | undefined) => (value === undefined ? '' : String(value));

  return (
    <aside className="absolute inset-y-0 right-0 z-20 flex w-[440px] flex-col border-l border-slate-200 bg-white shadow-xl" aria-label="Configurações da API">
      <header className="flex items-start gap-2 border-b border-slate-200 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-medium">Configurações</h2>
          <p className="truncate text-xs text-slate-500" title={model.info.title}>
            {model.info.title}
          </p>
        </div>
        <button type="button" className="rounded px-1 text-slate-500 hover:bg-slate-100" aria-label="Fechar configurações" onClick={onClose}>
          ×
        </button>
      </header>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 text-xs">
        <Section title="Nome no código" problems={problemsOf('codeName')}>
          <input
            key={`code|${field(settings.codeName)}`}
            className={`${input} font-mono`}
            aria-label="Nome no código"
            defaultValue={field(settings.codeName)}
            placeholder={effective.codeName}
            onBlur={(e) => update({ codeName: e.currentTarget.value.trim() || undefined })}
          />
          <Help>Vira o pacote do client (por exemplo, client.{effective.codeName.replace(/-/g, '')}) e o prefixo das classes desta API quando um nome colide com o de outra (D22).</Help>
        </Section>

        <Section title="Endereço" problems={problemsOf('baseUrl')}>
          {model.servers.length > 0 && (
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="baseUrl"
                aria-label="Usar o servidor da spec"
                checked={settings.baseUrl === undefined}
                onChange={() => update({ baseUrl: undefined })}
              />
              <span>Servidor da spec</span>
              <select
                className="min-w-0 flex-1 rounded border border-slate-300 px-1 py-1"
                aria-label="Servidor da spec"
                value={settings.server ?? 0}
                disabled={settings.baseUrl !== undefined}
                onChange={(e) => update({ server: Number(e.currentTarget.value) || undefined })}
              >
                {model.servers.map((server, i) => (
                  <option key={i} value={i}>
                    {server.description ? `${server.description} — ` : ''}
                    {server.url}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="baseUrl"
              aria-label="Usar outro endereço"
              checked={settings.baseUrl !== undefined}
              onChange={() => update({ baseUrl: settings.baseUrl ?? effective.baseUrl ?? 'https://' })}
            />
            <span>Outro endereço</span>
          </label>
          {settings.baseUrl !== undefined && (
            <input
              key={`url|${settings.baseUrl}`}
              className={`${input} font-mono`}
              aria-label="Endereço próprio"
              defaultValue={settings.baseUrl}
              onBlur={(e) => update({ baseUrl: e.currentTarget.value.trim() })}
            />
          )}
          <Help>A geração usa este endereço como padrão; dá para trocar por ambiente sem regerar.</Help>
        </Section>

        <Section title="Autenticação" problems={problemsOf('auth')}>
          <select
            className={input}
            aria-label="Tipo de autenticação"
            value={effective.auth.kind}
            onChange={(e) => changeAuthKind(e.currentTarget.value as AuthKind)}
          >
            {(Object.keys(AUTH_LABELS) as AuthKind[]).map((kind) => (
              <option key={kind} value={kind}>
                {AUTH_LABELS[kind]}
              </option>
            ))}
          </select>
          {effective.authSuggested ? (
            <Help>
              <span className="font-medium text-slate-700">Sugerido pela spec.</span> {effective.authReason}
            </Help>
          ) : (
            <button type="button" className="text-left text-slate-600 underline-offset-2 hover:underline" onClick={() => update({ auth: undefined })}>
              Usar a sugestão da spec ({AUTH_LABELS[suggestion.auth.kind]})
            </button>
          )}
          {effective.auth.kind === 'apiKey' && (
            <div className="flex gap-2">
              <select
                className="rounded border border-slate-300 px-1 py-1"
                aria-label="Onde vai a chave"
                value={effective.auth.in}
                onChange={(e) => update({ auth: { ...(effective.auth as Extract<ApiAuth, { kind: 'apiKey' }>), in: e.currentTarget.value as 'header' | 'query' } })}
              >
                <option value="header">header</option>
                <option value="query">query</option>
              </select>
              <input
                key={`key|${effective.auth.name}`}
                className={`${input} font-mono`}
                aria-label="Nome do header ou parâmetro"
                placeholder="X-Api-Key"
                defaultValue={effective.auth.name}
                onBlur={(e) => update({ auth: { ...(effective.auth as Extract<ApiAuth, { kind: 'apiKey' }>), name: e.currentTarget.value.trim() } })}
              />
            </div>
          )}
          {effective.auth.kind === 'clientCredentials' && (
            <>
              <input
                key={`token|${effective.auth.tokenUrl}`}
                className={`${input} font-mono`}
                aria-label="URL de token"
                placeholder="https://auth.exemplo/token"
                defaultValue={effective.auth.tokenUrl}
                onBlur={(e) => update({ auth: { ...(effective.auth as Extract<ApiAuth, { kind: 'clientCredentials' }>), tokenUrl: e.currentTarget.value.trim() } })}
              />
              <input
                key={`scopes|${effective.auth.scopes.join(',')}`}
                className={`${input} font-mono`}
                aria-label="Escopos"
                placeholder="escopos separados por espaço"
                defaultValue={effective.auth.scopes.join(' ')}
                onBlur={(e) =>
                  update({
                    auth: {
                      ...(effective.auth as Extract<ApiAuth, { kind: 'clientCredentials' }>),
                      scopes: e.currentTarget.value.split(/[\s,]+/).filter(Boolean),
                    },
                  })
                }
              />
            </>
          )}
          {effective.secrets.length > 0 && (
            <Help>
              Segredos lidos de variáveis de ambiente: <span className="font-mono">{effective.secrets.join(', ')}</span>. Os valores nunca ficam no projeto.
            </Help>
          )}
          <label className="flex items-center gap-2">
            <input type="checkbox" aria-label="Usar certificado de cliente (mTLS)" checked={effective.mtls} onChange={(e) => update({ mtls: e.currentTarget.checked || undefined })} />
            <span>Usar certificado de cliente (mTLS)</span>
          </label>
        </Section>

        <Section title="Chamadas" problems={problemsOf('calls')}>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-slate-600">Timeout (ms)</span>
              <input
                key={`timeout|${field(settings.timeoutMs)}`}
                className={input}
                type="number"
                aria-label="Timeout em milissegundos"
                placeholder={String(effective.timeoutMs)}
                defaultValue={field(settings.timeoutMs)}
                onBlur={(e) => update({ timeoutMs: parseNumber(e.currentTarget.value) })}
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600">Chamadas simultâneas</span>
              <input
                key={`concurrency|${field(settings.concurrency)}`}
                className={input}
                type="number"
                aria-label="Limite de chamadas simultâneas"
                placeholder={String(effective.concurrency)}
                defaultValue={field(settings.concurrency)}
                onBlur={(e) => update({ concurrency: parseNumber(e.currentTarget.value) })}
              />
            </label>
          </div>
          <Help>O limite vale para o fan-out de um "Para cada" que chama esta API (D9).</Help>
        </Section>

        <Section title="DTOs" problems={[]}>
          <select
            className={input}
            aria-label="Campos dos DTOs"
            value={effective.projection}
            onChange={(e) => update({ projection: e.currentTarget.value === 'full' ? 'full' : undefined })}
          >
            <option value="used-fields">Só os campos usados nos mapeamentos (recomendado)</option>
            <option value="full">Todos os campos da spec</option>
          </select>
          <Help>Gerar só os campos usados economiza memória ao ler respostas grandes (D31).</Help>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              aria-label="Validar as respostas desta API"
              checked={effective.validateResponses}
              onChange={(e) => update({ validateResponses: e.currentTarget.checked || undefined })}
            />
            <span>Validar as respostas desta API</span>
          </label>
          <Help>Custa CPU e memória em cada resposta e deixa o serviço sensível a mudanças pequenas no contrato (D36).</Help>
        </Section>

        <Section title="Tradução de erros" problems={problemsOf('errors')}>
          <Help>Como cada erro desta API aparece na resposta da principal (D23).</Help>
          <table className="w-full">
            <thead>
              <tr className="text-left text-slate-500">
                <th className="pb-1 font-normal">Erro desta API</th>
                <th className="pb-1 font-normal">Status na principal</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rules.map((rule, i) => (
                <tr key={i}>
                  <td className="pr-2 pb-1">
                    <input
                      key={`from|${rule.from}`}
                      className={`${input} font-mono`}
                      aria-label={`Erro de origem da regra ${i + 1}`}
                      defaultValue={rule.from}
                      onBlur={(e) => setRules(rules.map((r, j) => (j === i ? { ...r, from: e.currentTarget.value.trim() } : r)))}
                    />
                  </td>
                  <td className="pr-2 pb-1">
                    <input
                      key={`to|${rule.to}`}
                      className={`${input} font-mono`}
                      type="number"
                      aria-label={`Status na principal da regra ${i + 1}`}
                      defaultValue={rule.to}
                      onBlur={(e) => setRules(rules.map((r, j) => (j === i ? { ...r, to: Number(e.currentTarget.value) } : r)))}
                    />
                  </td>
                  <td className="pb-1">
                    <button
                      type="button"
                      className="rounded px-1 text-slate-400 hover:bg-slate-100 hover:text-rose-700"
                      aria-label={`Remover regra ${i + 1}`}
                      onClick={() => setRules(rules.filter((_, j) => j !== i))}
                    >
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex gap-3">
            <button type="button" className="text-slate-700 underline-offset-2 hover:underline" onClick={() => setRules([...rules, { from: 'default', to: 500 }])}>
              Adicionar regra
            </button>
            {settings.errorRules && (
              <button type="button" className="text-slate-500 underline-offset-2 hover:underline" onClick={() => update({ errorRules: undefined })}>
                Voltar ao padrão ({DEFAULT_ERROR_RULES.map((r) => `${r.from}→${r.to}`).join(', ')})
              </button>
            )}
          </div>
          <Help>Use um status (404), uma faixa (4XX), "timeout" ou "default".</Help>
        </Section>
      </div>
    </aside>
  );
}

function Section({ title, problems, children }: { title: string; problems: Array<{ severity: 'error' | 'warning' | 'info'; message: string }>; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{title}</h3>
      {problems.map((p, i) => (
        <p key={i} className={SEVERITY_STYLE[p.severity]}>
          {p.message}
        </p>
      ))}
      {children}
    </section>
  );
}

function Help({ children }: { children: ReactNode }) {
  return <p className="text-[11px] leading-snug text-slate-500">{children}</p>;
}
