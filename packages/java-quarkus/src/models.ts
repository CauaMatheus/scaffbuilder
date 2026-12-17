// DTOs and enums (D18, D24, D36): records by default, classes only with inheritance, interfaces
// for unions (`oneOf`), real enums.

import type { ArtifactGenerator, EnumType, GeneratedFile, UnionType } from '@scaffbuilder/core';
import { annotatedType, constraintAnnotations } from './constraints.ts';
import type { ApiInfo, DtoInfo, JavaContext } from './context.ts';
import { render } from './annotations.ts';
import { constantName, javadoc, javaSource, JavaFile, stringLiteral } from './java.ts';
import { propertySchema, typeSchema } from './openapi.ts';

const JACKSON = 'com.fasterxml.jackson.annotation';

export class ModelGenerator implements ArtifactGenerator<JavaContext> {
  generate(ctx: JavaContext): GeneratedFile[] {
    const files: GeneratedFile[] = [];
    for (const api of [ctx.principal, ...ctx.clients]) {
      for (const dto of api.dtos.values()) {
        const file = new JavaFile(dto.ref.pkg);
        file.reserveName(dto.ref.name);
        let body: string | undefined;
        switch (dto.form) {
          case 'record':
            body = record(ctx, api, dto, file);
            break;
          case 'class':
            body = classBody(ctx, api, dto, file);
            break;
          case 'enum':
            body = enumBody(dto, dto.type as EnumType, file, classAnnotations(ctx, api, dto, file));
            break;
          case 'interface':
            body = unionBody(api, dto, dto.type as UnionType, file, classAnnotations(ctx, api, dto, file));
            break;
          case 'object':
            break;
        }
        if (body) files.push(javaSource(dto.ref.pkg, dto.ref.name, file, body));
      }
    }
    return files;
  }
}

function implementsClause(api: ApiInfo, dto: DtoInfo, file: JavaFile): string {
  if (dto.unions.length === 0) return '';
  return ` implements ${dto.unions.map((u) => file.use(api.dtos.get(u)!.ref.fqn)).join(', ')}`;
}

/**
 * Javadoc and annotations of the type. In the main API, the description goes in the
 * documentation's `@Schema` (D47); in the secondary APIs, in the Javadoc.
 */
function classAnnotations(ctx: JavaContext, api: ApiInfo, dto: DtoInfo, file: JavaFile): string {
  if (api.role === 'server') {
    const schema = typeSchema(ctx, dto, file);
    return schema ? `${render(schema, '')}\n` : javadoc(dto.type.description);
  }
  // Clients: the projection (D31) and new fields in the responses must not break reading.
  const ignoreUnknown = dto.form === 'record' || dto.form === 'class' ? `@${file.use(`${JACKSON}.JsonIgnoreProperties`)}(ignoreUnknown = true)\n` : '';
  return `${javadoc(dto.type.description)}${ignoreUnknown}`;
}

interface Component {
  /** One annotation per line (D36, D47). */
  annotations: string[];
  /** `Type name`, with the type-use annotations (`List<@Valid ItemDTO>`). */
  declaration: string;
}

function components(ctx: JavaContext, api: ApiInfo, dto: DtoInfo, file: JavaFile, forceJsonProperty: boolean): Component[] {
  return dto.properties.map((p) => {
    const where = `${api.title} › ${dto.type.name}.${p.json}`;
    const annotations: string[] = [];
    if (forceJsonProperty || p.java !== p.json) annotations.push(`@${file.use(`${JACKSON}.JsonProperty`)}(${stringLiteral(p.json)})`);
    // Documentation only on the main API's DTOs, which form the exposed contract (D47).
    const schema = api.role === 'server' ? propertySchema(ctx, p, file) : undefined;
    if (schema) annotations.push(render(schema, '    '));
    annotations.push(...constraintAnnotations(ctx, api.model, p.type, p.required, file, where));
    return { annotations, declaration: `${annotatedType(ctx, api, p.type, file, where)} ${p.java}` };
  });
}

/** Properties separated by a blank line, each annotation on its own line. */
function componentLines(parts: Component[], indent: string, declaration: (c: Component) => string, separator: string): string {
  return parts.map((c) => [...c.annotations, declaration(c)].map((line) => `${indent}${line}`).join('\n')).join(`${separator}\n\n`);
}

function record(ctx: JavaContext, api: ApiInfo, dto: DtoInfo, file: JavaFile): string {
  const parts = components(ctx, api, dto, file, false);
  const header = `${classAnnotations(ctx, api, dto, file)}public record ${dto.ref.name}(`;
  const tail = `)${implementsClause(api, dto, file)} {\n}\n`;
  if (parts.length === 0) return `${header}${tail}`;
  return `${header}\n${componentLines(parts, '    ', (c) => c.declaration, ',')}\n${tail}`;
}

