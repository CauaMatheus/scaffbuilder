// Code of the flows of a main API group: service (call order, for-each loops, guards), hooks and
// mapper. The three come out together because the service calls the mapper's methods with the
// same variable names the mapper receives.

import {
  childrenOf,
  isAncestorPath,
  NameRegistry,
  splitFieldId,
  type ArrayPairing,
  type CallPlan,
  type EndpointPlan,
  type FieldInfo,
  type GeneratedFile,
  type LoopPlan,
  type Mapping,
  type OperationModel,
} from '@scaffbuilder/core';
import type { ApiInfo, ClientInfo, GroupInfo, JavaContext } from './context.ts';
import { Expressions, fieldChain, Helpers, type Scope } from './expressions.ts';
import { constantName, javaIdentifier, javaSource, javaTypeName, JavaFile, stringLiteral } from './java.ts';
import { clientMethod, endpointSignature, paramKey, paramsRecord, type EndpointSignature } from './operations.ts';
import { streamingPlan, streamMethodName, type StreamingPlan } from './streaming.ts';

export interface GroupCode {
  service: GeneratedFile;
  hooks: GeneratedFile;
  defaultHooks: GeneratedFile;
  mapper: GeneratedFile;
}

const cache = new WeakMap<JavaContext, Map<string, GroupCode>>();

export function groupCode(ctx: JavaContext, group: GroupInfo): GroupCode {
  if (!cache.has(ctx)) cache.set(ctx, new Map());
  const known = cache.get(ctx)!.get(group.plan.name);
  if (known) return known;
  const code = new GroupWriter(ctx, group).write();
  cache.get(ctx)!.set(group.plan.name, code);
  return code;
}

/** `call-1` → `call1`; `loop-2` → `loop2`. */
function variable(id: string): string {
  return javaIdentifier(id);
}

function pad(level: number): string {
  return ' '.repeat(level * 4);
}

const RS = 'org.jboss.resteasy.reactive.RestResponse';

class GroupWriter {
  private readonly ctx: JavaContext;
  private readonly group: GroupInfo;
  private readonly serviceFile: JavaFile;
  private readonly mapperFile: JavaFile;
  private readonly hooksFile: JavaFile;
  private readonly helpers: Helpers;
  private readonly hookNames = new NameRegistry();
  private readonly mapperNames = new NameRegistry();
  private readonly serviceMethods: string[] = [];
  private readonly hookMethods: string[] = [];
  private readonly mapperMembers: string[] = [];
  private readonly constants: string[] = [];
  private readonly clients = new Map<string, { client: ClientInfo; field: string }>();
  private readonly fieldNames = new NameRegistry();
  private needsParallel = false;
  private needsJsonStreams = false;
  private needsResponseValidator = false;

  constructor(ctx: JavaContext, group: GroupInfo) {
    this.ctx = ctx;
    this.group = group;
    this.serviceFile = new JavaFile(group.service.pkg);
    this.serviceFile.reserveName(group.service.name);
    this.mapperFile = new JavaFile(group.mapper.pkg);
    this.mapperFile.reserveName(group.mapper.name);
    this.hooksFile = new JavaFile(group.hooks.pkg);
    this.hooksFile.reserveName(group.hooks.name);
    this.helpers = new Helpers(this.mapperFile);
    for (const name of ['beforeCall', 'afterCall']) this.hookNames.reserve(name);
    for (const name of ['mapper', 'hooks', 'parallel', 'outputValidator', 'responseValidator', 'jsonStreams']) this.fieldNames.reserve(name);
  }

  write(): GroupCode {
    for (const endpoint of this.group.endpoints) {
      if (endpoint.implemented) this.implemented(endpoint);
      else this.notImplemented(endpoint);
    }
    return {
      service: this.serviceSource(),
      hooks: this.hooksSource(),
      defaultHooks: this.defaultHooksSource(),
      mapper: this.mapperSource(),
    };
  }

  // ---------------------------------------------------------------- signatures

  private use(fqn: string, file = this.serviceFile): string {
    return file.use(fqn);
  }

  private shared(name: Parameters<JavaContext['shared']>[0], file = this.serviceFile): string {
    return file.use(this.ctx.shared(name).fqn);
  }

  private responseType(sig: EndpointSignature, file: JavaFile): string {
    return sig.response ? this.ctx.javaType(this.ctx.principal, sig.response, file) : 'Void';
  }

  /** Context, the parameters record (D49) and the body: the same signature in the resource, the service and the hooks. */
  private parameters(sig: EndpointSignature, file: JavaFile): string[] {
    const params = [`${this.shared('RequestContext', file)} context`];
    const record = paramsRecord(this.ctx, sig.operation.operationId);
    if (record) params.push(`${file.use(record.ref.fqn)} params`);
    if (sig.body) params.push(`${this.ctx.javaType(this.ctx.principal, sig.body.type, file)} ${sig.body.java}`);
    return params;
  }

  private arguments(sig: EndpointSignature): string[] {
    const record = paramsRecord(this.ctx, sig.operation.operationId);
    return ['context', ...(record ? ['params'] : []), ...(sig.body ? [sig.body.java] : [])];
  }

