// Factories de geração de código (D2).
//
// O núcleo monta um plano neutro (plan.ts) e cada alvo (linguagem + framework) implementa
// `GeneratorFactory`, que cria as partes do gerador. Um alvo novo é uma implementação nova
// desta interface; o núcleo e os outros alvos não mudam.

import type { Severity } from '../diagnostics.ts';
import type { GenerationPlan } from './plan.ts';

export interface GeneratedFile {
  /** Caminho relativo à raiz do projeto gerado, com `/`. */
  path: string;
  content: string;
}

export interface GenerationDiagnostic {
  severity: Severity;
  code: string;
  message: string;
  /** Operação da principal (fluxo) envolvida. */
  flow?: string;
  /** API envolvida. */
  api?: string;
}

/** Onde as partes do gerador registram avisos e erros. */
export interface GenerationReport {
  add(diagnostic: GenerationDiagnostic): void;
}

/** Uma parte do gerador de um alvo: DTOs, clients, endpoints, services, mappers ou projeto. */
export interface ArtifactGenerator<C> {
  generate(context: C): GeneratedFile[];
}

/**
 * Factory de um alvo. `O` são as opções do alvo (guardadas no arquivo de projeto) e `C` é o
 * contexto que as partes compartilham (nomes de classes, pacotes, tipos).
 */
export interface GeneratorFactory<O = unknown, C = unknown> {
  readonly id: string;
  readonly label: string;
  /** Opções padrão para o projeto do plano. */
  defaultOptions(plan: GenerationPlan): O;
  /** Lê opções guardadas no projeto, completando com o padrão o que faltar ou for inválido. */
  normalizeOptions(raw: unknown, plan: GenerationPlan): O;
  createContext(plan: GenerationPlan, options: O, report: GenerationReport): C;
  /** DTOs e enums. */
  createModelGenerator(): ArtifactGenerator<C>;
  /** Clients das secundárias (com autenticação e tradução de erros). */
  createClientGenerator(): ArtifactGenerator<C>;
  /** Endpoints expostos pela principal. */
  createEndpointGenerator(): ArtifactGenerator<C>;
  /** Orquestração das chamadas de cada endpoint. */
  createServiceGenerator(): ArtifactGenerator<C>;
  /** Mapeamento entre os campos. */
  createMapperGenerator(): ArtifactGenerator<C>;
  /** Build, configuração e infraestrutura compartilhada. */
  createProjectGenerator(): ArtifactGenerator<C>;
}

export interface GenerationResult {
  files: GeneratedFile[];
  diagnostics: GenerationDiagnostic[];
  /** Há erro: nada deve ser entregue. */
  blocked: boolean;
}

/**
 * Gera o projeto de um alvo. Com erro no plano (fluxo inválido, configuração inválida), não
 * gera nada. Os arquivos saem ordenados pelo caminho (D3).
 */
export function generateProject<O, C>(plan: GenerationPlan, factory: GeneratorFactory<O, C>, options: O): GenerationResult {
  const diagnostics: GenerationDiagnostic[] = [...plan.diagnostics];
  if (diagnostics.some((d) => d.severity === 'error')) return { files: [], diagnostics, blocked: true };

  const report: GenerationReport = { add: (d) => diagnostics.push(d) };
  const context = factory.createContext(plan, options, report);
  const parts = [
    factory.createModelGenerator(),
    factory.createClientGenerator(),
    factory.createEndpointGenerator(),
    factory.createServiceGenerator(),
    factory.createMapperGenerator(),
    factory.createProjectGenerator(),
  ];
  const files = new Map<string, GeneratedFile>();
  for (const part of parts) {
    for (const file of part.generate(context)) {
      if (files.has(file.path)) {
        diagnostics.push({ severity: 'error', code: 'generation-duplicate-path', message: `Dois arquivos gerados no mesmo caminho: ${file.path}.` });
        continue;
      }
      files.set(file.path, file);
    }
  }
  const blocked = diagnostics.some((d) => d.severity === 'error');
  const sorted = [...files.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { files: blocked ? [] : sorted, diagnostics, blocked };
}
