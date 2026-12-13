// Alvos de geração disponíveis na tela (D2). Um alvo novo é mais uma Factory nesta lista.

import type { GeneratorFactory } from '@scaffbuilder/core';
import { javaQuarkusFactory } from '@scaffbuilder/java-quarkus';

/** Cada alvo tem as próprias opções e contexto; a tela só repassa o que a Factory devolve. */
export type AnyFactory = GeneratorFactory<any, any>;

export const TARGETS: AnyFactory[] = [javaQuarkusFactory];

export function targetOf(id: string | undefined): AnyFactory {
  return TARGETS.find((t) => t.id === id) ?? TARGETS[0]!;
}
