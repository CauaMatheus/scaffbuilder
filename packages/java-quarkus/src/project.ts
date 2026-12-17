// Build, configuration and initial files of the generated project (D4, D32, D37, D39).

import { serializeProject, type ArtifactGenerator, type GeneratedFile } from '@scaffbuilder/core';
import type { ClientInfo, JavaContext } from './context.ts';
import { errorResponsesFile } from './errors.ts';
import { openApiConfig, openApiFiles } from './openapi.ts';
import { JAVA_RELEASE, QUARKUS_VERSION } from './options.ts';
import { sharedFiles } from './shared.ts';

const BUILD_HELPER_VERSION = '3.9.0';
const COMPILER_PLUGIN_VERSION = '3.15.0';
const SUREFIRE_VERSION = '3.5.6';

function envName(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
}

function xml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Base path of the main API: the path of the first server (`/open-banking/accounts/v2`). */
export function principalBasePath(ctx: JavaContext): string | undefined {
  const server = ctx.plan.principal.model.servers[0];
  if (!server) return undefined;
  const url = server.url.replace(/\{([^}]+)\}/g, (whole, name: string) => server.variables?.[name] ?? whole);
  const path = /^(?:[a-z][a-z0-9+.-]*:\/\/[^/]*)?(\/[^?#]*)?/i.exec(url)?.[1] ?? '';
  const trimmed = path.replace(/\/+$/, '');
  return trimmed.length > 0 ? trimmed : undefined;
}

function origin(url: string): string | undefined {
  return /^(https?:\/\/[^/]+)/i.exec(url)?.[1];
}

interface Dependency {
  artifactId: string;
  scope?: 'test';
  reason: string;
}

export function dependencies(ctx: JavaContext): Dependency[] {
  const kinds = new Set(ctx.clients.map((c) => c.plan.settings.auth.kind));
  const deps: Dependency[] = [
    { artifactId: 'quarkus-rest-jackson', reason: 'endpoints of the main API' },
    { artifactId: 'quarkus-hibernate-validator', reason: 'Bean Validation (D36)' },
    { artifactId: 'quarkus-smallrye-openapi', reason: 'OpenAPI document generated from the annotations, at /q/openapi (D47)' },
    { artifactId: 'quarkus-smallrye-context-propagation', reason: 'request context in the parallel calls (D16)' },
    { artifactId: 'quarkus-arc', reason: 'CDI' },
  ];
  if (ctx.clients.length > 0) deps.push({ artifactId: 'quarkus-rest-client-jackson', reason: 'clients of the secondary APIs' });
  if (ctx.principalOidc) deps.push({ artifactId: 'quarkus-oidc', reason: 'validation of the main API token (D12)' });
  if (kinds.has('clientCredentials')) {
    deps.push({ artifactId: 'quarkus-oidc-client', reason: 'client credentials (D14)' });
    deps.push({ artifactId: 'quarkus-rest-client-oidc-filter', reason: 'client credentials in the clients (D14)' });
  }
  if (kinds.has('propagate')) deps.push({ artifactId: 'quarkus-rest-client-oidc-token-propagation', reason: 'propagation of the received token (D14)' });
  if (ctx.options.observability === 'opentelemetry') deps.push({ artifactId: 'quarkus-opentelemetry', reason: 'observability (D37)' });
  deps.push({ artifactId: 'quarkus-junit', scope: 'test', reason: 'tests' });
  return deps;
}

function pom(ctx: JavaContext): string {
  const o = ctx.options;
  const deps = dependencies(ctx)
    .map(
      (d) => `        <!-- ${xml(d.reason)} -->
        <dependency>
            <groupId>io.quarkus</groupId>
            <artifactId>${d.artifactId}</artifactId>${d.scope ? `\n            <scope>${d.scope}</scope>` : ''}
        </dependency>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>
    <groupId>${o.groupId}</groupId>
    <artifactId>${o.artifactId}</artifactId>
    <version>1.0.0-SNAPSHOT</version>
    <packaging>quarkus</packaging>

    <properties>
        <build-helper-plugin.version>${BUILD_HELPER_VERSION}</build-helper-plugin.version>
        <compiler-plugin.version>${COMPILER_PLUGIN_VERSION}</compiler-plugin.version>
        <maven.compiler.release>${JAVA_RELEASE}</maven.compiler.release>
        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
        <project.reporting.outputEncoding>UTF-8</project.reporting.outputEncoding>
        <quarkus.platform.artifact-id>quarkus-bom</quarkus.platform.artifact-id>
        <quarkus.platform.group-id>io.quarkus.platform</quarkus.platform.group-id>
        <quarkus.platform.version>${QUARKUS_VERSION}</quarkus.platform.version>
        <skipITs>true</skipITs>
        <surefire-plugin.version>${SUREFIRE_VERSION}</surefire-plugin.version>
    </properties>

    <dependencyManagement>
        <dependencies>
            <dependency>
                <groupId>\${quarkus.platform.group-id}</groupId>
                <artifactId>\${quarkus.platform.artifact-id}</artifactId>
                <version>\${quarkus.platform.version}</version>
                <type>pom</type>
                <scope>import</scope>
            </dependency>
        </dependencies>
    </dependencyManagement>

    <dependencies>
${deps}
    </dependencies>

    <build>
        <plugins>
            <plugin>
                <groupId>\${quarkus.platform.group-id}</groupId>
                <artifactId>quarkus-maven-plugin</artifactId>
                <version>\${quarkus.platform.version}</version>
                <extensions>true</extensions>
            </plugin>
            <!-- Code generated by scaffbuilder: src/generated is recreated on every generation (D4). -->
            <plugin>
                <groupId>org.codehaus.mojo</groupId>
                <artifactId>build-helper-maven-plugin</artifactId>
                <version>\${build-helper-plugin.version}</version>
                <executions>
                    <execution>
                        <id>scaffbuilder-sources</id>
                        <phase>generate-sources</phase>
                        <goals>
                            <goal>add-source</goal>
                        </goals>
                        <configuration>
                            <sources>
                                <source>src/generated/java</source>
                            </sources>
                        </configuration>
                    </execution>
                    <execution>
                        <id>scaffbuilder-resources</id>
                        <phase>generate-resources</phase>
                        <goals>
                            <goal>add-resource</goal>
                        </goals>
                        <configuration>
                            <resources>
                                <resource>
                                    <directory>src/generated/resources</directory>
                                </resource>
                            </resources>
                        </configuration>
                    </execution>
                </executions>
            </plugin>
            <plugin>
                <artifactId>maven-compiler-plugin</artifactId>
                <version>\${compiler-plugin.version}</version>
                <configuration>
                    <parameters>true</parameters>
                </configuration>
            </plugin>
            <plugin>
                <artifactId>maven-surefire-plugin</artifactId>
                <version>\${surefire-plugin.version}</version>
                <configuration>
                    <argLine>@{argLine} -XX:+UseCompactObjectHeaders</argLine>
                    <systemPropertyVariables>
                        <java.util.logging.manager>org.jboss.logmanager.LogManager</java.util.logging.manager>
                        <maven.home>\${maven.home}</maven.home>
                    </systemPropertyVariables>
                </configuration>
            </plugin>
            <plugin>
                <artifactId>maven-failsafe-plugin</artifactId>
                <version>\${surefire-plugin.version}</version>
                <executions>
                    <execution>
                        <goals>
                            <goal>integration-test</goal>
                            <goal>verify</goal>
                        </goals>
                    </execution>
                </executions>
                <configuration>
                    <argLine>@{argLine}</argLine>
                    <systemPropertyVariables>
                        <native.image.path>\${project.build.directory}/\${project.build.finalName}-runner</native.image.path>
                        <java.util.logging.manager>org.jboss.logmanager.LogManager</java.util.logging.manager>
                        <maven.home>\${maven.home}</maven.home>
                    </systemPropertyVariables>
                </configuration>
            </plugin>
        </plugins>
    </build>

    <profiles>
        <!-- Native image (D38): mvn package -Dnative -->
        <profile>
            <id>native</id>
            <activation>
                <property>
                    <name>native</name>
                </property>
            </activation>
            <properties>
                <quarkus.package.jar.enabled>false</quarkus.package.jar.enabled>
                <skipITs>false</skipITs>
                <quarkus.native.enabled>true</quarkus.native.enabled>
            </properties>
        </profile>
    </profiles>
</project>
`;
}

/** Environment variables the generated project reads (secrets and addresses without a default). */
export function environmentVariables(ctx: JavaContext): Array<{ name: string; description: string }> {
  const vars: Array<{ name: string; description: string }> = [];
  for (const client of ctx.clients) {
    for (const secret of client.plan.settings.secrets) vars.push({ name: secret, description: `${client.title}: authentication secret` });
    if (!client.plan.settings.baseUrl) vars.push({ name: `${envName(client.codeName)}_URL`, description: `${client.title}: base URL` });
    if (client.plan.settings.mtls) {
      vars.push({ name: `${envName(client.codeName)}_KEYSTORE_PATH`, description: `${client.title}: PKCS#12 keystore with the client certificate` });
      vars.push({ name: `${envName(client.codeName)}_KEYSTORE_PASSWORD`, description: `${client.title}: keystore password` });
    }
  }
  return vars;
}

function clientConfig(client: ClientInfo): string[] {
  const s = client.plan.settings;
  const key = client.codeName;
  const env = envName(client.codeName);
  const lines = [`# ${client.title}`, `quarkus.rest-client.${key}.url=${s.baseUrl ?? `\${${env}_URL}`}`];
  lines.push(`quarkus.rest-client.${key}.connect-timeout=${s.timeoutMs}`, `quarkus.rest-client.${key}.read-timeout=${s.timeoutMs}`);
  const auth = s.auth;
  const [first, second] = s.secrets;
  switch (auth.kind) {
    case 'apiKey':
      lines.push(`${client.configPrefix}.api-key=\${${first}}`);
      break;
    case 'basic':
      lines.push(`${client.configPrefix}.username=\${${first}}`, `${client.configPrefix}.password=\${${second}}`);
      break;
    case 'bearer':
      lines.push(`${client.configPrefix}.token=\${${first}}`);
      break;
    case 'clientCredentials': {
      const base = origin(auth.tokenUrl) ?? auth.tokenUrl;
      lines.push(
        `quarkus.oidc-client.${key}.auth-server-url=${base}`,
        `quarkus.oidc-client.${key}.discovery-enabled=false`,
        `quarkus.oidc-client.${key}.token-path=${auth.tokenUrl}`,
        `quarkus.oidc-client.${key}.client-id=\${${first}}`,
        `quarkus.oidc-client.${key}.credentials.secret=\${${second}}`,
        `quarkus.oidc-client.${key}.grant.type=client`,
      );
      if (auth.scopes.length > 0) lines.push(`quarkus.oidc-client.${key}.scopes=${auth.scopes.join(',')}`);
      break;
    }
    default:
      break;
  }
  if (s.mtls) {
    lines.push(
      `quarkus.rest-client.${key}.tls-configuration-name=${key}`,
      `quarkus.tls.${key}.key-store.p12.path=\${${env}_KEYSTORE_PATH}`,
      `quarkus.tls.${key}.key-store.p12.password=\${${env}_KEYSTORE_PASSWORD}`,
    );
  }
  return lines;
}

function generatedConfig(ctx: JavaContext): string {
  const lines = [
    '# Generated by scaffbuilder. Do not edit: this file is recreated on every generation (D4).',
    '# To change a value, set the same key in src/main/resources/application.properties,',
    '# which takes precedence over this file.',
    '',
  ];
  const basePath = principalBasePath(ctx);
  if (basePath) lines.push('# Base path of the main API (the spec\'s server)', `quarkus.rest.path=${basePath}`, '');
  lines.push('# Fields without a value are left out of the JSON: in OpenAPI 3.0, null is only valid with nullable: true', 'quarkus.jackson.serialization-inclusion=non-null', '');
  lines.push(...openApiConfig(ctx, basePath), '');

  if (ctx.principalOidc) {
    const model = ctx.plan.principal.model;
    const oidc = model.securitySchemes.find((s) => s.type === 'openIdConnect');
    let server: string;
    if (oidc?.type === 'openIdConnect') {
      server = oidc.openIdConnectUrl.replace(/\/\.well-known\/openid-configuration\/?$/, '');
    } else {
      server = '${OIDC_AUTH_SERVER_URL}';
      ctx.warnOnce('oidc-url', 'A principal usa OAuth2 sem OpenID Connect: informe o servidor de autorização em OIDC_AUTH_SERVER_URL.');
    }
    lines.push(
      '# Validation of the main API token (D12); the scopes come from the scope claim',
      `quarkus.oidc.auth-server-url=${server}`,
      'quarkus.oidc.application-type=service',
      'quarkus.oidc.roles.role-claim-path=scope',
      '',
    );
  }
  for (const client of ctx.clients) lines.push(...clientConfig(client), '');
  if (ctx.options.observability === 'opentelemetry') {
    lines.push('# OpenTelemetry (D37): off in dev and test, where there is usually no collector', '%dev.quarkus.otel.sdk.disabled=true', '%test.quarkus.otel.sdk.disabled=true', '');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

function readme(ctx: JavaContext): string {
  const o = ctx.options;
  const vars = environmentVariables(ctx);
  const todos: string[] = [];
  for (const group of ctx.groups) {
    const missing = group.endpoints.filter((e) => !e.implemented).map((e) => e.operationId);
    if (missing.length > 0) todos.push(`- \`${group.hooks.name}\`: ${missing.map((m) => `\`${m}\``).join(', ')} ${missing.length === 1 ? 'has no flow and answers' : 'have no flow and answer'} 501 until implemented in the hook.`);
  }
  for (const client of ctx.clients) {
    if (client.tokenProvider) todos.push(`- \`${client.tokenProvider.name}\`: implement how the service gets the token for ${client.title}.`);
  }
  return `# ${o.artifactId}

Java ${JAVA_RELEASE} + Quarkus ${QUARKUS_VERSION} service generated by scaffbuilder from
**${ctx.principal.title}**${ctx.clients.length > 0 ? `, calling ${ctx.clients.map((c) => `**${c.title}**`).join(', ')}` : ''}.

## How the code is organized

- \`src/generated\` belongs to scaffbuilder: it is deleted and recreated on every generation.
  Before extracting a new zip, delete \`src/generated\`; extracting over it would leave old classes.
- \`src/main\` is yours: after the first generation, the zip no longer writes to it.
- Rules the mapping cannot express go in the hooks: create a bean in \`src/main\` that
  implements the group's \`*Hooks\` interface and override only the methods you need.
- The generated configuration is in \`src/generated/resources/META-INF/microprofile-config.properties\`.
  Any key set in \`application.properties\` takes precedence over it.
- \`src/generated/scaffbuilder.json\` is the scaffbuilder project that generated this code; open it
  in scaffbuilder to change the mappings and generate again.
${todos.length > 0 ? `\n## Still to implement\n\n${todos.join('\n')}\n` : ''}${
    vars.length > 0
      ? `\n## Environment variables\n\nSecrets never live in the project; the service reads these variables:\n\n${vars.map((v) => `- \`${v.name}\`: ${v.description}`).join('\n')}\n`
      : ''
  }
## Running

\`\`\`bash
mvn quarkus:dev
\`\`\`

In production, the JVM must run with \`-XX:+UseCompactObjectHeaders\`, which shrinks every
object's header (already set in \`src/main/docker/Dockerfile.jvm\`). Native image:
\`mvn package -Dnative\`.
`;
}

