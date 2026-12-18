// Java enums from the spec's enums (D18, D42): constant names and how to read and write the
// spec value of a constant.

import type { EnumType } from '@scaffbuilder/core';
import { constantName } from './java.ts';

export function enumConstants(type: EnumType): Array<{ name: string; value: string | number | boolean }> {
  const used = new Set<string>();
  return type.values.map((value) => {
    let name = constantName(value);
    for (let i = 2; used.has(name); i++) name = `${constantName(value)}_${i}`;
    used.add(name);
    return { name, value };
  });
}

/**
 * Text enum whose values are already Java constant names (`CDI`, `CONTA_CORRENTE`): it becomes a
 * plain enum, whose `name()` is the spec value, without a value field, constructor or factories.
 */
export function isPlainEnum(type: EnumType): boolean {
  return type.base === 'string' && type.values.length > 0 && enumConstants(type).every((c) => c.name === c.value);
}

/** Expression with the spec value of the enum constant in `expr`. */
export function enumValue(type: EnumType, expr: string): string {
  return isPlainEnum(type) ? `${expr}.name()` : `${expr}.value()`;
}

/** Expression that reads the enum `typeName` from a spec value; a value outside the enum is rejected (D42). */
export function enumFrom(type: EnumType, typeName: string, expr: string): string {
  return isPlainEnum(type) ? `${typeName}.valueOf(${expr})` : `${typeName}.fromValue(${expr})`;
}
