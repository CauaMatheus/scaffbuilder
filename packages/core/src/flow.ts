// Operations on a flow. They are pure functions: they take a flow and return another one, without
// changing the original, so that UI state (and undo, in the future) stays simple.

import type { FieldSide } from './fields.ts';
import {
  emptyFlow,
  fieldKey,
  FIXED_NODES,
  mappingId,
  type FieldRef,
  type Flow,
  type Guard,
  type Size,
  type Transform,
  type TransformFunction,
  type XY,
} from './project.ts';
import { transformDefaults, transformInputField } from './transforms.ts';

export type NodeRole = 'input' | 'output' | 'context' | 'call' | 'transform';

export function nodeRole(flow: Flow, nodeId: string): NodeRole | undefined {
  if (nodeId === FIXED_NODES.input) return 'input';
  if (nodeId === FIXED_NODES.output) return 'output';
  if (nodeId === FIXED_NODES.context) return 'context';
  if (flow.calls.some((c) => c.id === nodeId)) return 'call';
  return flow.transforms.some((t) => t.id === nodeId) ? 'transform' : undefined;
}

/** Sides whose fields are link sources in each node type. */
export const SOURCE_SIDES: Record<NodeRole, FieldSide[]> = {
  input: ['req'],
  output: [],
  context: ['ctx'],
  call: ['res'],
  transform: ['out'],
};

/** Sides whose fields are link targets in each node type. */
export const TARGET_SIDES: Record<NodeRole, FieldSide[]> = {
  input: [],
  output: ['res'],
  context: [],
  call: ['req'],
  transform: ['in'],
};

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  const { [key]: _removed, ...rest } = record;
  return rest;
}

export function addCall(flow: Flow, apiId: string, operationId: string, position: XY, loop?: string): { flow: Flow; id: string } {
  const id = `call-${flow.nextCall}`;
  return {
    id,
    flow: {
      ...flow,
      calls: [...flow.calls, { id, apiId, operationId, ...(loop ? { loop } : {}) }],
      layout: { ...flow.layout, positions: { ...flow.layout.positions, [id]: position } },
      nextCall: flow.nextCall + 1,
    },
  };
}

/** Removes a call, the links and guards that depend on it, and what it took up in the layout. */
export function removeCall(flow: Flow, nodeId: string): Flow {
  // A for-each node whose list came from this call is removed too.
  const withoutLoops = flow.loops.filter((l) => l.source.node === nodeId).reduce((f, l) => removeLoop(f, l.id), flow);
  return {
    ...withoutLoops,
    calls: withoutLoops.calls
      .filter((c) => c.id !== nodeId)
      .map((c) => (c.guard?.field.node === nodeId ? withoutGuard(c) : c)),
    loops: withoutLoops.loops.map((l) => (l.target?.node === nodeId ? { id: l.id, source: l.source } : l)),
    mappings: withoutLoops.mappings.filter((m) => m.source.node !== nodeId && m.target.node !== nodeId),
    layout: {
      positions: withoutKey(withoutLoops.layout.positions, nodeId),
      sizes: withoutLoops.layout.sizes,
      toggled: withoutKey(withoutLoops.layout.toggled, nodeId),
    },
    streamingOff: withoutLoops.streamingOff.filter((k) => !k.startsWith(`${nodeId}|`)),
  };
}

function withoutGuard<T extends { guard?: Guard }>(call: T): Omit<T, 'guard'> {
  const { guard: _guard, ...rest } = call;
  return rest;
}

/** Adds a transform node (D10) with the function's initial values. */
export function addTransform(flow: Flow, fn: TransformFunction, position: XY): { flow: Flow; id: string } {
  const id = `transform-${flow.nextTransform}`;
  return {
    id,
    flow: {
      ...flow,
      transforms: [...flow.transforms, { id, fn, ...transformDefaults(fn) }],
      layout: { ...flow.layout, positions: { ...flow.layout.positions, [id]: position } },
      nextTransform: flow.nextTransform + 1,
    },
  };
}

/** Removes a transform and the links going into and out of it. */
export function removeTransform(flow: Flow, id: string): Flow {
  return {
    ...flow,
    transforms: flow.transforms.filter((t) => t.id !== id),
    mappings: flow.mappings.filter((m) => m.source.node !== id && m.target.node !== id),
    layout: { ...flow.layout, positions: withoutKey(flow.layout.positions, id), toggled: withoutKey(flow.layout.toggled, id) },
  };
}

