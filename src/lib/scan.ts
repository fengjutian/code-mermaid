/**
 * Core scan logic — call DeepSeek to analyze a codebase and return a ScanPlan.
 * Pure library: no process.exit, no process.stderr.write, no config file reading.
 */

import fs from 'node:fs';
import path from 'node:path';
import { chatWithRetry } from './ai.js';
import type { ChatMessage } from './ai.js';
import { ensureOmmForWrite, writeNodeField } from './store.js';
import type { Field } from '../types.js';

// ── types ──────────────────────────────────────────────────────────

export interface ElementPlan {
  name: string;
  description: string;
  isGroup: boolean;
  diagram?: string;
  context?: string;
  constraint?: string;
  concern?: string;
  todo?: string;
  note?: string;
  elements?: ElementPlan[];
}

export interface PerspectivePlan {
  name: string;
  description: string;
  diagram: string;
  context?: string;
  constraint?: string;
  concern?: string;
  todo?: string;
  note?: string;
  elements: ElementPlan[];
}

export interface ScanPlan {
  perspectives: PerspectivePlan[];
}

export interface ScanOptions {
  /** Working directory for the project to scan. */
  cwd: string;
  /** DeepSeek API key. */
  apiKey: string;
  /** Content language for descriptions (default "English"). */
  language?: string;
  /** Model override. */
  model?: string;
  /** Base URL override. */
  baseUrl?: string;
  /** Max tokens for the API call (default 8192). */
  maxTokens?: number;
  /** Optional progress callback. */
  onProgress?: (message: string) => void;
}

export interface ScanResult {
  plan: ScanPlan;
  totalElements: number;
}

// ── project info gathering ────────────────────────────────────────

const MAX_DIR_ENTRIES = 80;
const MAX_FILE_SIZE = 8000;

function gatherProjectInfo(cwd: string): string {
  const parts: string[] = [];

  // package.json or equivalent
  for (const f of ['package.json', 'pyproject.toml', 'Cargo.toml', 'go.mod', 'Gemfile']) {
    const p = path.join(cwd, f);
    if (fs.existsSync(p)) {
      const content = fs.readFileSync(p, 'utf-8');
      parts.push(`=== ${f} ===\n${content.slice(0, MAX_FILE_SIZE)}`);
      break;
    }
  }

  // directory tree (2 levels deep)
  parts.push('=== directory tree ===');
  parts.push(formatTree(cwd, 2));

  // key entry-point files (first 3KB each)
  const entryCandidates = [
    'src/index.ts', 'src/index.js', 'src/main.ts', 'src/main.js',
    'src/cli.ts', 'src/cli.js', 'src/app.ts', 'src/app.js',
    'app/main.py', 'main.py', 'src/main.go', 'src/lib.rs',
  ];
  for (const f of entryCandidates) {
    const p = path.join(cwd, f);
    if (fs.existsSync(p)) {
      parts.push(`=== ${f} ===\n${fs.readFileSync(p, 'utf-8').slice(0, 3000)}`);
    }
  }

  // tsconfig / similar
  for (const f of ['tsconfig.json', 'tsup.config.ts']) {
    const p = path.join(cwd, f);
    if (fs.existsSync(p)) {
      parts.push(`=== ${f} ===\n${fs.readFileSync(p, 'utf-8').slice(0, 2000)}`);
    }
  }

  return parts.join('\n\n');
}

function formatTree(cwd: string, maxDepth: number): string {
  const lines: string[] = [];
  function walk(dir: string, prefix: string, depth: number): void {
    if (depth > maxDepth) return;
    if (lines.length > MAX_DIR_ENTRIES) return;

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    entries = entries.filter(
      e => !e.name.startsWith('.') && e.name !== 'node_modules',
    );

    const dirs = entries.filter(e => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name));
    const files = entries.filter(e => e.isFile()).sort((a, b) => a.name.localeCompare(b.name));

    for (let i = 0; i < dirs.length; i++) {
      const isLast = i === dirs.length - 1 && files.length === 0;
      lines.push(`${prefix}${isLast ? '└── ' : '├── '}${dirs[i].name}/`);
      if (lines.length > MAX_DIR_ENTRIES) return;
      walk(path.join(dir, dirs[i].name), prefix + (isLast ? '    ' : '│   '), depth + 1);
    }
    for (let i = 0; i < files.length; i++) {
      const isLast = i === files.length - 1;
      lines.push(`${prefix}${isLast ? '└── ' : '├── '}${files[i].name}`);
    }
  }
  walk(cwd, '', 0);
  return lines.join('\n');
}

