// Generation targets available in the UI (D2). A new target is one more Factory in this list.

import type { GeneratorFactory } from '@scaffbuilder/core';
import { javaQuarkusFactory } from '@scaffbuilder/java-quarkus';

/** Each target has its own options and context; the UI just passes on what the Factory returns. */
export type AnyFactory = GeneratorFactory<any, any>;

export const TARGETS: AnyFactory[] = [javaQuarkusFactory];

export function targetOf(id: string | undefined): AnyFactory {
  return TARGETS.find((t) => t.id === id) ?? TARGETS[0]!;
}