/** Replaces a transform's options (not the function or the id). `undefined` values are deleted. */
export function updateTransform(flow: Flow, id: string, changes: Partial<Omit<Transform, 'id' | 'fn' | 'inputs'>>): Flow {
  return {
    ...flow,
    transforms: flow.transforms.map((t) => {
      if (t.id !== id) return t;
      const next: Record<string, unknown> = { ...t, ...changes };
      for (const [key, value] of Object.entries(changes)) if (value === undefined) delete next[key];
      return next as unknown as Transform;
    }),
  };
}

/**
 * Replaces the inputs of `concat`, `coalesce` or `code`. `renamed` gives the old name of each
 * input that remains (so its links follow it); the links of the inputs that were removed are
 * deleted.
 */
export function setTransformInputs(flow: Flow, id: string, inputs: string[], renamed: Record<string, string> = {}): Flow {
  const kept = new Map(Object.entries(renamed).map(([now, before]) => [transformInputField(before), transformInputField(now)]));
  const current = new Set(inputs.map(transformInputField));
  return {
    ...flow,
    transforms: flow.transforms.map((t) => (t.id === id ? { ...t, inputs } : t)),
    mappings: flow.mappings.flatMap((m) => {
      if (m.target.node !== id) return [m];
      const field = kept.get(m.target.field) ?? m.target.field;
      if (!current.has(field)) return [];
      const target = { node: id, field };
      return [{ id: mappingId(m.source, target), source: m.source, target }];
    }),
  };
}

/** Links two fields. A target field receives only one link: the new one replaces the previous one. */
export function connect(flow: Flow, source: FieldRef, target: FieldRef): Flow {
  return {
    ...flow,
    mappings: [
      ...flow.mappings.filter((m) => !(m.target.node === target.node && m.target.field === target.field)),
      { id: mappingId(source, target), source, target },
    ],
  };
}

export function removeMapping(flow: Flow, id: string): Flow {
  return { ...flow, mappings: flow.mappings.filter((m) => m.id !== id) };
}

export function moveNode(flow: Flow, nodeId: string, position: XY): Flow {
  return { ...flow, layout: { ...flow.layout, positions: { ...flow.layout.positions, [nodeId]: position } } };
}

export function resizeNode(flow: Flow, nodeId: string, size: Size): Flow {
  return { ...flow, layout: { ...flow.layout, sizes: { ...flow.layout.sizes, [nodeId]: size } } };
}

/** Toggles the expanded/collapsed state of a field on the canvas. */
export function toggleField(flow: Flow, nodeId: string, path: string): Flow {
  const current = flow.layout.toggled[nodeId] ?? [];
  const next = current.includes(path) ? current.filter((p) => p !== path) : [...current, path];
  return { ...flow, layout: { ...flow.layout, toggled: { ...flow.layout.toggled, [nodeId]: next } } };
}

/** Creates a for-each node over the list field `source` (D9). */
export function addLoop(flow: Flow, source: FieldRef, position: XY, size: Size): { flow: Flow; id: string } {
  const id = `loop-${flow.nextLoop}`;
  return {
    id,
    flow: {
      ...flow,
      loops: [...flow.loops, { id, source }],
      layout: {
        ...flow.layout,
        positions: { ...flow.layout.positions, [id]: position },
        sizes: { ...flow.layout.sizes, [id]: size },
      },
      nextLoop: flow.nextLoop + 1,
    },
  };
}

/**
 * Removes a for-each node. The calls inside it stay in the flow, outside of it; their positions,
 * which were relative to the for-each node, become absolute.
 */
export function removeLoop(flow: Flow, loopId: string): Flow {
  const origin = flow.layout.positions[loopId] ?? { x: 0, y: 0 };
  const positions = withoutKey(flow.layout.positions, loopId);
  for (const call of flow.calls) {
    const relative = positions[call.id];
    if (call.loop === loopId && relative) positions[call.id] = { x: origin.x + relative.x, y: origin.y + relative.y };
  }
  return {
    ...flow,
    loops: flow.loops.filter((l) => l.id !== loopId),
    calls: flow.calls.map((c) => {
      if (c.loop !== loopId) return c;
      const { loop: _loop, ...rest } = c;
      return rest;
    }),
    layout: {
      positions,
      sizes: withoutKey(flow.layout.sizes, loopId),
      toggled: withoutKey(flow.layout.toggled, loopId),
    },
  };
}

export function setLoopTarget(flow: Flow, loopId: string, target: FieldRef | undefined): Flow {
  return {
    ...flow,
    loops: flow.loops.map((l) => (l.id !== loopId ? l : target ? { ...l, target } : { id: l.id, source: l.source })),
  };
}