// ── system prompt ──────────────────────────────────────────────────

function buildSystemPrompt(language: string): string {
  return `You are an architecture analyzer for "oh-my-mermaid" (omm). Analyze the given codebase and produce architecture documentation as structured JSON.

## Perspective Catalog

| Perspective | When to create | What it answers |
| --- | --- | --- |
| overall-architecture | Always | What exists and how pieces relate |
| request-lifecycle | Any server/API | How a request enters and gets handled end-to-end |
| data-flow | Any data processing, DB usage | Where data comes from, transforms, and lands |
| dependency-map | Complex module graph | What depends on what, what's shared |
| external-integrations | External APIs/services | What the system connects to and why |
| state-transitions | Stateful features | How state changes and what triggers it |
| route-page-map | Frontend with routing | Page structure and navigation flow |
| command-surface | CLI tools | Command hierarchy and dispatch |
| extension-points | Plugin/extension systems | Extension architecture and registry |
| pipeline | ML/data pipelines | Stage topology and data flow |
| orchestration | Event-driven/queue systems | Publisher, subscriber, broker topology |
| storage | 2+ storage systems | Storage topology (DB, cache, queue, object store) |

Only include perspectives that actually apply to this codebase. Always include overall-architecture.

## Diagram Rules

- Element IDs must be kebab-case matching the element's directory name: main-process, data-store.
- Labels use TWO lines separated by \\n: "Name\\npath/to/files"
- Every edge MUST have a labeled arrow: A -->|"why this connection exists"| B
- Use "graph LR" for most diagrams, "graph TD" for hierarchies.
- Optional classDef for visual distinction:
  - external: #585b70 (third-party services outside codebase)
  - concern: #f38ba8 (known risk or bottleneck)
  - entry: #89b4fa (entry points like HTTP handler, CLI, queue consumer)
  - store: #a6e3a1 (persistent storage like DB, cache, file system)

## Recursion Rules

- Every element in a diagram MUST have a description field.
- If an element has distinct internal components (multiple files/subdirectories with different concerns) → isGroup: true, and provide a diagram + elements array.
- If an element is a single file, trivial wrapper, or external system → isGroup: false.
- Do NOT create circular references. A child must never reference its parent.

## Output Format

Respond with ONLY a valid JSON object (no markdown fences, no explanation before or after):

{
  "perspectives": [
    {
      "name": "overall-architecture",
      "description": "what this perspective covers",
      "diagram": "graph LR\\n    node-id[\\"Label\\npath\\"] -->|\\"reason\\"| other-id[\\"Label\\npath\\"]",
      "context": "broader context if any",
      "constraint": "architectural constraints",
      "concern": "known concerns or risks",
      "todo": "improvement ideas",
      "note": "any other notes",
      "elements": [
        {
          "name": "element-id",
          "description": "what this element does and which files/dirs it covers",
          "isGroup": true,
          "diagram": "graph LR\\n    ...",
          "context": "...",
          "constraint": "...",
          "concern": "...",
          "todo": "...",
          "note": "...",
          "elements": [
            {
              "name": "sub-element-id",
              "description": "...",
              "isGroup": false
            }
          ]
        }
      ]
    }
  ]
}

Omit optional string fields (context, constraint, concern, todo, note) when empty — use null or omit entirely.
Write ALL text content in ${language}. Element IDs and diagram node IDs are always English kebab-case.`;
}

// ── response parsing ───────────────────────────────────────────────

function extractJson(raw: string): string {
  let text = raw.trim();
  text = text.replace(/^```(?:json)?\s*\n?/i, '');
  text = text.replace(/\n?```\s*$/i, '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start !== -1 && end > start) {
    return text.slice(start, end + 1);
  }
  return text;
}

