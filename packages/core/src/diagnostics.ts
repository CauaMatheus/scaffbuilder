// Diagnostics produced while reading a spec. The parser tolerates common errors in real specs and
// warns instead of failing (D25); only errors that prevent building the model leave `model` absent.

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
  /** JSON pointer of the spec location the diagnostic refers to. */
  pointer: string;
}

/** Accumulates diagnostics, without repeating the same warning for the same spec location. */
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