/** Puts a call inside a for-each node (or takes it out, with `undefined`), at its new position. */
export function setCallLoop(flow: Flow, callId: string, loopId: string | undefined, position: XY): Flow {
  return {
    ...flow,
    calls: flow.calls.map((c) => {
      if (c.id !== callId) return c;
      const { loop: _loop, ...rest } = c;
      return loopId ? { ...rest, loop: loopId } : rest;
    }),
    layout: { ...flow.layout, positions: { ...flow.layout.positions, [callId]: position } },
  };
}

export function setGuard(flow: Flow, callId: string, guard: Guard | undefined): Flow {
  return {
    ...flow,
    calls: flow.calls.map((c) => (c.id !== callId ? c : guard ? { ...c, guard } : withoutGuard(c))),
  };
}

/** Turns streaming on or off for a target list (D30: on by default when possible). */
export function toggleStreaming(flow: Flow, target: FieldRef): Flow {
  const key = fieldKey(target);
  return {
    ...flow,
    streamingOff: flow.streamingOff.includes(key) ? flow.streamingOff.filter((k) => k !== key) : [...flow.streamingOff, key],
  };
}

/** Removes the calls to an API from every flow (when the spec leaves the project). */
export function dropApi(flows: Record<string, Flow>, apiId: string): Record<string, Flow> {
  return Object.fromEntries(
    Object.entries(flows).map(([key, flow]) => [
      key,
      flow.calls
        .filter((c) => c.apiId === apiId)
        .reduce((current, call) => removeCall(current, call.id), flow),
    ]),
  );
}

export function flowOrEmpty(flows: Record<string, Flow>, key: string): Flow {
  return flows[key] ?? emptyFlow();
}

/**
 * Dependencies between nodes: links, guards (the guard field must exist before the call) and
 * for-each nodes (the calls inside depend on the node that provides the list).
 */
function edgesByNode(flow: Flow): Map<string, Set<string>> {
  const next = new Map<string, Set<string>>();
  const add = (from: string, to: string) => {
    if (from === to) return;
    if (!next.has(from)) next.set(from, new Set());
    next.get(from)!.add(to);
  };
  for (const m of flow.mappings) add(m.source.node, m.target.node);
  const loops = new Map(flow.loops.map((l) => [l.id, l]));
  for (const call of flow.calls) {
    if (call.guard) add(call.guard.field.node, call.id);
    const loop = call.loop ? loops.get(call.loop) : undefined;
    if (loop) add(loop.source.node, call.id);
  }
  return next;
}

function reaches(next: Map<string, Set<string>>, from: string, to: string): boolean {
  const stack = [from];
  const seen = new Set<string>();
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (node === to) return true;
    if (seen.has(node)) continue;
    seen.add(node);
    for (const n of next.get(node) ?? []) stack.push(n);
  }
  return false;
}

/** `true` if linking `sourceNode` → `targetNode` would create a cycle (includes linking a node to itself). */
export function wouldCreateCycle(flow: Flow, sourceNode: string, targetNode: string): boolean {
  // There is a cycle if the source can already be reached from the target.
  return sourceNode === targetNode || reaches(edgesByNode(flow), targetNode, sourceNode);
}

/** Calls that are part of a cycle (only happens with hand-edited files). */
export function callsInCycles(flow: Flow): string[] {
  const next = edgesByNode(flow);
  return flow.calls.map((c) => c.id).filter((id) => [...(next.get(id) ?? [])].some((n) => reaches(next, n, id)));
}

/**
 * Stage of each call (D6): a call runs after the calls it depends on.
 * Calls in the same stage do not depend on each other and can run in parallel.
 */
export function callStages(flow: Flow): Map<string, number> {
  const ids = flow.calls.map((c) => c.id);
  const calls = new Set(ids);
  const transforms = new Set(flow.transforms.map((t) => t.id));
  const next = edgesByNode(flow);
  const dependencies = new Map<string, Set<string>>(ids.map((id) => [id, new Set()]));
  // A call depends on the calls that reach it directly or only through transforms.
  for (const from of ids) {
    const stack = [...(next.get(from) ?? [])];
    const seen = new Set<string>();
    while (stack.length > 0) {
      const to = stack.pop()!;
      if (seen.has(to)) continue;
      seen.add(to);
      if (calls.has(to)) dependencies.get(to)!.add(from);
      else if (transforms.has(to)) stack.push(...(next.get(to) ?? []));
    }
  }
  const stages = new Map<string, number>();
  const visiting = new Set<string>();
  const stageOf = (id: string): number => {
    const known = stages.get(id);
    if (known !== undefined) return known;
    if (visiting.has(id)) return 1; // cycle: reported by validation
    visiting.add(id);
    const stage = 1 + Math.max(0, ...[...dependencies.get(id)!].map(stageOf));
    visiting.delete(id);
    stages.set(id, stage);
    return stage;
  };
  for (const id of ids) stageOf(id);
  return stages;
}
