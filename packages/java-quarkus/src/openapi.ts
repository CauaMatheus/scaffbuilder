// OpenAPI documentation through MicroProfile OpenAPI annotations (D47): with them Quarkus builds,
// at /q/openapi, a document equivalent to the main API's spec. Parameters, headers and bodies carry
// the full schema; in the DTOs, smallrye infers type and constraints from the Java type and Bean
// Validation, and the annotations add only what it does not infer or infers differently from the spec.

import type {
  ContentModel,
  Extensions,
  GeneratedFile,
  HeaderModel,
  OperationModel,
  ParameterModel,
  RequestBodyModel,
  ResponseModel,
  SecuritySchemeModel,
  TypeRef,
} from '@scaffbuilder/core';
import { ann, arr, lit, optStr, render, str, type JValue } from './annotations.ts';
import { patternKeptAsIs } from './constraints.ts';
import { isPlainEnum } from './enums.ts';
import type { DtoInfo, JavaContext, PropertyInfo } from './context.ts';
import { JavaFile, javaPath, javaSource } from './java.ts';

const OA = 'org.eclipse.microprofile.openapi.annotations';

function use(file: JavaFile, name: string): string {
  return file.use(`${OA}.${name}`);
}

function schemaType(file: JavaFile, type: 'string' | 'integer' | 'number' | 'boolean' | 'array' | 'object'): JValue {
  return lit(`${use(file, 'enums.SchemaType')}.${type.toUpperCase()}`);
}

const flag = (value: boolean | undefined): JValue | undefined => (value ? lit('true') : undefined);
const integer = (value: number | undefined): JValue | undefined => (value === undefined ? undefined : lit(String(value)));
const numberText = (value: number | undefined): JValue | undefined => (value === undefined ? undefined : str(String(value)));

/** Examples and default values go as text; smallrye converts them by the schema's type. */
function valueText(value: unknown): JValue | undefined {
  if (value === undefined) return undefined;
  return str(typeof value === 'string' ? value : JSON.stringify(value));
}

/**
 * The example of a `@Schema`, in `examples`: `example` is deprecated since MicroProfile OpenAPI 4.
 * For an OpenAPI 3.0 document, smallrye writes the first one as the schema's `example`.
 */
function schemaExamples(value: unknown): JValue | undefined {
  const text = valueText(value);
  return text ? arr([text]) : undefined;
}

function extensions(file: JavaFile, values: Extensions | undefined): JValue | undefined {
  const entries = Object.entries(values ?? {});
  if (entries.length === 0) return undefined;
  const Extension = use(file, 'extensions.Extension');
  return arr(
    entries.map(([name, value]) =>
      typeof value === 'string'
        ? ann(Extension, [['name', str(name)], ['value', str(value)]])
        : ann(Extension, [['name', str(name)], ['value', str(JSON.stringify(value))], ['parseValue', lit('true')]]),
    ),
  );
}

/** Java class of a simple value, for `implementation` in lists. */
function primitiveClass(ctx: JavaContext, ref: TypeRef, file: JavaFile): string | undefined {
  if (ref.kind === 'named') {
    const dto = ctx.principal.dtos.get(ref.name);
    return dto && dto.form !== 'object' ? `${file.use(dto.ref.fqn)}.class` : undefined;
  }
  if (ref.kind !== 'primitive') return undefined;
  if (ref.type === 'string') return 'String.class';
  return `${ctx.javaType(ctx.principal, ref, file, true)}.class`;
}

