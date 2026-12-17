// Reads files dropped on the page or picked in the file chooser: OpenAPI specs or a project.

import { parseProject, PROJECT_FORMAT } from '@scaffbuilder/core';
import { hasMappings, loadProject } from './state/project.ts';
import { useSpecs } from './state/specs.ts';

const SPEC_EXTENSIONS = /\.(ya?ml|json)$/i;

export interface FileReport {
  added: string[];
  ignored: string[];
  error?: string;
}

export async function handleFiles(files: Iterable<File>): Promise<FileReport> {
  const report: FileReport = { added: [], ignored: [] };
  const specs: Array<{ name: string; text: string }> = [];

  for (const file of files) {
    if (!SPEC_EXTENSIONS.test(file.name)) {
      report.ignored.push(file.name);
      continue;
    }
    const text = await file.text();
    if (file.name.toLowerCase().endsWith('.json') && text.includes(`"${PROJECT_FORMAT}"`)) {
      const parsed = parseProject(text);
      if (!parsed.ok) {
        report.error = `${file.name}: ${parsed.error}`;
        continue;
      }
      const hasWork = useSpecs.getState().apis.length > 0 || hasMappings();
      if (hasWork && !window.confirm('Abrir o projeto substitui o projeto atual. Continuar?')) continue;
      loadProject(parsed.project);
      report.added.push(file.name);
      continue;
    }
    specs.push({ name: file.name, text });
  }

  if (specs.length > 0) {
    useSpecs.getState().addSpecs(specs);
    report.added.push(...specs.map((s) => s.name));
  }
  return report;
}