  private signatureBlock(params: string[]): string {
    return params.length > 2 ? `(\n${params.map((p) => `            ${p}`).join(',\n')})` : `(${params.join(', ')})`;
  }

  // ---------------------------------------------------------------- without a flow (D11)

  private notImplemented(endpoint: EndpointPlan): void {
    const sig = endpointSignature(this.ctx, endpoint.operationId);
    const hook = this.hookNames.reserve(sig.name);
    const restResponse = this.use(RS);
    const hooksResponse = this.use(RS, this.hooksFile);
    this.hookMethods.push(`    /**
     * ${endpoint.operationId} has no flow in scaffbuilder and answers 501 (D11). Implement it here,
     * in a bean in src/main, or draw the flow and generate again.
     */
    default ${hooksResponse}<${this.responseType(sig, this.hooksFile)}> ${hook}${this.signatureBlock(this.parameters(sig, this.hooksFile))} {
        throw ${this.shared('ApiException', this.hooksFile)}.notImplemented(${stringLiteral(endpoint.operationId)});
    }`);
    this.serviceMethods.push(`    public ${restResponse}<${this.responseType(sig, this.serviceFile)}> ${sig.name}${this.signatureBlock(this.parameters(sig, this.serviceFile))} {
        return hooks.${hook}(${this.arguments(sig).join(', ')});
    }`);
  }

  // ---------------------------------------------------------------- with a flow

  private implemented(endpoint: EndpointPlan): void {
    const ctx = this.ctx;
    const sig = endpointSignature(ctx, endpoint.operationId);
    const x = new Expressions(ctx, endpoint, this.serviceFile, this.group.mapper, this.helpers);
    const scope: Scope = { calls: new Map(), inputs: this.inputs(sig), frames: [], depth: 0 };
    const lines: string[] = [];
    const loops = new Map(endpoint.loops.map((l) => [l.id, l]));
    const calls = new Map(endpoint.calls.map((c) => [c.id, c]));
    const records = new Map<string, string>();
    for (const loop of endpoint.loops) if (loop.stages.length > 0) records.set(loop.id, this.loopRecord(endpoint, sig, loop));

    const streaming = streamingPlan(ctx, endpoint);

    endpoint.stages.forEach((units, index) => {
      lines.push(`        // Stage ${index + 1}${units.length > 1 ? ': in parallel' : ''}`);
      const emitted = units.map((unit) =>
        unit.kind === 'call'
          ? this.callUnit(endpoint, calls.get(unit.id)!, x, scope, 2, unit.id === streaming?.call.id)
          : this.loopUnit(endpoint, loops.get(unit.id)!, records.get(unit.id)!, x, scope, calls),
      );
      if (units.length === 1) {
        const only = emitted[0]!;
        lines.push(only.type ? `        ${only.type} ${only.variable} = ${only.expr};` : `        ${only.expr};`);
      } else {
        this.needsParallel = true;
        const future = this.use('java.util.concurrent.Future');
        const tasks = this.shared('Tasks');
        for (const unit of emitted) if (unit.type) lines.push(`        ${unit.type} ${unit.variable};`);
        lines.push(`        try (${tasks} tasks = parallel.tasks()) {`);
        for (const unit of emitted) {
          lines.push(`            ${future}<${unit.type ?? 'Void'}> ${unit.variable}Task = tasks.fork(() -> ${unit.expr.replace(/\n/g, '\n    ')});`);
        }
        lines.push('            tasks.join();');
        for (const unit of emitted) if (unit.type) lines.push(`            ${unit.variable} = ${unit.variable}Task.resultNow();`);
        lines.push('        }');
      }
      for (const unit of emitted) {
        // The response read by streaming only exists while the response is being written.
        if (unit.type && unit.id !== streaming?.call.id) scope.calls.set(unit.id, { expr: unit.variable, key: `call:${unit.id}` });
      }
      lines.push('');
    });

    // Response.
    const restResponse = this.use(RS);
    const body = this.responseType(sig, this.serviceFile);
    const outputMappings = endpoint.flow.mappings.filter((m) => m.target.node === 'output');
    const hasBody = sig.response && (outputMappings.some((m) => m.target.field.startsWith('res:body')) || endpoint.pairings.some((p) => p.target.node === 'output'));
    const returned = streaming ? this.use('jakarta.ws.rs.core.StreamingOutput') : body;
    if (sig.response && streaming) {
      lines.push(...this.streamingResponse(endpoint, sig, streaming, records));
    } else if (sig.response) {
      if (hasBody) {
        const method = this.outputMapper(endpoint, sig, records);
        lines.push(`        ${body} result = mapper.${method.name}(${method.args.join(', ')});`);
      } else {
        lines.push(`        ${body} result = null; // TODO: nothing is linked to the response body`);
      }
      const hook = this.hookNames.reserve(sig.name);
      const hooksBody = this.responseType(sig, this.hooksFile);
      const record = paramsRecord(ctx, endpoint.operationId);
      const hookParams = [
        `${this.shared('RequestContext', this.hooksFile)} context`,
        ...(record ? [`${this.hooksFile.use(record.ref.fqn)} params`] : []),
        `${hooksBody} response`,
      ];
      this.hookMethods.push(`    /** Before returning the response of ${endpoint.operationId}; may replace the body. */
    default ${hooksBody} ${hook}${this.signatureBlock(hookParams)} {
        return response;
    }`);
      lines.push(`        result = outputValidator.check(hooks.${hook}(${['context', ...(record ? ['params'] : []), 'result'].join(', ')}));`);
    }
    const builder = sig.response ? [`${restResponse}.ResponseBuilder.ok(${streaming ? 'streamed' : 'result'})`] : [`${restResponse}.ResponseBuilder.<Void>ok()`];
    if (sig.status !== 200) builder.push(`.status(${sig.status})`);
    for (const header of sig.headers) {
      const mapping = outputMappings.find((m) => m.target.field === `res:header.${header.name}`);
      if (!mapping) {
        if (header.required) lines.push(`        // TODO: the required header ${header.name} has no source`);
        continue;
      }
      const value = x.source(mapping.source, scope, `res:header.${header.name}`);
      const expr = typeof value === 'string' ? value : x.convert(value, { kind: 'primitive', type: 'string' }, ctx.principal, `res:header.${header.name}`);
      builder.push(`.header(${stringLiteral(header.name)}, ${expr})`);
    }
    builder.push('.build()');
    lines.push(`        return ${builder[0]}${builder.slice(1).map((b) => `\n                ${b}`).join('')};`);

    this.serviceMethods.push(`    public ${restResponse}<${returned}> ${sig.name}${this.signatureBlock(this.parameters(sig, this.serviceFile))} {
${lines.join('\n')}
    }`);
  }