/** Full schema of a value (parameter, header or body), independent of the Java type. */
export function valueSchema(ctx: JavaContext, ref: TypeRef, file: JavaFile): JValue | undefined {
  const Schema = use(file, 'media.Schema');
  switch (ref.kind) {
    case 'named': {
      const dto = ctx.principal.dtos.get(ref.name);
      if (!dto || dto.form === 'object') return ann(Schema, [['nullable', flag(ref.nullable)]]);
      return ann(Schema, [['implementation', lit(`${file.use(dto.ref.fqn)}.class`)], ['nullable', flag(ref.nullable)]]);
    }
    case 'primitive': {
      const c = ref.constraints ?? {};
      return ann(Schema, [
        ['type', schemaType(file, ref.type)],
        ['description', optStr(ref.description)],
        ['format', optStr(ref.format)],
        ['pattern', optStr(c.pattern)],
        ['minLength', integer(c.minLength)],
        ['maxLength', integer(c.maxLength)],
        ['minimum', numberText(c.minimum)],
        ['exclusiveMinimum', flag(c.exclusiveMinimum)],
        ['maximum', numberText(c.maximum)],
        ['exclusiveMaximum', flag(c.exclusiveMaximum)],
        ['multipleOf', integer(c.multipleOf)],
        ['defaultValue', valueText(c.default)],
        ['examples', schemaExamples(ref.example)],
        ['nullable', flag(ref.nullable)],
        ['extensions', extensions(file, ref.extensions)],
      ]);
    }
    case 'array': {
      const c = ref.constraints ?? {};
      const item = primitiveClass(ctx, ref.items, file);
      return ann(Schema, [
        ['type', schemaType(file, 'array')],
        ['description', optStr(ref.description)],
        ['implementation', item ? lit(item) : undefined],
        ['minItems', integer(c.minItems)],
        ['maxItems', integer(c.maxItems)],
        ['uniqueItems', flag(c.uniqueItems)],
        ['examples', schemaExamples(ref.example)],
        ['nullable', flag(ref.nullable)],
      ]);
    }
    case 'map': {
      const values = primitiveClass(ctx, ref.values, file);
      return ann(Schema, [
        ['type', schemaType(file, 'object')],
        ['description', optStr(ref.description)],
        ['additionalProperties', values ? lit(values) : undefined],
        ['examples', schemaExamples(ref.example)],
        ['nullable', flag(ref.nullable)],
      ]);
    }
    case 'any':
      return undefined;
  }
}

/** Formats smallrye already infers from the generated Java type (D24). */
function formatInferred(ref: TypeRef & { kind: 'primitive' }): boolean {
  if (ref.format === undefined) return true;
  if (ref.type === 'integer') return ref.format === 'int32' || ref.format === 'int64';
  if (ref.type === 'number') return ref.format === 'float' || ref.format === 'double';
  return false;
}

/**
 * `@Schema` of a main API DTO property: only what smallrye does not infer from the Java type and
 * Bean Validation (description, example, formats, adjusted or ignored `pattern`…).
 */
export function propertySchema(ctx: JavaContext, property: PropertyInfo, file: JavaFile): JValue | undefined {
  const model = property.model;
  const ref = property.type;
  // The property's description, or that of the schema reused through `$ref` (primitive or list).
  const description = model.description ?? (ref.kind === 'named' ? undefined : ref.description);
  const attrs: Array<[string, JValue | undefined]> = [['description', optStr(description)]];
  if (ref.kind === 'primitive') {
    const c = ref.constraints ?? {};
    if (ref.type === 'string' && (ref.format === 'date-time' || ref.format === 'date' || ref.format === 'uuid')) {
      // Without this, smallrye describes LocalDateTime, LocalDate and UUID as separate schemas.
      attrs.push(['implementation', lit('String.class')], ['format', str(ref.format)]);
    } else if (!formatInferred(ref)) {
      attrs.push(['format', str(ref.format!)]);
    }
    if (!patternKeptAsIs(ref)) attrs.push(['pattern', str(c.pattern!)]);
    attrs.push(['multipleOf', integer(c.multipleOf)], ['defaultValue', valueText(c.default)], ['extensions', extensions(file, ref.extensions)]);
  } else if (ref.kind === 'array' || ref.kind === 'map') {
    const c = ref.constraints ?? {};
    // minLength/maxLength on a list validate nothing, but they are in the spec; the documentation repeats them.
    attrs.push(['minLength', integer(c.minLength)], ['maxLength', integer(c.maxLength)]);
    attrs.push(['uniqueItems', flag(c.uniqueItems)], ['defaultValue', valueText(c.default)]);
  }
  attrs.push(
    ['examples', schemaExamples(ref.example)],
    ['nullable', flag(ref.nullable)],
    // Required and nullable gets no @NotNull (D36), so smallrye does not mark it as required.
    ['required', flag(model.required && ref.nullable === true)],
    ['deprecated', flag(model.deprecated)],
    ['readOnly', flag(model.readOnly)],
    ['writeOnly', flag(model.writeOnly)],
  );
  const present = attrs.filter(([, v]) => v !== undefined);
  return present.length > 0 ? ann(use(file, 'media.Schema'), present) : undefined;
}