function classBody(ctx: JavaContext, api: ApiInfo, dto: DtoInfo, file: JavaFile): string {
  const parent = dto.parent ? api.dtos.get(dto.parent) : undefined;
  const inherited = new Set(parent?.properties.map((p) => p.json) ?? []);
  const own = dto.properties.filter((p) => !inherited.has(p.json));
  const jsonProperty = file.use(`${JACKSON}.JsonProperty`);
  const ownDto: DtoInfo = { ...dto, properties: own };
  const fieldDecls = componentLines(components(ctx, api, ownDto, file, true), '    ', (c) => `private final ${c.declaration};`, '');
  const params = dto.properties.map((p) => `@${jsonProperty}(${stringLiteral(p.json)}) ${ctx.javaType(api, p.type, file)} ${p.java}`);
  const superCall = parent ? `        super(${parent.properties.map((p) => p.java).join(', ')});\n` : '';
  const assigns = own.map((p) => `        this.${p.java} = ${p.java};`).join('\n');
  const accessors = own
    .map((p) => `    public ${ctx.javaType(api, p.type, file)} ${p.java}() {\n        return ${p.java};\n    }`)
    .join('\n\n');
  const sealedVariant = dto.unions.some((u) => api.dtos.get(u)?.sealed) ? 'non-sealed ' : '';
  const extendsClause = parent ? ` extends ${file.use(parent.ref.fqn)}` : '';
  const creator = file.use(`${JACKSON}.JsonCreator`);
  const constructor = [
    `    @${creator}`,
    `    public ${dto.ref.name}(${params.length > 0 ? `\n${params.map((p) => `        ${p}`).join(',\n')}\n    ` : ''}) {`,
    `${superCall}${assigns}`.trimEnd(),
    '    }',
  ]
    .filter((line) => line.length > 0)
    .join('\n');
  const members = [fieldDecls, constructor, accessors].filter((m) => m.length > 0).join('\n\n');
  return `${classAnnotations(ctx, api, dto, file)}public ${sealedVariant}class ${dto.ref.name}${extendsClause}${implementsClause(api, dto, file)} {\n\n${members}\n}\n`;
}

const ENUM_VALUE_TYPE = { string: 'String', integer: 'Integer', number: 'Double', boolean: 'Boolean' } as const;

function enumLiteral(type: EnumType, value: string | number | boolean): string {
  if (type.base === 'string') return stringLiteral(String(value));
  if (type.base === 'number') return Number.isInteger(value) ? `${value}.0` : String(value);
  return String(value);
}

export function enumConstants(type: EnumType): Array<{ name: string; value: string | number | boolean }> {
  const used = new Set<string>();
  return type.values.map((value) => {
    let name = constantName(value);
    for (let i = 2; used.has(name); i++) name = `${constantName(value)}_${i}`;
    used.add(name);
    return { name, value };
  });
}

function enumBody(dto: DtoInfo, type: EnumType, file: JavaFile, annotations: string): string {
  const valueType = ENUM_VALUE_TYPE[type.base];
  const constants = enumConstants(type);
  const name = dto.ref.name;
  const list = constants.map((c) => `    ${c.name}(${enumLiteral(type, c.value)})`).join(',\n');
  const fromString =
    type.base === 'string'
      ? ''
      : `\n\n    /** Used by JAX-RS to convert parameters. */\n    public static ${name} fromString(String value) {\n        return fromValue(${valueType}.valueOf(value));\n    }`;
  const stringFactory =
    type.base === 'string'
      ? `\n\n    /** Used by JAX-RS to convert parameters. */\n    public static ${name} fromString(String value) {\n        return fromValue(value);\n    }`
      : '';
  return `${annotations}public enum ${name} {
${list.length > 0 ? `${list};` : '    ;'}

    private final ${valueType} value;

    ${name}(${valueType} value) {
        this.value = value;
    }

    @${file.use(`${JACKSON}.JsonValue`)}
    public ${valueType} value() {
        return value;
    }

    /** A value outside the enum is rejected (D42). */
    @${file.use(`${JACKSON}.JsonCreator`)}
    public static ${name} fromValue(${valueType} value) {
        for (${name} item : values()) {
            if (item.value.equals(value)) {
                return item;
            }
        }
        throw new IllegalArgumentException("Value outside the enum ${name}: " + value);
    }${stringFactory}${fromString}

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
`;
}

function unionBody(api: ApiInfo, dto: DtoInfo, type: UnionType, file: JavaFile, annotations: string): string {
  const variants = type.variants.map((v) => (v.kind === 'named' ? api.dtos.get(v.name)! : undefined)).filter((v) => v !== undefined);
  const typeInfo = file.use(`${JACKSON}.JsonTypeInfo`);
  const subTypes = file.use(`${JACKSON}.JsonSubTypes`);
  const discriminator = type.discriminator;
  const nameOf = (variant: DtoInfo) => {
    const original = variant.type.originalName ?? variant.type.name;
    const mapped = Object.entries(discriminator?.mapping ?? {}).find(([, target]) => target === original || target.endsWith(`/${original}`));
    return mapped?.[0] ?? original;
  };
  const info = discriminator
    ? `@${typeInfo}(use = ${typeInfo}.Id.NAME, include = ${typeInfo}.As.EXISTING_PROPERTY, property = ${stringLiteral(discriminator.propertyName)}, visible = true)`
    : `@${typeInfo}(use = ${typeInfo}.Id.DEDUCTION)`;
  const entries = variants
    .map((v) => `    @${subTypes}.Type(value = ${file.use(v.ref.fqn)}.class${discriminator ? `, name = ${stringLiteral(nameOf(v))}` : ''})`)
    .join(',\n');
  const permits = dto.sealed ? ` permits ${variants.map((v) => file.use(v.ref.fqn)).join(', ')}` : '';
  return `${annotations}${info}
@${subTypes}({
${entries}
})
public ${dto.sealed ? 'sealed ' : ''}interface ${dto.ref.name}${permits} {
}
`;
}