  /**
   * Streamed response (D30): a `StreamingOutput` that reads the secondary API's items, maps each one,
   * passes it through the item hook and writes it; the rest of the body is built and written after
   * the list.
   */
  private streamingResponse(endpoint: EndpointPlan, sig: EndpointSignature, plan: StreamingPlan, records: Map<string, string>): string[] {
    this.needsJsonStreams = true;
    const s = this.serviceFile;
    const h = this.hooksFile;
    const record = paramsRecord(this.ctx, endpoint.operationId);
    const hookParams = (type: string, name: string) => [
      `${this.shared('RequestContext', h)} context`,
      ...(record ? [`${h.use(record.ref.fqn)} params`] : []),
      `${type} ${name}`,
    ];
    const hookArgs = (last: string) => ['context', ...(record ? ['params'] : []), last].join(', ');
    const target = plan.targetPath.join('.');
    const source = plan.sourcePath.join('.');
    const itemType = this.ctx.javaType(this.ctx.principal, plan.targetItem, s);
    const body = this.responseType(sig, s);

    const itemHook = this.hookNames.reserve(`${sig.name}Item`);
    this.hookMethods.push(`    /** Each item of ${target} in the response of ${endpoint.operationId}, before it is written (streaming, D30); return null to drop the item. */
    default ${this.ctx.javaType(this.ctx.principal, plan.targetItem, h)} ${itemHook}${this.signatureBlock(hookParams(this.ctx.javaType(this.ctx.principal, plan.targetItem, h), 'item'))} {
        return item;
    }`);
    const hook = this.hookNames.reserve(sig.name);
    this.hookMethods.push(`    /**
     * Before writing the rest of the response of ${endpoint.operationId}; may replace the body. With
     * streaming (D30), the list ${target} arrives empty: each item already went through ${itemHook}.
     */
    default ${this.responseType(sig, h)} ${hook}${this.signatureBlock(hookParams(this.responseType(sig, h), 'response'))} {
        return response;
    }`);

    const itemMethod = this.itemMapper(endpoint, sig, plan, records);
    const envelope = this.outputMapper(endpoint, sig, records, plan.pairing.target.field);
    const callVariable = variable(plan.call.id);
    const errors = s.use(plan.client.errors.fqn);
    const validate = plan.client.plan.settings.validateResponses;
    if (validate) this.needsResponseValidator = true;
    const sourceItem = this.ctx.javaType(plan.client, plan.sourceItem, s);
    const read = validate
      ? `responseValidator.check(item, ${errors}.INVALID_RESPONSE_STATUS, ${stringLiteral(plan.client.codeName)})`
      : 'item';
    const lines = [
      `        // Streamed response (D30): the items of ${source} (${plan.call.id}) are read, mapped and written`,
      '        // one by one, without building the list in memory. After the first byte, a failure cuts the response.',
      `        ${s.use('jakarta.ws.rs.core.StreamingOutput')} streamed = output -> {`,
      `            try (${this.shared('JsonStreams')}.Reader reader = jsonStreams.reader(${callVariable}Stream, ${errors}::failure, ${plan.sourcePath.map(stringLiteral).join(', ')});`,
      `                    ${this.shared('JsonStreams')}.Writer writer = jsonStreams.writer(output, ${plan.targetPath.map(stringLiteral).join(', ')})) {`,
      `                reader.forEach(${sourceItem}.class, item -> {`,
      `                    ${itemType} mapped = hooks.${itemHook}(${hookArgs(`mapper.${itemMethod.name}(${itemMethod.args.map((a) => (a === 'item' ? read : a)).join(', ')})`)});`,
      '                    if (mapped != null) {',
      '                        writer.write(outputValidator.check(mapped));',
      '                    }',
      '                });',
    ];
    if (envelope.args.includes(callVariable)) {
      const restType = this.ctx.javaType(plan.client, plan.method.response!, s);
      const rest = `reader.rest(${restType}.class)`;
      lines.push(
        `                ${restType} ${callVariable} = ${validate ? `responseValidator.checkExcept(${rest}, ${errors}.INVALID_RESPONSE_STATUS, ${stringLiteral(plan.client.codeName)}, ${stringLiteral(source)})` : rest};`,
      );
    }
    lines.push(
      `                ${body} result = mapper.${envelope.name}(${envelope.args.join(', ')});`,
      `                writer.finish(outputValidator.checkExcept(hooks.${hook}(${hookArgs('result')}), ${stringLiteral(target)}));`,
      '            }',
      '        };',
    );
    return lines;
  }