/** `@Schema` of a main API DTO: the spec's name (without the DTO suffix) and what the Java type doesn't say. */
export function typeSchema(ctx: JavaContext, dto: DtoInfo, file: JavaFile): JValue | undefined {
  const type = dto.type;
  const Schema = use(file, 'media.Schema');
  const common: Array<[string, JValue | undefined]> = [
    ['name', str(type.originalName ?? type.name)],
    ['description', optStr(type.description)],
  ];
  const tail: Array<[string, JValue | undefined]> = [['examples', schemaExamples(type.example)], ['extensions', extensions(file, type.extensions)]];
  switch (dto.form) {
    case 'record':
    case 'class': {
      const forbidden = type.kind === 'object' && type.additionalProperties.kind === 'forbidden';
      return ann(Schema, [...common, ['additionalProperties', forbidden ? lit(`${Schema}.False.class`) : undefined], ...tail]);
    }
    case 'enum': {
      if (type.kind !== 'enum') return undefined;
      return ann(Schema, [
        ...common,
        ['type', type.base === 'string' ? undefined : schemaType(file, type.base)],
        // A plain enum's constants are its values, and smallrye reads them from the Java enum.
        ['enumeration', isPlainEnum(type) ? undefined : arr(type.values.map((v) => str(String(v))))],
        ...tail,
      ]);
    }
    case 'interface': {
      if (type.kind !== 'union') return undefined;
      const variants = type.variants.flatMap((v) => {
        const variant = v.kind === 'named' ? ctx.principal.dtos.get(v.name) : undefined;
        return variant ? [variant] : [];
      });
      const mapping = Object.entries(type.discriminator?.mapping ?? {}).flatMap(([value, target]) => {
        const variant = variants.find((v) => target === v.type.originalName || target === v.type.name || target.endsWith(`/${v.type.originalName ?? v.type.name}`));
        return variant ? [ann(use(file, 'media.DiscriminatorMapping'), [['value', str(value)], ['schema', lit(`${file.use(variant.ref.fqn)}.class`)]])] : [];
      });
      return ann(Schema, [
        ...common,
        [type.mode, arr(variants.map((v) => lit(`${file.use(v.ref.fqn)}.class`)))],
        ['discriminatorProperty', optStr(type.discriminator?.propertyName)],
        ['discriminatorMapping', mapping.length > 0 ? arr(mapping) : undefined],
        ...tail,
      ]);
    }
    case 'object':
      return undefined;
  }
}

function content(ctx: JavaContext, model: ContentModel, file: JavaFile): JValue {
  return ann(use(file, 'media.Content'), [
    ['mediaType', str(model.rawMediaType)],
    ['schema', model.type ? valueSchema(ctx, model.type, file) : undefined],
  ]);
}

const STYLE: Record<string, string> = {
  matrix: 'MATRIX', label: 'LABEL', form: 'FORM', simple: 'SIMPLE', spaceDelimited: 'SPACEDELIMITED', pipeDelimited: 'PIPEDELIMITED', deepObject: 'DEEPOBJECT',
};

/**
 * `@Parameter` of a parameter. Uses `ref` when the spec reuses a component whose name equals the
 * parameter's: in the annotation, `name` is both the component's key and the parameter's name, so
 * a component `xFapiInteractionId` for the header `x-fapi-interaction-id` is written in full in
 * each operation.
 */
