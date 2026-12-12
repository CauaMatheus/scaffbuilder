// Validação de um fluxo contra as specs atuais. É o que o canvas mostra como "problemas" e o que
// a geração de código vai exigir antes de gerar (D35: ligação quebrada bloqueia a geração).
//
// Severidades:
// - error: o fluxo não pode ser gerado (referência que não existe, ligação inválida, ciclo).
// - warning: dá para gerar, mas com TODO (D11) ou com conversão que ainda não existe.
// - info: só para chamar atenção.

import { compatibility } from './compat.ts';
import type { Severity } from './diagnostics.ts';
import {
  childrenOf,
  fieldRoots,
  isAncestorPath,
  resolveField,
  splitFieldId,
  type FieldInfo,
  type FieldSide,
} from './fields.ts';
import { callsInCycles, nodeRole, SOURCE_SIDES, TARGET_SIDES, type NodeRole } from './flow.ts';
import type { ApiModel, OperationModel } from './model.ts';
import { FIXED_NODES, type Flow, type ProjectFile, type ProjectApi } from './project.ts';

export type FlowDiagnosticCode =
  | 'flow-principal-missing'
  | 'flow-operation-missing'
  | 'call-api-missing'
  | 'call-operation-missing'
  | 'call-input-unmapped'
  | 'call-output-unused'
  | 'flow-cycle'
  | 'mapping-node-missing'
  | 'mapping-direction-invalid'
  | 'mapping-field-missing'
  | 'mapping-target-duplicate'
  | 'mapping-needs-conversion'
  | 'mapping-whole-object'
  | 'target-required-unmapped';

export interface FlowDiagnostic {
  severity: Severity;
  code: FlowDiagnosticCode;
  message: string;
  /** `operationId` da operação da principal dona do fluxo. */
  flow: string;
  node?: string;
  field?: string;
  mapping?: string;
}

export interface FlowContext {
  flowKey: string;
  flow: Flow;
  principal?: { apiId: string; model: ApiModel };
  /** Modelos de todas as APIs do projeto (`undefined` para specs que não puderam ser lidas). */
  models: Map<string, ApiModel | undefined>;
}

interface Endpoint {
  role: NodeRole;
  apiId: string;
  model: ApiModel;
  operation: OperationModel;
  title: string;
}

const MAX_DEPTH = 12;

function describeNode(endpoint: Endpoint): string {
  switch (endpoint.role) {
    case 'input':
      return 'na entrada da principal';
    case 'output':
      return 'na saída da principal';
    case 'context':
      return 'no Contexto';
    case 'call':
      return `na chamada ${endpoint.operation.operationId} (${endpoint.title})`;
  }
}

