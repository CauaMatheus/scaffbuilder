// Diagnósticos produzidos ao ler uma spec. O parser tolera erros comuns em specs reais e avisa
// em vez de falhar (D25); só erros que impedem montar o modelo fazem `model` ficar ausente.

export type Severity = 'error' | 'warning' | 'info';

export type DiagnosticCode =
  | 'yaml-syntax'
  | 'yaml-too-large'
  | 'document-not-object'
  | 'version-missing'
  | 'version-unsupported'
  | 'ref-external'
  | 'ref-not-found'
  | 'ref-invalid'
  | 'ref-cycle'
  | 'operation-id-missing'
  | 'operation-id-duplicate'
  | 'parameter-invalid'
  | 'parameter-header-reserved'
  | 'path-parameter-undeclared'
  | 'path-parameter-not-in-path'
  | 'path-parameter-not-required'
  | 'security-scheme-unknown'
  | 'security-scheme-invalid'
  | 'scope-case-mismatch'
  | 'schema-type-unknown'
  | 'schema-not-unsupported'
  | 'schema-allof-mixed'
  | 'schema-oneof-with-properties'
  | 'type-name-adjusted';

export interface Diagnostic {
  severity: Severity;
  code: DiagnosticCode;
  message: string;
  /** JSON pointer do ponto da spec a que o diagnóstico se refere. */
  pointer: string;
}

/** Acumula diagnósticos, sem repetir o mesmo aviso para o mesmo ponto da spec. */
export class Diagnostics {
  readonly items: Diagnostic[] = [];
  private readonly seen = new Set<string>();

  error(code: DiagnosticCode, message: string, pointer: string): void {
    this.add({ severity: 'error', code, message, pointer });
  }

  warning(code: DiagnosticCode, message: string, pointer: string): void {
    this.add({ severity: 'warning', code, message, pointer });
  }

  info(code: DiagnosticCode, message: string, pointer: string): void {
    this.add({ severity: 'info', code, message, pointer });
  }

  private add(diagnostic: Diagnostic): void {
    const key = `${diagnostic.code}|${diagnostic.pointer}|${diagnostic.message}`;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.items.push(diagnostic);
  }

  hasErrors(): boolean {
    return this.items.some((d) => d.severity === 'error');
  }
}