const GITIGNORE = `# Maven
target/
pom.xml.tag
pom.xml.releaseBackup
pom.xml.versionsBackup
release.properties
.flattened-pom.xml

# IDEs
.project
.classpath
.settings/
bin/
.idea
*.iml
.vscode
.factorypath

# System
.DS_Store
*.swp

# Local environment
.env
`;

const DOCKERFILE = `# JVM image: mvn package && docker build -f src/main/docker/Dockerfile.jvm -t app .
FROM registry.access.redhat.com/ubi9/openjdk-25-runtime:1.24

ENV LANGUAGE='en_US:en'

COPY --chown=185 target/quarkus-app/lib/ /deployments/lib/
COPY --chown=185 target/quarkus-app/*.jar /deployments/
COPY --chown=185 target/quarkus-app/app/ /deployments/app/
COPY --chown=185 target/quarkus-app/quarkus/ /deployments/quarkus/

EXPOSE 8080
USER 185
# -XX:+UseCompactObjectHeaders shrinks every object's header (D32).
ENV JAVA_OPTS_APPEND="-XX:+UseCompactObjectHeaders -Dquarkus.http.host=0.0.0.0 -Djava.util.logging.manager=org.jboss.logmanager.LogManager"
ENV JAVA_APP_JAR="/deployments/quarkus-run.jar"

ENTRYPOINT [ "/opt/jboss/container/java/run/run-java.sh" ]
`;

