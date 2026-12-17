// Code generation Factories (D2).
//
// The core builds a neutral plan (plan.ts) and each target (language + framework) implements
// `GeneratorFactory`, which creates the generator's parts. A new target is a new implementation
// of this interface; the core and the other targets do not change.

import type { Severity } from '../diagnostics.ts';
import type { GenerationPlan } from './plan.ts';

export interface GeneratedFile {
  /** Path relative to the root of the generated project, with `/`. */
  path: string;
  content: string;
}

export interface GenerationDiagnostic {
  severity: Severity;
  code: string;
  message: string;
  /** Main API operation (flow) involved. */
  flow?: string;
  /** API involved. */
  api?: string;
}

/** Where the generator's parts record warnings and errors. */
export interface GenerationReport {
  add(diagnostic: GenerationDiagnostic): void;
}

/** One part of a target's generator: DTOs, clients, endpoints, services, mappers or project. */
export interface ArtifactGenerator<C> {
  generate(context: C): GeneratedFile[];
}

/**
 * Factory of a target. `O` are the target's options (stored in the project file) and `C` is the
 * context the parts share (class names, packages, types).
 */
export interface GeneratorFactory<O = unknown, C = unknown> {
  readonly id: string;
  readonly label: string;
  /** Default options for the plan's project. */
  defaultOptions(plan: GenerationPlan): O;
  /** Reads options stored in the project, filling in defaults for whatever is missing or invalid. */
  normalizeOptions(raw: unknown, plan: GenerationPlan): O;
  createContext(plan: GenerationPlan, options: O, report: GenerationReport): C;
  /** DTOs and enums. */
  createModelGenerator(): ArtifactGenerator<C>;
  /** Clients of the secondary APIs (with authentication and error translation). */
  createClientGenerator(): ArtifactGenerator<C>;
  /** Endpoints exposed by the main API. */
  createEndpointGenerator(): ArtifactGenerator<C>;
  /** Orchestration of each endpoint's calls. */
  createServiceGenerator(): ArtifactGenerator<C>;
  /** Mapping between the fields. */
  createMapperGenerator(): ArtifactGenerator<C>;
  /** Build, configuration and shared infrastructure. */
  createProjectGenerator(): ArtifactGenerator<C>;
}

export interface GenerationResult {
  files: GeneratedFile[];
  diagnostics: GenerationDiagnostic[];
  /** There is an error: nothing should be delivered. */
  blocked: boolean;
}

/**
 * Generates a target's project. With an error in the plan (invalid flow, invalid settings), it
 * generates nothing. Files come out sorted by path (D3).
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
