// Neutral model of an API (docs/decisions.md, D2).
//
// It is what the canvas shows and what the Factories consume. It does not depend on the target
// language: type names are PascalCase without invalid characters, and each Factory decides the
// suffixes, prefixes and reserved words of its language.
//
// The model is plain JSON (no classes or functions), so it can go into the project file (D34)
// and into snapshots. Collections follow document order, except `types`, sorted by name.

import type { Diagnostic } from './diagnostics.ts';

/** OpenAPI `x-*` extensions, preserved as they came (D25). */
export type Extensions = Record<string, unknown>;

export interface ApiModel {
  /** Format version of this model, for the project file. */
  modelVersion: 1;
  openapiVersion: string;
  info: ApiInfo;
  servers: ServerModel[];
  tags: TagModel[];
  securitySchemes: SecuritySchemeModel[];
  operations: OperationModel[];
  /** Named types (objects, enums and unions), sorted by name. */
  types: NamedType[];
  extensions?: Extensions;
}

export interface ApiInfo {
  title: string;
  version: string;
  description?: string;
  termsOfService?: string;
  contact?: { name?: string; url?: string; email?: string };
  license?: { name: string; url?: string };
}

export interface ServerModel {
  url: string;
  description?: string;
  /** Default value of each `{variable}` in the URL. */
  variables?: Record<string, string>;
}

export interface TagModel {
  name: string;
  description?: string;
}

// ---------------------------------------------------------------------------
// Types

export interface Constraints {
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: boolean;
  exclusiveMaximum?: boolean;
  multipleOf?: number;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  default?: unknown;
}

export type PrimitiveKind = 'string' | 'integer' | 'number' | 'boolean';

/** Use of a type: inline (primitive, array, map, any) or a reference to a named type. */
export type TypeRef = PrimitiveRef | ArrayRef | MapRef | NamedRef | AnyRef;

interface TypeRefBase {
  nullable?: boolean;
  /** The schema's `description`, when it is not a named type (primitive, list or map). */
  description?: string;
  /** The schema's `example` (only in inline schemas; a `$ref` has no siblings in OpenAPI 3.0). */
  example?: unknown;
}

export interface PrimitiveRef extends TypeRefBase {
  kind: 'primitive';
  type: PrimitiveKind;
  /** `format` as it came from the spec (`date-time`, `int64`, `double`…); each Factory decides what to do. */
  format?: string;
  constraints?: Constraints;
  extensions?: Extensions;
}

export interface ArrayRef extends TypeRefBase {
  kind: 'array';
  items: TypeRef;
  constraints?: Constraints;
}

/** Free-form object with arbitrary keys (`additionalProperties` with a schema, or an object without properties). */
export interface MapRef extends TypeRefBase {
  kind: 'map';
  values: TypeRef;
  constraints?: Constraints;
}

export interface NamedRef extends TypeRefBase {
  kind: 'named';
  name: string;
}

/** Schema with no type information (`{}`). */
export interface AnyRef extends TypeRefBase {
  kind: 'any';
}

export type NamedType = ObjectType | EnumType | UnionType;

interface NamedTypeBase {
  name: string;
  /** Original name in the spec, when the name had to be adjusted. */
  originalName?: string;
  /** JSON pointer of the schema the type came from. */
  origin: string;
  /** `true` for types that do not come from `components/schemas` (inline schemas). */
  synthetic: boolean;
  description?: string;
  example?: unknown;
  extensions?: Extensions;
}

export interface ObjectType extends NamedTypeBase {
  kind: 'object';
  /** Types inherited via `allOf` (D18). Their properties are not repeated in `properties`. */
  parents: string[];
  properties: PropertyModel[];
  additionalProperties: AdditionalProperties;
}

export type AdditionalProperties =
  | { kind: 'allowed' }
  | { kind: 'forbidden' }
  | { kind: 'typed'; type: TypeRef };

export interface PropertyModel {
  /** Property name in the JSON. */
  name: string;
  type: TypeRef;
  required: boolean;
  description?: string;
  readOnly?: boolean;
  writeOnly?: boolean;
  deprecated?: boolean;
}

export interface EnumType extends NamedTypeBase {
  kind: 'enum';
  base: PrimitiveKind;
  values: Array<string | number | boolean>;
}

/** `oneOf` / `anyOf` (D18). */
export interface UnionType extends NamedTypeBase {
  kind: 'union';
  mode: 'oneOf' | 'anyOf';
  variants: TypeRef[];
  discriminator?: { propertyName: string; mapping?: Record<string, string> };
  /** Properties declared next to the `oneOf`, common to all variants. */
  commonProperties: PropertyModel[];
}

