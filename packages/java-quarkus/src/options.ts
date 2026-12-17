// Options of the Java/Quarkus target, stored in the project file (D34).

import type { GenerationPlan } from '@scaffbuilder/core';
import { isReserved, packageSegment } from './java.ts';

export type PackageLayout = 'layer' | 'feature';

export interface JavaOptions {
  groupId: string;
  artifactId: string;
  /** Root package of the generated code. */
  basePackage: string;
  /** Package layout (D21). */
  layout: PackageLayout;
  /** Includes `pom.xml`, `application.properties`, README etc. (D4): tick it only on the first generation. */
  includeInitialFiles: boolean;
  /** Observability (D37). */
  observability: 'opentelemetry' | 'none';
}

export const QUARKUS_VERSION = '3.40.2';
export const JAVA_RELEASE = 25;

export function defaultJavaOptions(plan: GenerationPlan): JavaOptions {
  return {
    groupId: 'com.example',
    artifactId: plan.principal.codeName,
    basePackage: `com.example.${packageSegment(plan.principal.codeName)}`,
    layout: 'layer',
    includeInitialFiles: true,
    observability: 'opentelemetry',
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeJavaOptions(raw: unknown, plan: GenerationPlan): JavaOptions {
  const defaults = defaultJavaOptions(plan);
  if (!isRecord(raw)) return defaults;
  return {
    groupId: typeof raw.groupId === 'string' ? raw.groupId : defaults.groupId,
    artifactId: typeof raw.artifactId === 'string' ? raw.artifactId : defaults.artifactId,
    basePackage: typeof raw.basePackage === 'string' ? raw.basePackage : defaults.basePackage,
    layout: raw.layout === 'feature' ? 'feature' : 'layer',
    includeInitialFiles: typeof raw.includeInitialFiles === 'boolean' ? raw.includeInitialFiles : defaults.includeInitialFiles,
    observability: raw.observability === 'none' ? 'none' : 'opentelemetry',
  };
}

const PACKAGE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;

/** Problems in the options, shown in the UI; each one blocks generation. */
export function optionProblems(options: JavaOptions): string[] {
  const problems: string[] = [];
  const validPackage = (value: string) => PACKAGE.test(value) && !value.split('.').some(isReserved);
  if (!validPackage(options.groupId)) problems.push(`O groupId "${options.groupId}" deve ser como com.empresa (letras minúsculas, números, _ e pontos).`);
  if (!/^[a-z][a-z0-9.-]*$/.test(options.artifactId)) problems.push(`O artifactId "${options.artifactId}" deve ter só letras minúsculas, números, pontos e hífens.`);
  if (!validPackage(options.basePackage)) problems.push(`O pacote "${options.basePackage}" não é um nome de pacote Java válido.`);
  return problems;
}