export function validateFlow(ctx: FlowContext): FlowDiagnostic[] {
  const { flowKey, flow } = ctx;
  const diagnostics: FlowDiagnostic[] = [];
  const add = (severity: Severity, code: FlowDiagnosticCode, message: string, extra: Partial<FlowDiagnostic> = {}) =>
    diagnostics.push({ severity, code, message, flow: flowKey, ...extra });

  if (!ctx.principal) {
    add('error', 'flow-principal-missing', 'O projeto não tem API principal.');
    return diagnostics;
  }
  const principalModel = ctx.principal.model;
  const principalOperation = principalModel.operations.find((o) => o.operationId === flowKey);
  if (!principalOperation) {
    add('error', 'flow-operation-missing', `A operação ${flowKey} não existe mais na API principal.`);
    return diagnostics;
  }

  // Nós e as operações que cada um representa.
  const endpoints = new Map<string, Endpoint>();
  const principalEndpoint = (role: NodeRole): Endpoint => ({
    role,
    apiId: ctx.principal!.apiId,
    model: principalModel,
    operation: principalOperation,
    title: principalModel.info.title,
  });
  endpoints.set(FIXED_NODES.input, principalEndpoint('input'));
  endpoints.set(FIXED_NODES.output, principalEndpoint('output'));
  endpoints.set(FIXED_NODES.context, principalEndpoint('context'));
  for (const call of flow.calls) {
    if (!ctx.models.has(call.apiId)) {
      add('error', 'call-api-missing', `A chamada ${call.id} usa uma API que não está mais no projeto (${call.apiId}).`, { node: call.id });
      continue;
    }
    const model = ctx.models.get(call.apiId);
    const operation = model?.operations.find((o) => o.operationId === call.operationId);
    if (!model || !operation) {
      add('error', 'call-operation-missing', `A operação ${call.operationId} não existe mais em ${model?.info.title ?? call.apiId}.`, {
        node: call.id,
      });
      continue;
    }
    endpoints.set(call.id, { role: 'call', apiId: call.apiId, model, operation, title: model.info.title });
  }

  // Ligações.
  const targets = new Map<string, string>();
  const mappedTargets = new Map<string, Set<string>>();
  const usedSources = new Set<string>();
  const wellDirected: Flow['mappings'] = [];
  for (const mapping of flow.mappings) {
    const ref = { mapping: mapping.id };
    const source = endpoints.get(mapping.source.node);
    const target = endpoints.get(mapping.target.node);
    const sourceRole = nodeRole(flow, mapping.source.node);
    const targetRole = nodeRole(flow, mapping.target.node);
    if (!sourceRole || !targetRole) {
      add('error', 'mapping-node-missing', 'Ligação com um nó que não existe no fluxo.', ref);
      continue;
    }
    if (!source || !target) continue; // a chamada já tem um erro próprio

    const sourceSide = splitFieldId(mapping.source.field).side as FieldSide;
    const targetSide = splitFieldId(mapping.target.field).side as FieldSide;
    if (!SOURCE_SIDES[sourceRole].includes(sourceSide) || !TARGET_SIDES[targetRole].includes(targetSide)) {
      add('error', 'mapping-direction-invalid', `Ligação de ${mapping.source.field} para ${mapping.target.field} vai na direção errada.`, ref);
      continue;
    }
    wellDirected.push(mapping);

    const targetKey = `${mapping.target.node}|${mapping.target.field}`;
    if (targets.has(targetKey)) {
      add('error', 'mapping-target-duplicate', `O campo ${mapping.target.field} ${describeNode(target)} recebe mais de uma ligação.`, {
        ...ref,
        node: mapping.target.node,
        field: mapping.target.field,
      });
      continue;
    }
    targets.set(targetKey, mapping.id);

    const sourceField = resolveField(source.model, source.operation, mapping.source.field);
    const targetField = resolveField(target.model, target.operation, mapping.target.field);
    if (!sourceField || !targetField) {
      const missing = !sourceField ? mapping.source : mapping.target;
      const where = endpoints.get(missing.node)!;
      add('error', 'mapping-field-missing', `O campo ${missing.field} não existe mais ${describeNode(where)}.`, {
        ...ref,
        node: missing.node,
        field: missing.field,
      });
      continue;
    }

    usedSources.add(mapping.source.node);
    if (!mappedTargets.has(mapping.target.node)) mappedTargets.set(mapping.target.node, new Set());
    mappedTargets.get(mapping.target.node)!.add(mapping.target.field);

    const compat = compatibility(
      { model: source.model, apiId: source.apiId, type: sourceField.type },
      { model: target.model, apiId: target.apiId, type: targetField.type },
    );
    if (compat === 'conversion') {
      add('warning', 'mapping-needs-conversion', `${mapping.source.field} → ${mapping.target.field} precisa de conversão.`, ref);
    } else if (compat === 'object') {
      add('info', 'mapping-whole-object', `${mapping.source.field} → ${mapping.target.field} liga objetos ou listas inteiras.`, ref);
    }
  }

  // Ligações na direção errada já foram apontadas e não entram na detecção de ciclos.
  for (const id of callsInCycles({ ...flow, mappings: wellDirected })) {
    add('error', 'flow-cycle', `A chamada ${id} depende dela mesma por meio de outras chamadas.`, { node: id });
  }

  // Campos obrigatórios sem origem (D11): saída da principal e entrada de cada chamada.
  const output = endpoints.get(FIXED_NODES.output)!;
  for (const field of unmappedRequired(output.model, fieldRoots(output.operation, 'res'), 'res', mappedTargets.get(FIXED_NODES.output))) {
    add('warning', 'target-required-unmapped', `Campo obrigatório da saída sem origem: ${field}. A geração deixa um TODO.`, {
      node: FIXED_NODES.output,
      field,
    });
  }
  for (const call of flow.calls) {
    const endpoint = endpoints.get(call.id);
    if (!endpoint) continue;
    for (const field of unmappedRequired(endpoint.model, fieldRoots(endpoint.operation, 'req'), 'req', mappedTargets.get(call.id))) {
      add('warning', 'call-input-unmapped', `Campo obrigatório sem origem ${describeNode(endpoint)}: ${field}.`, {
        node: call.id,
        field,
      });
    }
    if (!usedSources.has(call.id)) {
      add('info', 'call-output-unused', `A resposta da chamada ${call.operationId} não é usada em nenhuma ligação.`, { node: call.id });
    }
  }

  return diagnostics;
}

/**
 * Campos obrigatórios sem origem. Um objeto ligado inteiro cobre seus campos; ligado só em
 * parte, cada campo obrigatório dele precisa de origem. Uma lista ou união com algum campo
 * interno ligado conta como coberta.
 */
function unmappedRequired(model: ApiModel, roots: FieldInfo[], side: FieldSide, mapped: Set<string> | undefined): string[] {
  const targets = [...(mapped ?? [])];
  const missing: string[] = [];
  const covered = (id: string) => targets.some((t) => t === id || isAncestorPath(t, id));
  const hasMappedDescendant = (id: string) => targets.some((t) => isAncestorPath(id, t));

  const visit = (field: FieldInfo, depth: number) => {
    const id = `${side}:${field.path}`;
    if (covered(id)) return;
    if (hasMappedDescendant(id)) {
      const type = field.type;
      const isPlainObject = type.kind === 'named' && model.types.find((t) => t.name === type.name)?.kind === 'object';
      if (isPlainObject && depth < MAX_DEPTH) {
        for (const child of childrenOf(model, field.type, field.path)) if (child.required) visit(child, depth + 1);
      }
      return;
    }
    missing.push(id);
  };
  for (const root of roots) if (root.required) visit(root, 0);
  return missing;
}

/** Valida todos os fluxos do projeto. `modelOf` devolve o modelo de uma spec (ou `undefined` se ela não abriu). */
export function validateProject(
  project: Pick<ProjectFile, 'apis' | 'principalId' | 'flows'>,
  modelOf: (api: ProjectApi) => ApiModel | undefined,
): FlowDiagnostic[] {
  const models = new Map(project.apis.map((api) => [api.id, modelOf(api)]));
  const principalModel = project.principalId ? models.get(project.principalId) : undefined;
  const principal = project.principalId && principalModel ? { apiId: project.principalId, model: principalModel } : undefined;
  return Object.entries(project.flows).flatMap(([flowKey, flow]) =>
    validateFlow({ flowKey, flow, models, ...(principal ? { principal } : {}) }),
  );
}