  /** Mapper of one item of the streamed list: receives the secondary API's item and whatever else it uses. */
  private itemMapper(endpoint: EndpointPlan, sig: EndpointSignature, plan: StreamingPlan, records: Map<string, string>): { name: string; args: string[] } {
    const x = new Expressions(this.ctx, endpoint, this.mapperFile, this.group.mapper, this.helpers);
    const scope: Scope = {
      calls: new Map(),
      inputs: this.inputs(sig),
      frames: [{ node: plan.pairing.source.node, list: plan.pairing.source.field, item: 'item', key: 'item' }],
      depth: 1,
    };
    for (const call of endpoint.calls) {
      if (!call.loop && call.id !== plan.call.id) scope.calls.set(call.id, { expr: variable(call.id), key: `call:${call.id}` });
    }
    const builder = new TargetBuilder(x, this.mapperFile, 'output', this.ctx.principal, endpoint, records);
    const field: FieldInfo = { label: 'item', path: `${splitFieldId(plan.pairing.target.field).path}[]`, type: plan.targetItem, required: true };
    const expr = builder.item(field, 'res', scope, 2);
    const { params, args } = this.mapperParams(endpoint, sig, x.used, records);
    params.unshift(`${this.ctx.javaType(plan.client, plan.sourceItem, this.mapperFile)} item`);
    args.unshift('item');
    const name = this.mapperNames.reserve(`${sig.name}Item`);
    this.mapperMembers.push(`    /** One item of ${plan.targetPath.join('.')} in the response of ${endpoint.operationId}, written by streaming (D30). */
    public ${this.ctx.javaType(this.ctx.principal, plan.targetItem, this.mapperFile)} ${name}${this.signatureBlock(params)} {
        return ${expr};
    }`);
    return { name, args };
  }

  /** Expression of each input: the parameters come from the record (`params.page()`), the body from `body`. */
  private inputs(sig: EndpointSignature): Map<string, string> {
    const inputs = new Map<string, string>();
    const record = paramsRecord(this.ctx, sig.operation.operationId);
    if (record) for (const p of sig.params) inputs.set(paramKey(p), `params.${record.components.get(paramKey(p))}()`);
    if (sig.body) inputs.set('body', sig.body.java);
    return inputs;
  }

  private clientField(client: ClientInfo): string {
    const known = this.clients.get(client.apiId);
    if (known) return known.field;
    const field = this.fieldNames.reserve(javaIdentifier(client.codeName));
    this.clients.set(client.apiId, { client, field });
    return field;
  }

