import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { TargetSeconds } from '../contracts/length';
import type { SpeechChoice } from '../providers/speech';

export const RUNS_DIR = path.resolve(process.cwd(), 'runs');

export type RunState = 'awaiting-approval' | 'approved' | 'running' | 'failed' | 'ready-for-review';

export type Manifest = {
  runId: string;
  createdAt: string;
  updatedAt: string;
  state: RunState;
  source: 'fixture' | 'gemini';
  topic?: string;
  /** Length that was picked. Absent = 60. */
  targetSeconds?: TargetSeconds;
  /** The run this one was revised from. */
  parentRunId?: string;
  /** Voice last used, so later runs keep the same narrator. */
  speech?: SpeechChoice;
  planHash: string;
  stages: Record<string, { status: 'done' | 'failed'; at: string; detail?: string }>;
};

/** JSON with sorted keys, so the same content always gives the same hash. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export const hashOf = (value: unknown) => createHash('sha256').update(canonicalJson(value)).digest('hex');

export function newRunId(): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
  return `${stamp}-${randomBytes(2).toString('hex')}`;
}

export class Run {
  readonly dir: string;
  constructor(readonly id: string) {
    if (!/^[A-Za-z0-9-]+$/.test(id)) throw new Error(`invalid run id "${id}"`);
    this.dir = path.join(RUNS_DIR, id);
  }

  file(...parts: string[]) {
    return path.join(this.dir, ...parts);
  }
  get publicDir() {
    return this.file('public');
  }

  async init() {
    await mkdir(path.join(this.publicDir, 'audio'), { recursive: true });
    await mkdir(this.file('alignment'), { recursive: true });
  }

  /** Copy another run's audio and timings, so unchanged scenes are not voiced again. */
  async copySpeechFrom(source: Run) {
    await cp(source.publicDir, this.publicDir, { recursive: true });
    await cp(source.file('alignment'), this.file('alignment'), { recursive: true });
  }

  exists() {
    return existsSync(this.file('manifest.json'));
  }

  /** Write to a temp file, then rename, so a crash never leaves half a file. */
  async writeJson(name: string, value: unknown) {
    const target = this.file(name);
    const tmp = `${target}.tmp`;
    await writeFile(tmp, JSON.stringify(value, null, 2));
    await rename(tmp, target);
  }

  async readJson<T>(name: string): Promise<T> {
    return JSON.parse(await readFile(this.file(name), 'utf8')) as T;
  }

  async manifest(): Promise<Manifest> {
    return this.readJson<Manifest>('manifest.json');
  }

  async updateManifest(change: (m: Manifest) => void) {
    const m = await this.manifest();
    change(m);
    m.updatedAt = new Date().toISOString();
    await this.writeJson('manifest.json', m);
  }

  async markStage(stage: string, status: 'done' | 'failed', detail?: string) {
    await this.updateManifest((m) => {
      m.stages[stage] = { status, at: new Date().toISOString(), detail };
    });
  }
}
