// Downloads the Open Finance Brasil specs listed in manifest.json, pinned to a commit,
// and checks the sha256 of each file. The YAMLs are not committed (docs/decisions.md, D27).
//
// Usage: pnpm fixtures
// Files that already exist with the right hash are not downloaded again.

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

interface ManifestEntry {
  file: string;
  upstream: string;
  sha256: string;
  bytes: number;
}

interface Manifest {
  source: string;
  commit: string;
  specs: ManifestEntry[];
}

const RAW_BASE = 'https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo';
const CONCURRENCY = 6;

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fixturesDir = join(root, 'fixtures/openapi/open-finance-brasil');

function sha256(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

async function readIfExists(path: string): Promise<Uint8Array | undefined> {
  try {
    return await readFile(path);
  } catch {
    return undefined;
  }
}

async function fetchEntry(manifest: Manifest, entry: ManifestEntry): Promise<'kept' | 'downloaded'> {
  const target = join(fixturesDir, entry.file);
  const existing = await readIfExists(target);
  if (existing && sha256(existing) === entry.sha256) return 'kept';

  const url = `${RAW_BASE}/${manifest.commit}/${entry.upstream.split('/').map(encodeURIComponent).join('/')}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${entry.file}: HTTP ${response.status} at ${url}`);
  const data = new Uint8Array(await response.arrayBuffer());
  const actual = sha256(data);
  if (actual !== entry.sha256) {
    throw new Error(`${entry.file}: expected sha256 ${entry.sha256}, got ${actual}`);
  }
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, data);
  return 'downloaded';
}

async function main(): Promise<void> {
  const manifest = JSON.parse(await readFile(join(fixturesDir, 'manifest.json'), 'utf8')) as Manifest;
  const queue = [...manifest.specs];
  let kept = 0;
  let downloaded = 0;
  const failures: string[] = [];

  async function worker(): Promise<void> {
    for (let entry = queue.shift(); entry; entry = queue.shift()) {
      try {
        const result = await fetchEntry(manifest, entry);
        if (result === 'kept') kept++;
        else downloaded++;
      } catch (error) {
        failures.push(error instanceof Error ? error.message : String(error));
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  console.log(`Open Finance specs (commit ${manifest.commit.slice(0, 7)}): ${downloaded} downloaded, ${kept} already up to date.`);
  if (failures.length > 0) {
    for (const failure of failures) console.error(`  failed: ${failure}`);
    process.exitCode = 1;
  }
}

await main();