function repairTruncatedJson(json: string): string {
  let repaired = json;
  let braces = 0;
  let brackets = 0;
  const stripped = repaired.replace(/"([^"\\]|\\.)*"/g, '""');
  for (const ch of stripped) {
    if (ch === '{') braces++;
    if (ch === '}') braces--;
    if (ch === '[') brackets++;
    if (ch === ']') brackets--;
  }
  while (brackets > 0) { repaired += ']'; brackets--; }
  while (braces > 0) { repaired += '}'; braces--; }
  return repaired;
}

export function parseScanPlan(raw: string): ScanPlan {
  const json = extractJson(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    try {
      const repaired = repairTruncatedJson(json);
      parsed = JSON.parse(repaired);
    } catch {
      throw new Error(
        `Failed to parse DeepSeek response as JSON.\nRaw (first 1000 chars):\n${raw.slice(0, 1000)}`,
      );
    }
  }

  const plan = parsed as ScanPlan;
  if (!plan.perspectives || !Array.isArray(plan.perspectives)) {
    throw new Error('Response missing "perspectives" array.');
  }
  for (const p of plan.perspectives) {
    if (!p.name || !p.diagram) {
      throw new Error(`Perspective missing required fields (name, diagram): ${JSON.stringify(p).slice(0, 200)}`);
    }
  }
  return plan;
}

// ── write helpers ──────────────────────────────────────────────────

function writeElement(
  perspective: string,
  nodePath: string[],
  el: ElementPlan,
): void {
  const fields: [Field, string | undefined][] = [
    ['description', el.description],
    ['context', el.context],
    ['constraint', el.constraint],
    ['concern', el.concern],
    ['todo', el.todo],
    ['note', el.note],
  ];
  for (const [field, value] of fields) {
    if (value && value.trim()) {
      writeNodeField(perspective, nodePath, field, value);
    }
  }
  if (el.isGroup && el.diagram) {
    writeNodeField(perspective, nodePath, 'diagram', el.diagram);
  }
  if (el.elements) {
    for (const child of el.elements) {
      writeElement(perspective, [...nodePath, child.name], child);
    }
  }
}

function countElements(el: ElementPlan): number {
  let n = 1;
  if (el.elements) {
    for (const child of el.elements) n += countElements(child);
  }
  return n;
}

// ── main logic ─────────────────────────────────────────────────────

/**
 * Scan a project directory with DeepSeek and write .omm/ docs.
 *
 * @returns The parsed ScanPlan and element count.
 *
 * @example
 * ```ts
 * import { scanProject } from 'oh-my-mermaid';
 * const result = await scanProject({
 *   cwd: '/path/to/project',
 *   apiKey: 'sk-xxx',
 *   language: 'English',
 *   onProgress: (msg) => console.log(msg),
 * });
 * console.log(`Created ${result.totalElements} elements`);
 * ```
 */
export async function scanProject(options: ScanOptions): Promise<ScanResult> {
  const { cwd, apiKey, language = 'English', model, baseUrl, maxTokens = 8192, onProgress } = options;

  onProgress?.('Gathering project info…');
  const projectInfo = gatherProjectInfo(cwd);

  onProgress?.(`Analyzing with DeepSeek${model ? ` (${model})` : ''}…`);
  const systemPrompt = buildSystemPrompt(language);

  const response = await chatWithRetry(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: projectInfo },
    ],
    { apiKey, model, baseUrl, temperature: 0.3, maxTokens },
  );

  onProgress?.('Parsing response…');
  const plan = parseScanPlan(response);

  ensureOmmForWrite(cwd);

  let totalElements = 0;
  for (const perspective of plan.perspectives) {
    onProgress?.(`  Writing ${perspective.name}…`);

    writeNodeField(perspective.name, [], 'description', perspective.description);
    writeNodeField(perspective.name, [], 'diagram', perspective.diagram);

    for (const [field, value] of [
      ['context', perspective.context],
      ['constraint', perspective.constraint],
      ['concern', perspective.concern],
      ['todo', perspective.todo],
      ['note', perspective.note],
    ] as [Field, string | undefined][]) {
      if (value && value.trim()) {
        writeNodeField(perspective.name, [], field, value);
      }
    }

    for (const el of perspective.elements) {
      writeElement(perspective.name, [el.name], el);
      totalElements += countElements(el);
    }
    totalElements += 1;
  }

  return { plan, totalElements };
}