export class ProjectGenerator implements ArtifactGenerator<JavaContext> {
  generate(ctx: JavaContext): GeneratedFile[] {
    const files: GeneratedFile[] = [
      ...sharedFiles(ctx),
      ...openApiFiles(ctx, principalBasePath(ctx)),
      errorResponsesFile(ctx),
      { path: 'src/generated/resources/META-INF/microprofile-config.properties', content: generatedConfig(ctx) },
      { path: 'src/generated/scaffbuilder.json', content: serializeProject(ctx.plan.project) },
    ];
    if (ctx.options.includeInitialFiles) {
      files.push(
        { path: 'pom.xml', content: pom(ctx) },
        { path: 'README.md', content: readme(ctx) },
        { path: '.gitignore', content: GITIGNORE },
        { path: '.dockerignore', content: '*\n!target/*-runner\n!target/*-runner.jar\n!target/lib/*\n!target/quarkus-app/*\n' },
        { path: 'src/main/docker/Dockerfile.jvm', content: DOCKERFILE },
        {
          path: 'src/main/resources/application.properties',
          content: `# Your configuration: takes precedence over the generated one in src/generated/resources/META-INF (D4).\nquarkus.application.name=${ctx.options.artifactId}\n`,
        },
      );
    }
    return files;
  }
}