export function parameterAnnotation(ctx: JavaContext, parameter: ParameterModel, file: JavaFile, component = false): JValue {
  const Parameter = use(file, 'parameters.Parameter');
  if (!component && parameterUsesRef(parameter)) return ann(Parameter, [['ref', str(parameter.component!)]]);
  return ann(Parameter, [
    ['name', component ? str(parameter.name) : undefined],
    ['in', component ? lit(`${use(file, 'enums.ParameterIn')}.${parameter.in.toUpperCase()}`) : undefined],
    ['description', optStr(parameter.description)],
    ['required', flag(parameter.required)],
    ['deprecated', flag(parameter.deprecated)],
    ['style', parameter.style && STYLE[parameter.style] ? lit(`${use(file, 'enums.ParameterStyle')}.${STYLE[parameter.style]}`) : undefined],
    ['explode', parameter.explode === undefined ? undefined : lit(`${use(file, 'enums.Explode')}.${parameter.explode ? 'TRUE' : 'FALSE'}`)],
    ['example', valueText(parameter.example)],
    ['schema', valueSchema(ctx, parameter.type, file)],
    ['extensions', extensions(file, parameter.extensions)],
  ]);
}

export function parameterUsesRef(parameter: ParameterModel): boolean {
  return parameter.component !== undefined && parameter.component === parameter.name;
}

export function requestBodyAnnotation(ctx: JavaContext, body: RequestBodyModel, file: JavaFile, component?: string): JValue {
  const RequestBody = use(file, 'parameters.RequestBody');
  if (!component && body.component) return ann(RequestBody, [['ref', str(body.component)]]);
  return ann(RequestBody, [
    ['name', optStr(component)],
    ['description', optStr(body.description)],
    ['required', flag(body.required)],
    ['content', arr(body.contents.map((c) => content(ctx, c, file)))],
  ]);
}

function headerAnnotation(ctx: JavaContext, header: HeaderModel, file: JavaFile, component?: string): JValue {
  const Header = use(file, 'headers.Header');
  if (!component && header.component) return ann(Header, [['name', str(header.name)], ['ref', str(header.component)]]);
  return ann(Header, [
    ['name', str(component ?? header.name)],
    ['description', optStr(header.description)],
    ['required', flag(header.required)],
    ['schema', valueSchema(ctx, header.type, file)],
  ]);
}

function responseAnnotation(ctx: JavaContext, response: ResponseModel, file: JavaFile, component?: string): JValue {
  const APIResponse = use(file, 'responses.APIResponse');
  if (!component && response.component) return ann(APIResponse, [['responseCode', str(response.status)], ['ref', str(response.component)]]);
  return ann(APIResponse, [
    component ? ['name', str(component)] : ['responseCode', str(response.status)],
    ['description', str(response.description ?? '')],
    ['headers', response.headers.length > 0 ? arr(response.headers.map((h) => headerAnnotation(ctx, h, file))) : undefined],
    ['content', response.contents.length > 0 ? arr(response.contents.map((c) => content(ctx, c, file))) : undefined],
  ]);
}

/** Documentation annotations of a resource method: operation, tags, security and responses. */
export function operationAnnotations(ctx: JavaContext, operation: OperationModel, file: JavaFile): JValue[] {
  const out: JValue[] = [
    ann(use(file, 'Operation'), [
      ['operationId', operation.operationIdGenerated ? undefined : str(operation.operationId)],
      ['summary', optStr(operation.summary)],
      ['description', optStr(operation.description)],
      ['extensions', extensions(file, operation.extensions)],
    ]),
  ];
  for (const tag of operation.tags) out.push(ann(use(file, 'tags.Tag'), [['name', str(tag)]]));
  for (const requirement of operation.security) {
    const schemes = requirement.schemes.map((s) =>
      ann(use(file, 'security.SecurityRequirement'), [['name', str(s.scheme)], ['scopes', s.scopes.length > 0 ? arr(s.scopes.map((x) => str(x.raw))) : undefined]]),
    );
    out.push(ann(use(file, 'security.SecurityRequirementsSet'), schemes.length > 0 ? [['value', arr(schemes)]] : []));
  }
  for (const response of operation.responses) out.push(responseAnnotation(ctx, response, file));
  return out;
}