// ---------------------------------------------------------------------------
// Operations

export type HttpMethod = 'get' | 'put' | 'post' | 'delete' | 'options' | 'head' | 'patch' | 'trace';

export interface OperationModel {
  operationId: string;
  /** `true` when the spec had no `operationId` and the name was generated. */
  operationIdGenerated?: boolean;
  method: HttpMethod;
  path: string;
  tags: string[];
  summary?: string;
  description?: string;
  deprecated?: boolean;
  parameters: ParameterModel[];
  requestBody?: RequestBodyModel;
  responses: ResponseModel[];
  /** Alternatives (OR); within each one, schemes required together (AND) (D13). */
  security: SecurityRequirementModel[];
  /** Where the effective security came from: the operation, the spec root, or nowhere. */
  securitySource: 'operation' | 'global' | 'none';
  origin: string;
  extensions?: Extensions;
}

export type ParameterLocation = 'path' | 'query' | 'header' | 'cookie';

export interface ParameterModel {
  name: string;
  in: ParameterLocation;
  required: boolean;
  type: TypeRef;
  description?: string;
  deprecated?: boolean;
  style?: string;
  explode?: boolean;
  /** The parameter's own `example` (the schema's one stays in `type`). */
  example?: unknown;
  /** Name in `components/parameters`, when the operation uses `$ref`. */
  component?: string;
  origin: string;
  extensions?: Extensions;
}

export interface RequestBodyModel {
  required: boolean;
  description?: string;
  contents: ContentModel[];
  /** Name in `components/requestBodies`, when the operation uses `$ref`. */
  component?: string;
}

export interface ResponseModel {
  /** `200`, `2XX` or `default`. */
  status: string;
  description?: string;
  headers: HeaderModel[];
  contents: ContentModel[];
  /** Name in `components/responses`, when the operation uses `$ref`. */
  component?: string;
}

export interface HeaderModel {
  name: string;
  required: boolean;
  type: TypeRef;
  description?: string;
  example?: unknown;
  /** Name in `components/headers`, when the response uses `$ref`. */
  component?: string;
}

/**
 * How the body is encoded. In v1 only `json` and `jwt` can be mapped (D15, D25);
 * the others show up on the canvas as unsupported.
 */
export type MediaKind = 'json' | 'jwt' | 'xml' | 'form' | 'multipart' | 'text' | 'binary' | 'other';

export interface ContentModel {
  /** Normalized media type, without parameters and in lowercase (`application/json`). */
  mediaType: string;
  /** Media type as it came in the spec (`application/json; charset=utf-8`). */
  rawMediaType: string;
  kind: MediaKind;
  type?: TypeRef;
}

// ---------------------------------------------------------------------------
// Security

export type SecuritySchemeModel =
  | ApiKeySchemeModel
  | HttpSchemeModel
  | OAuth2SchemeModel
  | OpenIdConnectSchemeModel;

interface SecuritySchemeBase {
  name: string;
  description?: string;
  extensions?: Extensions;
}

export interface ApiKeySchemeModel extends SecuritySchemeBase {
  type: 'apiKey';
  in: 'query' | 'header' | 'cookie';
  parameterName: string;
}

export interface HttpSchemeModel extends SecuritySchemeBase {
  type: 'http';
  /** `bearer`, `basic`… in lowercase. */
  scheme: string;
  bearerFormat?: string;
}

export interface OAuth2SchemeModel extends SecuritySchemeBase {
  type: 'oauth2';
  flows: OAuth2FlowModel[];
}

export interface OAuth2FlowModel {
  flow: 'authorizationCode' | 'clientCredentials' | 'implicit' | 'password';
  authorizationUrl?: string;
  tokenUrl?: string;
  refreshUrl?: string;
  scopes: Array<{ name: string; description?: string }>;
}

export interface OpenIdConnectSchemeModel extends SecuritySchemeBase {
  type: 'openIdConnect';
  openIdConnectUrl: string;
}

export interface SecurityRequirementModel {
  schemes: Array<{ scheme: string; scopes: ScopeModel[] }>;
}

/**
 * A required scope. Scopes with `:` that are not declared in the scheme are treated as
 * parameterized: `consent:consentId` becomes base `consent` and parameter `consentId` (D7).
 */
export interface ScopeModel {
  raw: string;
  base: string;
  parameter?: string;
}

// ---------------------------------------------------------------------------

export interface LoadResult {
  /** Absent when the document could not be read (YAML error, unsupported version…). */
  model?: ApiModel;
  diagnostics: Diagnostic[];
}