  /** One call: the expression that runs it (with its guard) and the response type. */
  private callUnit(endpoint: EndpointPlan, call: CallPlan, x: Expressions, scope: Scope, level: number, stream = false): { id: string; variable: string; type?: string; expr: string } {
    const found = clientMethod(this.ctx, call.apiId, call.operationId)!;
    const { client, method } = found;
    const field = this.clientField(client);
    const where = (f: string) => `${call.id} ${f}`;
    const args = method.params.map((p) => {
      const target = `req:${p.model.in}.${p.model.name}`;
      const mapping = endpoint.flow.mappings.find((m) => m.target.node === call.id && m.target.field === target);
      if (!mapping) return p.model.required ? `null /* TODO: required ${p.model.name} has no source */` : 'null';
      const value = x.source(mapping.source, scope, where(target));
      return typeof value === 'string' ? value : x.convert(value, p.model.type, client, where(target), true);
    });
    if (method.body) {
      const mapped = endpoint.flow.mappings.some((m) => m.target.node === call.id && splitFieldId(m.target.field).path.startsWith('body'));
      if (mapped) {
        const bodyMethod = this.bodyMapper(endpoint, call, client, method.operation, method.body.type, scope);
        args.push(`mapper.${bodyMethod.name}(${bodyMethod.args.join(', ')})`);
      } else {
        args.push(method.body.required ? 'null /* TODO: required body has no links */' : 'null');
      }
    }
    const constant = constantName(`${endpoint.operationId}_${call.id}`);
    this.constants.push(
      `    private static final ${this.shared('CallInfo')} ${constant} = new ${this.shared('CallInfo')}(${stringLiteral(endpoint.operationId)}, ${stringLiteral(call.id)}, ${stringLiteral(client.codeName)}, ${stringLiteral(call.operationId)});`,
    );
    const errors = this.use(client.errors.fqn);
    if (stream) {
      // The body arrives as a stream and is read item by item while the response is written (D30).
      let expr = `callSecondary(${constant}, ${errors}::failure, () -> ${field}.${streamMethodName(this.ctx, client, method)}(${args.join(', ')}))`;
      if (call.guard) expr = `${x.guard(call.guard, scope, `condição de ${call.id}`)}\n${pad(level + 2)}? ${expr}\n${pad(level + 2)}: null`;
      return { id: call.id, variable: `${variable(call.id)}Stream`, type: this.use('java.io.InputStream'), expr };
    }
    let invoke = `${field}.${method.name}(${args.join(', ')})`;
    if (client.plan.settings.validateResponses && method.response) {
      this.needsResponseValidator = true;
      invoke = `responseValidator.check(${invoke}, ${errors}.INVALID_RESPONSE_STATUS, ${stringLiteral(client.codeName)})`;
    }
    const supplier = method.response ? `() -> ${invoke}` : `() -> {\n${pad(level + 2)}${invoke};\n${pad(level + 2)}return null;\n${pad(level + 1)}}`;
    let expr = `callSecondary(${constant}, ${errors}::failure, ${supplier})`;
    if (call.guard) expr = `${x.guard(call.guard, scope, `condição de ${call.id}`)}\n${pad(level + 2)}? ${expr}\n${pad(level + 2)}: null`;
    const type = method.response ? this.ctx.javaType(client, method.response, this.serviceFile) : undefined;
    return { id: call.id, variable: variable(call.id), ...(type ? { type } : {}), expr };
  }

  /** Java type of the items of the list a for-each iterates. */
  private loopItemType(endpoint: EndpointPlan, loop: LoopPlan, file: JavaFile): string {
    const x = new Expressions(this.ctx, endpoint, file, this.group.mapper, this.helpers);
    const info = x.node(loop.source.node);
    const { side, path } = splitFieldId(loop.source.field);
    const chain = info ? fieldChain(info.api.model, info.operation, side as 'req' | 'res', path) : undefined;
    const list = chain?.[chain.length - 1]?.type;
    if (!info || list?.kind !== 'array') return 'Object';
    return this.ctx.javaType(info.api, list.items, file, info.api === this.ctx.principal && side === 'req' && !path.startsWith('body'));
  }

  /** Record with the item and the responses of the calls inside a for-each. */
  private loopRecord(endpoint: EndpointPlan, sig: EndpointSignature, loop: LoopPlan): string {
    const name = this.mapperNames.reserve(`${javaTypeName(sig.name)}${javaTypeName(loop.id)}`);
    const components = [`${this.loopItemType(endpoint, loop, this.mapperFile)} item`];
    for (const id of loop.stages.flat()) {
      const call = endpoint.calls.find((c) => c.id === id)!;
      const found = clientMethod(this.ctx, call.apiId, call.operationId);
      if (found?.method.response) components.push(`${this.ctx.javaType(found.client, found.method.response, this.mapperFile)} ${variable(id)}`);
    }
    this.mapperMembers.push(`    /** One item of the for-each ${loop.id} of ${endpoint.operationId} and the responses of the calls made for it. */
    public record ${name}(${components.join(', ')}) {
    }`);
    return name;
  }

  private loopUnit(
    endpoint: EndpointPlan,
    loop: LoopPlan,
    record: string,
    x: Expressions,
    scope: Scope,
    calls: Map<string, CallPlan>,
  ): { id: string; variable: string; type?: string; expr: string } {
    this.needsParallel = true;
    const nulls = this.shared('Nulls');
    const list = x.source(loop.source, scope, `lista do ${loop.id}`);
    const listExpr = typeof list === 'string' ? list : `${nulls}.list(${list.expr})`;
    const inner: Scope = {
      calls: new Map(scope.calls),
      inputs: scope.inputs,
      frames: [...scope.frames, { node: loop.source.node, list: loop.source.field, item: 'item', key: 'item' }],
      depth: scope.depth + 1,
    };
    const recordType = `${this.use(this.group.mapper.fqn)}.${record}`;
    const body: string[] = [];
    const components = ['item'];
    for (const stage of loop.stages) {
      for (const id of stage) {
        const unit = this.callUnit(endpoint, calls.get(id)!, x, inner, 3);
        body.push(unit.type ? `            ${unit.type} ${unit.variable} = ${unit.expr};` : `            ${unit.expr};`);
        if (unit.type) {
          inner.calls.set(id, { expr: unit.variable, key: `call:${id}` });
          components.push(unit.variable);
        }
      }
    }
    body.push(`            return new ${recordType}(${components.join(', ')});`);
    const expr = `parallel.map(${listExpr}, ${loop.concurrency}, item -> {\n${body.join('\n')}\n        })`;
    return { id: loop.id, variable: variable(loop.id), type: `${this.use('java.util.List')}<${recordType}>`, expr };
  }