function securityScheme(file: JavaFile, scheme: SecuritySchemeModel): JValue {
  const type = (name: string) => lit(`${use(file, 'enums.SecuritySchemeType')}.${name}`);
  const base: Array<[string, JValue | undefined]> = [['securitySchemeName', str(scheme.name)], ['description', optStr(scheme.description)]];
  const SecurityScheme = use(file, 'security.SecurityScheme');
  switch (scheme.type) {
    case 'apiKey':
      return ann(SecurityScheme, [
        ...base,
        ['type', type('APIKEY')],
        ['apiKeyName', str(scheme.parameterName)],
        ['in', lit(`${use(file, 'enums.SecuritySchemeIn')}.${scheme.in.toUpperCase()}`)],
      ]);
    case 'http':
      return ann(SecurityScheme, [...base, ['type', type('HTTP')], ['scheme', str(scheme.scheme)], ['bearerFormat', optStr(scheme.bearerFormat)]]);
    case 'openIdConnect':
      return ann(SecurityScheme, [...base, ['type', type('OPENIDCONNECT')], ['openIdConnectUrl', str(scheme.openIdConnectUrl)]]);
    case 'oauth2': {
      const OAuthFlow = use(file, 'security.OAuthFlow');
      const OAuthScope = use(file, 'security.OAuthScope');
      const flows = scheme.flows.map((flow): [string, JValue] => [
        flow.flow,
        ann(OAuthFlow, [
          ['authorizationUrl', optStr(flow.authorizationUrl)],
          ['tokenUrl', optStr(flow.tokenUrl)],
          ['refreshUrl', optStr(flow.refreshUrl)],
          ['scopes', flow.scopes.length > 0 ? arr(flow.scopes.map((s) => ann(OAuthScope, [['name', str(s.name)], ['description', str(s.description ?? '')]]))) : undefined],
        ]),
      ]);
      return ann(SecurityScheme, [...base, ['type', type('OAUTH2')], ['flows', ann(use(file, 'security.OAuthFlows'), flows)]]);
    }
  }
}

