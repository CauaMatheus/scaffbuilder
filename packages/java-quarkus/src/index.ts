// Java 25 + Quarkus 3.40 target (D2): implementation of the core's Factories.

import type { GenerationPlan, GenerationReport, GeneratorFactory } from '@scaffbuilder/core';
import { ClientGenerator } from './clients.ts';
import { JavaContext } from './context.ts';
import { EndpointGenerator, MapperGenerator, ServiceGenerator } from './endpoints.ts';
import { ModelGenerator } from './models.ts';
import { defaultJavaOptions, normalizeJavaOptions, type JavaOptions } from './options.ts';
import { ProjectGenerator } from './project.ts';

export const javaQuarkusFactory: GeneratorFactory<JavaOptions, JavaContext> = {
  id: 'java-quarkus',
  label: 'Java 25 + Quarkus 3.40',
  defaultOptions: (plan: GenerationPlan) => defaultJavaOptions(plan),
  normalizeOptions: (raw: unknown, plan: GenerationPlan) => normalizeJavaOptions(raw, plan),
  createContext: (plan: GenerationPlan, options: JavaOptions, report: GenerationReport) => new JavaContext(plan, options, report),
  createModelGenerator: () => new ModelGenerator(),
  createClientGenerator: () => new ClientGenerator(),
  createEndpointGenerator: () => new EndpointGenerator(),
  createServiceGenerator: () => new ServiceGenerator(),
  createMapperGenerator: () => new MapperGenerator(),
  createProjectGenerator: () => new ProjectGenerator(),
};

export type { JavaOptions } from './options.ts';
export { JavaContext } from './context.ts';