  // ---------------------------------------------------------------- mapper

  /** Parameters of a mapper method, from what the expressions used. */
  private mapperParams(endpoint: EndpointPlan, sig: EndpointSignature, used: Set<string>, records: Map<string, string>, itemLoop?: LoopPlan): { params: string[]; args: string[] } {
    const params: string[] = [];
    const args: string[] = [];
    const file = this.mapperFile;
    const add = (type: string, name: string) => {
      params.push(`${type} ${name}`);
      args.push(name);
    };
    if (used.has('context')) add(this.shared('RequestContext', file), 'context');
    const record = paramsRecord(this.ctx, sig.operation.operationId);
    if (record && sig.params.some((p) => used.has(`input:${paramKey(p)}`))) add(file.use(record.ref.fqn), 'params');
    if (sig.body && used.has('input:body')) add(this.ctx.javaType(this.ctx.principal, sig.body.type, file), sig.body.java);
    if (itemLoop && used.has('item')) add(this.loopItemType(endpoint, itemLoop, file), 'item');
    for (const call of endpoint.calls) {
      if (!used.has(`call:${call.id}`)) continue;
      const found = clientMethod(this.ctx, call.apiId, call.operationId);
      if (found?.method.response) add(this.ctx.javaType(found.client, found.method.response, file), variable(call.id));
    }
    for (const loop of endpoint.loops) {
      if (used.has(`loop:${loop.id}`) && records.has(loop.id)) add(`${file.use('java.util.List')}<${records.get(loop.id)}>`, variable(loop.id));
    }
    return { params, args };
  }

  private outputMapper(endpoint: EndpointPlan, sig: EndpointSignature, records: Map<string, string>, streamed?: string): { name: string; args: string[] } {
    const x = new Expressions(this.ctx, endpoint, this.mapperFile, this.group.mapper, this.helpers);
    const scope: Scope = { calls: new Map(), inputs: this.inputs(sig), frames: [], depth: 0 };
    for (const call of endpoint.calls) if (!call.loop) scope.calls.set(call.id, { expr: variable(call.id), key: `call:${call.id}` });
    const builder = new TargetBuilder(x, this.mapperFile, 'output', this.ctx.principal, endpoint, records, streamed);
    const root: FieldInfo = { label: 'corpo', path: 'body', type: sig.response!, required: true };
    const expr = builder.value(root, 'res', scope, 2) ?? 'null';
    const { params, args } = this.mapperParams(endpoint, sig, x.used, records);
    const name = this.mapperNames.reserve(sig.name);
    const type = this.ctx.javaType(this.ctx.principal, sig.response!, this.mapperFile);
    const doc = streamed
      ? `Body of the response of ${endpoint.operationId} without the list ${splitFieldId(streamed).path.slice('body.'.length)}, which is written by streaming (D30).`
      : `Body of the response of ${endpoint.operationId}.`;
    this.mapperMembers.push(`    /** ${doc} */
    public ${type} ${name}${this.signatureBlock(params)} {
        return ${expr};
    }`);
    return { name, args };
  }

  private bodyMapper(
    endpoint: EndpointPlan,
    call: CallPlan,
    client: ClientInfo,
    operation: OperationModel,
    bodyType: FieldInfo['type'],
    serviceScope: Scope,
  ): { name: string; args: string[] } {
    const sig = endpointSignature(this.ctx, endpoint.operationId);
    const x = new Expressions(this.ctx, endpoint, this.mapperFile, this.group.mapper, this.helpers);
    const loop = call.loop ? endpoint.loops.find((l) => l.id === call.loop) : undefined;
    const scope: Scope = {
      calls: new Map([...serviceScope.calls.entries()].map(([id]) => [id, { expr: variable(id), key: `call:${id}` }])),
      inputs: this.inputs(sig),
      frames: loop ? [{ node: loop.source.node, list: loop.source.field, item: 'item', key: 'item' }] : [],
      depth: loop ? 1 : 0,
    };
    const builder = new TargetBuilder(x, this.mapperFile, call.id, client, endpoint, new Map());
    const root: FieldInfo = { label: 'corpo', path: 'body', type: bodyType, required: true };
    const expr = builder.value(root, 'req', scope, 2) ?? 'null';
    const { params, args } = this.mapperParams(endpoint, sig, x.used, new Map(), loop);
    const name = this.mapperNames.reserve(`${sig.name}${javaTypeName(call.id)}Body`);
    const type = this.ctx.javaType(client, bodyType, this.mapperFile);
    this.mapperMembers.push(`    /** Body of the call ${call.id} (${operation.operationId}) in ${endpoint.operationId}. */
    public ${type} ${name}${this.signatureBlock(params)} {
        return ${expr};
    }`);
    return { name, args };
  }

  // ---------------------------------------------------------------- files

