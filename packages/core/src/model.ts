// Modelo neutro de uma API (docs/decisions.md, D2).
//
// É o que o canvas mostra e o que as Factories consomem. Não depende de linguagem de destino:
// nomes de tipo são PascalCase sem caracteres inválidos, e cada Factory decide sufixos,
// prefixos e palavras reservadas da sua linguagem.
//
// O modelo é JSON puro (sem classes nem funções), para poder ir no arquivo de projeto (D34)
// e em snapshots. Coleções seguem a ordem do documento, exceto `types`, ordenado por nome.

import type { Diagnostic } from './diagnostics.ts';

/** Extensões `x-*` do OpenAPI, preservadas como vieram (D25). */
export type Extensions = Record<string, unknown>;

export interface ApiModel {
  /** Versão do formato deste modelo, para o arquivo de projeto. */
  modelVersion: 1;
  openapiVersion: string;
  info: ApiInfo;
  servers: ServerModel[];
  tags: TagModel[];
  securitySchemes: SecuritySchemeModel[];
  operations: OperationModel[];
  /** Tipos nomeados (objetos, enums e uniões), ordenados por nome. */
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
  /** Valor padrão de cada variável de `{variavel}` na URL. */
  variables?: Record<string, string>;
}

export interface TagModel {
  name: string;
  description?: string;
}

// ---------------------------------------------------------------------------
// Tipos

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

/** Uso de um tipo: inline (primitivo, array, mapa, qualquer) ou referência a um tipo nomeado. */
export type TypeRef = PrimitiveRef | ArrayRef | MapRef | NamedRef | AnyRef;

interface TypeRefBase {
  nullable?: boolean;
  /** `description` do schema, quando ele não é um tipo nomeado (primitivo, lista ou mapa). */
  description?: string;
  /** `example` do schema (só em schemas inline; um `$ref` não tem irmãos no OpenAPI 3.0). */
  example?: unknown;
}

export interface PrimitiveRef extends TypeRefBase {
  kind: 'primitive';
  type: PrimitiveKind;
  /** `format` como veio da spec (`date-time`, `int64`, `double`…); cada Factory decide o que fazer. */
  format?: string;
  constraints?: Constraints;
  extensions?: Extensions;
}

export interface ArrayRef extends TypeRefBase {
  kind: 'array';
  items: TypeRef;
  constraints?: Constraints;
}

/** Objeto livre com chaves arbitrárias (`additionalProperties` com schema, ou objeto sem propriedades). */
export interface MapRef extends TypeRefBase {
  kind: 'map';
  values: TypeRef;
  constraints?: Constraints;
}

export interface NamedRef extends TypeRefBase {
  kind: 'named';
  name: string;
}

/** Schema sem informação de tipo (`{}`). */
export interface AnyRef extends TypeRefBase {
  kind: 'any';
}

export type NamedType = ObjectType | EnumType | UnionType;

interface NamedTypeBase {
  name: string;
  /** Nome original na spec, quando o nome teve de ser ajustado. */
  originalName?: string;
  /** JSON pointer do schema que originou o tipo. */
  origin: string;
  /** `true` para tipos que não vêm de `components/schemas` (schemas inline). */
  synthetic: boolean;
  description?: string;
  example?: unknown;
  extensions?: Extensions;
}

export interface ObjectType extends NamedTypeBase {
  kind: 'object';
  /** Tipos herdados via `allOf` (D18). As propriedades deles não são repetidas em `properties`. */
  parents: string[];
  properties: PropertyModel[];
  additionalProperties: AdditionalProperties;
}

export type AdditionalProperties =
  | { kind: 'allowed' }
  | { kind: 'forbidden' }
  | { kind: 'typed'; type: TypeRef };

export interface PropertyModel {
  /** Nome da propriedade no JSON. */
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
  /** Propriedades declaradas ao lado do `oneOf`, comuns a todas as variantes. */
  commonProperties: PropertyModel[];
}

// ---------------------------------------------------------------------------
// Operações

export type HttpMethod = 'get' | 'put' | 'post' | 'delete' | 'options' | 'head' | 'patch' | 'trace';

export interface OperationModel {
  operationId: string;
  /** `true` quando a spec não tinha `operationId` e o nome foi gerado. */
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
  /** Alternativas (OU); dentro de cada uma, esquemas exigidos juntos (E) (D13). */
  security: SecurityRequirementModel[];
  /** De onde veio a segurança efetiva: da operação, da raiz da spec, ou de nenhum lugar. */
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
  /** `example` do próprio parâmetro (o do schema fica no `type`). */
  example?: unknown;
  /** Nome em `components/parameters`, quando a operação usa `$ref`. */
  component?: string;
  origin: string;
  extensions?: Extensions;
}

export interface RequestBodyModel {
  required: boolean;
  description?: string;
  contents: ContentModel[];
  /** Nome em `components/requestBodies`, quando a operação usa `$ref`. */
  component?: string;
}

export interface ResponseModel {
  /** `200`, `2XX` ou `default`. */
  status: string;
  description?: string;
  headers: HeaderModel[];
  contents: ContentModel[];
  /** Nome em `components/responses`, quando a operação usa `$ref`. */
  component?: string;
}

export interface HeaderModel {
  name: string;
  required: boolean;
  type: TypeRef;
  description?: string;
  example?: unknown;
  /** Nome em `components/headers`, quando a resposta usa `$ref`. */
  component?: string;
}

/**
 * Como o corpo é codificado. Na v1 só `json` e `jwt` são mapeáveis (D15, D25);
 * os outros aparecem no canvas como não suportados.
 */
export type MediaKind = 'json' | 'jwt' | 'xml' | 'form' | 'multipart' | 'text' | 'binary' | 'other';

export interface ContentModel {
  /** Media type normalizado, sem parâmetros e em minúsculas (`application/json`). */
  mediaType: string;
  /** Media type como veio na spec (`application/json; charset=utf-8`). */
  rawMediaType: string;
  kind: MediaKind;
  type?: TypeRef;
}

// ---------------------------------------------------------------------------
// Segurança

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
  /** `bearer`, `basic`… em minúsculas. */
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
 * Um escopo exigido. Escopos com `:` que não estão declarados no esquema são tratados como
 * parametrizados: `consent:consentId` vira base `consent` e parâmetro `consentId` (D7).
 */
export interface ScopeModel {
  raw: string;
  base: string;
  parameter?: string;
}

// ---------------------------------------------------------------------------

export interface LoadResult {
  /** Ausente quando o documento não pôde ser lido (erro de YAML, versão não suportada…). */
  model?: ApiModel;
  diagnostics: Diagnostic[];
}