/** `@OpenAPIDefinition`: info, servers, tags and the components the operations reuse. */
export function definitionAnnotation(ctx: JavaContext, file: JavaFile): JValue {
  const model = ctx.plan.principal.model;
  const info = model.info;
  const Info = ann(use(file, 'info.Info'), [
    ['title', str(info.title)],
    ['version', str(info.version)],
    ['description', optStr(info.description)],
    ['termsOfService', optStr(info.termsOfService)],
    ['contact', info.contact ? ann(use(file, 'info.Contact'), [['name', optStr(info.contact.name)], ['url', optStr(info.contact.url)], ['email', optStr(info.contact.email)]]) : undefined],
    ['license', info.license ? ann(use(file, 'info.License'), [['name', str(info.license.name)], ['url', optStr(info.license.url)]]) : undefined],
  ]);
  const servers = model.servers.map((s) =>
    ann(use(file, 'servers.Server'), [
      ['url', str(s.url)],
      ['description', optStr(s.description)],
      [
        'variables',
        s.variables && Object.keys(s.variables).length > 0
          ? arr(Object.entries(s.variables).map(([name, value]) => ann(use(file, 'servers.ServerVariable'), [['name', str(name)], ['defaultValue', str(value)]])))
          : undefined,
      ],
    ]),
  );
  const tags = model.tags.map((t) => ann(use(file, 'tags.Tag'), [['name', str(t.name)], ['description', optStr(t.description)]]));

  // Components reused by the operations, in alphabetical order.
  const parameters = new Map<string, ParameterModel>();
  const bodies = new Map<string, RequestBodyModel>();
  const responses = new Map<string, ResponseModel>();
  const headers = new Map<string, HeaderModel>();
  for (const operation of model.operations) {
    for (const p of operation.parameters) if (parameterUsesRef(p)) parameters.set(p.component!, p);
    if (operation.requestBody?.component) bodies.set(operation.requestBody.component, operation.requestBody);
    for (const r of operation.responses) {
      if (r.component) responses.set(r.component, r);
      for (const h of r.headers) if (h.component) headers.set(h.component, h);
    }
  }
  const sorted = <T>(map: Map<string, T>) => [...map.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const list = (items: JValue[]) => (items.length > 0 ? arr(items) : undefined);
  const componentAttrs: Array<[string, JValue | undefined]> = [
    ['securitySchemes', list(model.securitySchemes.map((s) => securityScheme(file, s)))],
    ['parameters', list(sorted(parameters).map(([, p]) => parameterAnnotation(ctx, p, file, true)))],
    ['headers', list(sorted(headers).map(([name, h]) => headerAnnotation(ctx, h, file, name)))],
    ['requestBodies', list(sorted(bodies).map(([name, b]) => requestBodyAnnotation(ctx, b, file, name)))],
    ['responses', list(sorted(responses).map(([name, r]) => responseAnnotation(ctx, r, file, name)))],
  ];
  // Only imports Components when there is some component.
  const components = componentAttrs.some(([, v]) => v !== undefined) ? ann(use(file, 'Components'), componentAttrs) : undefined;
  return ann(use(file, 'OpenAPIDefinition'), [
    ['info', Info],
    ['servers', list(servers)],
    ['tags', list(tags)],
    ['components', components],
    ['extensions', extensions(file, model.extensions)],
  ]);
}

/**
 * Documentation files: the `package-info.java` of the `shared.openapi` package with the
 * `@OpenAPIDefinition` and, when the main API has a base path, the filter that strips it from the
 * paths.
 */
export function openApiFiles(ctx: JavaContext, basePath: string | undefined): GeneratedFile[] {
  const pkg = ctx.sharedPackage('openapi');
  const file = new JavaFile(pkg);
  const definition = render(definitionAnnotation(ctx, file), '');
  const files: GeneratedFile[] = [
    { path: javaPath('generated', pkg, 'package-info'), content: file.renderPackageInfo(`@${definition.slice(1)}`) },
  ];
  if (basePath) files.push(javaSource(pkg, 'OpenApiPaths', new JavaFile(pkg), OPEN_API_PATHS));
  return files;
}

const OPEN_API_PATHS = `import java.util.LinkedHashMap;
import java.util.Map;
import org.eclipse.microprofile.config.Config;
import org.eclipse.microprofile.config.ConfigProvider;
import org.eclipse.microprofile.openapi.OASFactory;
import org.eclipse.microprofile.openapi.OASFilter;
import org.eclipse.microprofile.openapi.models.OpenAPI;
import org.eclipse.microprofile.openapi.models.PathItem;
import org.eclipse.microprofile.openapi.models.Paths;

/**
 * Strips from the documentation's paths the service's base path (quarkus.http.root-path and
 * quarkus.rest.path), which Quarkus adds. In the spec, that path is part of the server URL; without
 * the filter, it would show up twice (D47).
 */
public class OpenApiPaths implements OASFilter {

    @Override
    public void filterOpenAPI(OpenAPI openAPI) {
        Config config = ConfigProvider.getConfig();
        String root = config.getOptionalValue("quarkus.http.root-path", String.class).orElse("/");
        String rest = config.getOptionalValue("quarkus.rest.path", String.class).orElse("/");
        String base = (root + "/" + rest).replaceAll("/+", "/").replaceAll("/$", "");
        Paths paths = openAPI.getPaths();
        if (base.isEmpty() || paths == null || paths.getPathItems() == null) {
            return;
        }
        Paths stripped = OASFactory.createPaths();
        for (Map.Entry<String, PathItem> entry : new LinkedHashMap<>(paths.getPathItems()).entrySet()) {
            String path = entry.getKey();
            stripped.addPathItem(path.startsWith(base + "/") ? path.substring(base.length()) : path, entry.getValue());
        }
        openAPI.setPaths(stripped);
    }
}
`;

/** Documentation configuration: the same version as the spec and nothing added automatically. */
export function openApiConfig(ctx: JavaContext, basePath: string | undefined): string[] {
  return [
    '# OpenAPI document at /q/openapi, generated from the annotations and equivalent to the main API spec (D47)',
    `quarkus.smallrye-openapi.open-api-version=${ctx.plan.principal.model.openapiVersion}`,
    ...(basePath ? [`mp.openapi.filter=${ctx.shared('OpenApiPaths').fqn}`] : []),
    'quarkus.smallrye-openapi.auto-add-tags=false',
    'quarkus.smallrye-openapi.auto-add-operation-summary=false',
    'quarkus.smallrye-openapi.auto-add-server=false',
    'quarkus.smallrye-openapi.auto-add-security=false',
    'quarkus.smallrye-openapi.auto-add-security-requirement=false',
    'quarkus.smallrye-openapi.auto-add-bad-request-response=false',
  ];
}