  private serviceSource(): GeneratedFile {
    const file = this.serviceFile;
    const group = this.group;
    const inject = file.use('jakarta.inject.Inject');
    const fields: string[] = [];
    for (const { client, field } of this.clients.values()) {
      fields.push(`    @${inject}\n    @${file.use('org.eclipse.microprofile.rest.client.inject.RestClient')}\n    ${file.use(client.client.fqn)} ${field};`);
    }
    fields.push(`    @${inject}\n    ${file.use(group.mapper.fqn)} mapper;`);
    fields.push(`    @${inject}\n    ${file.use(group.hooks.fqn)} hooks;`);
    if (this.needsParallel) fields.push(`    @${inject}\n    ${this.shared('Parallel')} parallel;`);
    if (group.endpoints.some((e) => e.implemented && endpointSignature(this.ctx, e.operationId).response)) {
      fields.push(`    @${inject}\n    ${this.shared('OutputValidator')} outputValidator;`);
    }
    if (this.needsResponseValidator) fields.push(`    @${inject}\n    ${this.shared('ResponseValidator')} responseValidator;`);
    if (this.needsJsonStreams) fields.push(`    @${inject}\n    ${this.shared('JsonStreams')} jsonStreams;`);

    const members = [this.constants.join('\n'), fields.join('\n\n'), ...this.serviceMethods];
    if (this.constants.length > 0) {
      const apiException = this.shared('ApiException');
      members.push(`    /** Runs a call to a secondary API with the hooks before and after it (D4) and the error translation (D23). */
    private <T> T callSecondary(${this.shared('CallInfo')} info, ${file.use('java.util.function.Function')}<RuntimeException, ${apiException}> errors, ${file.use('java.util.function.Supplier')}<T> call) {
        hooks.beforeCall(info);
        T response = ${this.shared('Calls')}.run(call, errors);
        return hooks.afterCall(info, response);
    }`);
    }
    const body = `/**
 * Orchestrates the calls of the endpoints of the ${group.plan.name} group (D6, D9, D16). To change
 * the behavior without editing this file, use ${group.hooks.name}.
 */
@${file.use('jakarta.enterprise.context.ApplicationScoped')}
public class ${group.service.name} {

${members.filter((m) => m.length > 0).join('\n\n')}
}
`;
    return javaSource(group.service.pkg, group.service.name, file, body);
  }

  private hooksSource(): GeneratedFile {
    const file = this.hooksFile;
    const callInfo = this.shared('CallInfo', file);
    const methods = [
      `    /** Before each call to a secondary API. */
    default void beforeCall(${callInfo} call) {
    }`,
      `    /** After each call to a secondary API; may replace the response. */
    default <T> T afterCall(${callInfo} call, T response) {
        return response;
    }`,
      ...this.hookMethods,
    ];
    const body = `/**
 * Extension points of the endpoints of the ${this.group.plan.name} group (D4). To use them, create
 * an {@code @ApplicationScoped} bean in src/main that implements this interface and overrides only
 * the methods you need; it replaces {@link ${this.group.defaultHooks.name}}.
 */
public interface ${this.group.hooks.name} {

${methods.join('\n\n')}
}
`;
    return javaSource(this.group.hooks.pkg, this.group.hooks.name, file, body);
  }

  private defaultHooksSource(): GeneratedFile {
    const file = new JavaFile(this.group.defaultHooks.pkg);
    const body = `/**
 * Default hooks: they change nothing. A bean of yours that implements {@link ${this.group.hooks.name}} takes their place.
 */
@${file.use('jakarta.enterprise.context.ApplicationScoped')}
@${file.use('io.quarkus.arc.DefaultBean')}
public class ${this.group.defaultHooks.name} implements ${file.use(this.group.hooks.fqn)} {
}
`;
    return javaSource(this.group.defaultHooks.pkg, this.group.defaultHooks.name, file, body);
  }

  private mapperSource(): GeneratedFile {
    const file = this.mapperFile;
    const members = [...this.mapperMembers, ...[...this.helpers.methods.values()].map((m) => m.code)];
    const body = `/**
 * Mapping between the fields of the endpoints of the ${this.group.plan.name} group, as drawn on the canvas.
 */
@${file.use('jakarta.enterprise.context.ApplicationScoped')}
public class ${this.group.mapper.name} {
${members.length > 0 ? `\n${members.join('\n\n')}\n` : ''}}
`;
    return javaSource(this.group.mapper.pkg, this.group.mapper.name, file, body);
  }
}

/** Builds the value of a target field (body of a call or of the response) from the links. */
class TargetBuilder {
  private readonly x: Expressions;
  private readonly file: JavaFile;
  private readonly node: string;
  private readonly api: ApiInfo;
  private readonly mappings: Mapping[];
  private readonly pairings: ArrayPairing[];
  private readonly loops: Map<string, LoopPlan>;
  private readonly records: Map<string, string>;
  /** List written by streaming (D30): in the body built here it stays empty. */
  private readonly streamed: string | undefined;

  constructor(x: Expressions, file: JavaFile, node: string, api: ApiInfo, endpoint: EndpointPlan, records: Map<string, string>, streamed?: string) {
    this.x = x;
    this.file = file;
    this.node = node;
    this.api = api;
    this.mappings = endpoint.flow.mappings.filter((m) => m.target.node === node);
    this.pairings = endpoint.pairings.filter((p) => p.target.node === node);
    this.loops = new Map(endpoint.loops.map((l) => [l.id, l]));
    this.records = records;
    this.streamed = streamed;
  }

  /** One item of a target list, with the source item already in scope. */
  item(field: FieldInfo, side: 'req' | 'res', scope: Scope, level: number): string {
    const dto = field.type.kind === 'named' ? this.api.dtos.get(field.type.name) : undefined;
    return this.value(field, side, scope, level) ?? (dto?.form === 'record' || dto?.form === 'class' ? this.object(field, side, scope, level) : 'null');
  }

  private hasUnder(id: string): boolean {
    return (
      this.mappings.some((m) => m.target.field === id || isAncestorPath(id, m.target.field)) ||
      this.pairings.some((p) => p.target.field === id || isAncestorPath(id, p.target.field))
    );
  }

  value(field: FieldInfo, side: 'req' | 'res', scope: Scope, level: number): string | undefined {
    const id = `${side}:${field.path}`;
    const mapping = this.mappings.find((m) => m.target.field === id);
    if (mapping) {
      const value = this.x.source(mapping.source, scope, id);
      return typeof value === 'string' ? value : this.x.convert(value, field.type, this.api, id);
    }
    if (!this.hasUnder(id)) return undefined;
    const type = field.type;
    if (type.kind === 'array') return this.list(field, side, scope, level);
    if (type.kind !== 'named') return undefined;
    const dto = this.api.dtos.get(type.name);
    if (dto?.form === 'record' || dto?.form === 'class') return this.object(field, side, scope, level);
    if (dto?.form === 'interface') {
      const variants = childrenOf(this.api.model, type, field.path).filter((c) => c.path.startsWith(`${field.path}<`) && this.hasUnder(`${side}:${c.path}`));
      if (variants.length > 1) {
        this.x.ctx.warnOnce(`variants-${id}`, `${this.x.endpoint.operationId}: ${id} tem campos ligados em mais de uma variante; só a primeira (${variants[0]!.label}) é montada.`);
      }
      return variants[0] ? this.value(variants[0], side, scope, level) : undefined;
    }
    return undefined;
  }

  private object(field: FieldInfo, side: 'req' | 'res', scope: Scope, level: number): string {
    const type = field.type;
    const dto = type.kind === 'named' ? this.api.dtos.get(type.name) : undefined;
    if (!dto) return 'null';
    const children = childrenOf(this.api.model, type, field.path);
    const args = dto.properties.map((p) => {
      const child = children.find((c) => c.path === `${field.path}.${p.json}`);
      const value = child ? this.value(child, side, scope, level + 1) : undefined;
      return value ?? (p.required ? `null /* TODO: required ${p.json} has no source */` : 'null');
    });
    const indent = pad(level + 2);
    return args.length === 0 ? `new ${this.file.use(dto.ref.fqn)}()` : `new ${this.file.use(dto.ref.fqn)}(\n${args.map((a) => `${indent}${a}`).join(',\n')})`;
  }

  private list(field: FieldInfo, side: 'req' | 'res', scope: Scope, level: number): string | undefined {
    const id = `${side}:${field.path}`;
    if (id === this.streamed) return `${this.file.use('java.util.List')}.of()`;
    const pairing = this.pairings.find((p) => p.target.field === id);
    if (!pairing || field.type.kind !== 'array') return undefined;
    const nulls = this.file.use(this.x.ctx.shared('Nulls').fqn);
    const loop = pairing.loop ? this.loops.get(pairing.loop) : undefined;
    const suffix = scope.depth === 0 ? '' : String(scope.depth + 1);
    let listExpr: string;
    let variableName: string;
    const inner: Scope = { calls: new Map(scope.calls), inputs: scope.inputs, frames: [...scope.frames], depth: scope.depth + 1 };
    if (loop && loop.stages.length > 0 && this.records.has(loop.id)) {
      variableName = `e${suffix}`;
      this.x.used.add(`loop:${loop.id}`);
      listExpr = variable(loop.id);
      inner.frames.push({ node: loop.source.node, list: loop.source.field, item: `${variableName}.item()`, key: `loop:${loop.id}` });
      for (const id of loop.stages.flat()) inner.calls.set(id, { expr: `${variableName}.${variable(id)}()`, key: `loop:${loop.id}` });
    } else {
      const source = this.x.source(pairing.source, scope, id);
      if (typeof source === 'string') return source;
      variableName = `item${suffix}`;
      listExpr = `${nulls}.list(${source.expr})`;
      inner.frames.push({ node: pairing.source.node, list: pairing.source.field, item: variableName, key: '' });
    }
    const item: FieldInfo = { label: 'item', path: `${field.path}[]`, type: field.type.items, required: true };
    const itemDto = item.type.kind === 'named' ? this.api.dtos.get(item.type.name) : undefined;
    const element =
      this.value(item, side, inner, level + 1) ?? (itemDto?.form === 'record' || itemDto?.form === 'class' ? this.object(item, side, inner, level + 1) : 'null');
    const indent = pad(level + 2);
    return `${listExpr}.stream()\n${indent}.map(${variableName} -> ${element})\n${indent}.toList()`;
  }
}
