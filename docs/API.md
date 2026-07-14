# code-mermaid API Reference

`code-mermaid` is both a CLI tool and a **programmatic library**. Import it to scan codebases with DeepSeek, read/write `.omm/` architecture docs, or build your own viewer.

```bash
npm install code-mermaid
```

```ts
import { scanProject, readNodeField, writeNodeField, validateDiagram } from 'code-mermaid';
```

---

## Quick example

```ts
import { scanProject } from 'code-mermaid';

const result = await scanProject({
  cwd: '/path/to/project',
  apiKey: process.env.DEEPSEEK_API_KEY!,
  language: 'English',
  onProgress: (msg) => console.log(msg),
});

console.log(`Created ${result.totalElements} elements across ${result.plan.perspectives.length} perspectives`);
// → "Created 23 elements across 3 perspectives"
```

---

## Module: Scan (`scanProject`, `parseScanPlan`)

Scan a project directory with DeepSeek and generate `.omm/` documentation.

### `scanProject(options: ScanOptions): Promise<ScanResult>`

The main entry point. Gathers project structure, sends it to DeepSeek, parses the response, and writes everything to `.omm/`.

```ts
interface ScanOptions {
  cwd: string;                        // project root directory (required)
  apiKey: string;                     // DeepSeek API key (required)
  language?: string;                  // content language, default "English"
  model?: string;                     // model override, default "deepseek-chat"
  baseUrl?: string;                   // API base URL override
  maxTokens?: number;                 // default 8192
  onProgress?: (message: string) => void;  // called with status messages
}

interface ScanResult {
  plan: ScanPlan;
  totalElements: number;
}
```

```ts
// Basic usage
const { plan, totalElements } = await scanProject({
  cwd: './my-project',
  apiKey: 'sk-xxx',
});

// With progress reporting
await scanProject({
  cwd: './my-project',
  apiKey: 'sk-xxx',
  onProgress: (msg) => updateUI(msg),
});
```

### `parseScanPlan(raw: string): ScanPlan`

Parse a raw DeepSeek response string into a `ScanPlan`. Handles markdown fences and truncated JSON. Useful if you call the DeepSeek API yourself.

```ts
const raw = await callDeepSeekSomehow(projectInfo);
const plan = parseScanPlan(raw);
// → { perspectives: [{ name: "overall-architecture", ... }] }
```

### `ScanPlan` and related types

```ts
interface ScanPlan {
  perspectives: PerspectivePlan[];
}

interface PerspectivePlan {
  name: string;              // e.g. "overall-architecture"
  description: string;
  diagram: string;           // Mermaid graph definition
  context?: string;
  constraint?: string;
  concern?: string;
  todo?: string;
  note?: string;
  elements: ElementPlan[];   // recursive children
}

interface ElementPlan {
  name: string;              // kebab-case, e.g. "main-process"
  description: string;
  isGroup: boolean;          // true → has nested elements + diagram
  diagram?: string;          // present only when isGroup
  context?: string;
  constraint?: string;
  concern?: string;
  todo?: string;
  note?: string;
  elements?: ElementPlan[];  // recursive, only when isGroup
}
```

---

## Module: DeepSeek Client (`chat`, `chatWithRetry`)

Low-level OpenAI-compatible chat completion. Useful for custom AI interactions beyond scanning.

### `chat(messages: ChatMessage[], options?: ChatOptions): Promise<string>`

```ts
interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface ChatOptions {
  model?: string;          // default "deepseek-chat"
  temperature?: number;    // default 0.3
  maxTokens?: number;      // default 8192
  apiKey?: string;         // falls back to DEEPSEEK_API_KEY env var
  baseUrl?: string;        // default "https://api.deepseek.com/v1"
}
```

```ts
import { chat } from 'code-mermaid';

const answer = await chat([
  { role: 'system', content: 'You are a code reviewer.' },
  { role: 'user', content: 'Review this PR diff...' },
], { temperature: 0.3 });
```

### `chatWithRetry(messages, options?): Promise<string>`

Same as `chat()` but retries once on failure with a slightly higher temperature.

---

## Module: Store — Read/Write `.omm/` Files

All functions auto-resolve paths under `.omm/`. The `cwd` parameter defaults to `process.cwd()`.

### File system layout

```
.omm/
├── overall-architecture/          ← perspective (nodePath = [])
│   ├── description.md
│   ├── diagram.mmd
│   ├── context.md / constraint.md / concern.md / todo.md / note.md
│   ├── main-process/              ← nested element (nodePath = ["main-process"])
│   │   ├── description.md
│   │   ├── diagram.mmd
│   │   └── auth-service/          ← deeper (nodePath = ["main-process","auth-service"])
│   │       └── ...
│   └── renderer/
│       └── ...
├── data-flow/
└── external-integrations/
```

### Reading

```ts
// Read a perspective-level field
const desc = readNodeField('overall-architecture', [], 'description');

// Read a nested element field
const diagram = readNodeField('overall-architecture', ['main-process'], 'diagram');

// Read meta (timestamps, update count, children list)
const meta = readNodeMeta('overall-architecture', ['main-process']);

// Show all fields at once
const data = showNode('overall-architecture', ['main-process']);
// → { name, description, diagram, context, constraint, concern, todo, note, meta }
```

### Writing

```ts
writeNodeField('overall-architecture', [], 'description', 'High-level architecture');
writeNodeField('overall-architecture', ['main-process'], 'diagram', 'graph LR\n  ...');
```

`writeNodeField` auto-creates `.omm/` and parent directories, updates meta timestamps, and maintains the parent's `children` list.

### Listing

```ts
import { listPerspectives, listNodes } from 'code-mermaid';

const perspectives = listPerspectives();           // ["overall-architecture", "data-flow"]
const children = listNodes('overall-architecture'); // ["main-process", "renderer"]
const deeper = listNodes('overall-architecture', ['main-process']);
```

### Lifecycle

```ts
import { initOmm, ensureOmmForRead, ensureOmmForWrite, deleteClass } from 'code-mermaid';

initOmm();                                   // create .omm/ if missing
ensureOmmForRead();                          // returns false if .omm/ missing
ensureOmmForWrite();                         // auto-creates .omm/
deleteClass('some-perspective');             // remove an element + children
```

### Fields

```ts
import { VALID_FIELDS, FIELD_FILES } from 'code-mermaid';
// VALID_FIELDS = ['description', 'diagram', 'constraint', 'concern', 'context', 'todo', 'note']
// FIELD_FILES = { description: 'description.md', diagram: 'diagram.mmd', ... }
```

---

## Module: Diff

Compare two Mermaid diagrams.

```ts
import { diffMermaid, parseMermaid, formatDiff } from 'code-mermaid';

const before = readNodeField('overall-architecture', [], 'diagram');
const after = 'graph LR\n  A -->|new edge| B';

const diff = diffMermaid(before, after);
// → { added_nodes: ["B"], removed_nodes: [], added_edges: [...], removed_edges: [], has_changes: true }

console.log(formatDiff(diff));
```

### `parseMermaid(text: string): MermaidElement`

Extract node IDs and edges from raw Mermaid text.

```ts
const elements = parseMermaid('graph LR\n  A["A"] -->|reason| B');
// → { nodes: Set{"A","B"}, edges: Set{"A->B"} }
```

---

## Module: Validate

Check Mermaid diagrams for syntax and convention issues.

```ts
import { validateDiagram, VALID_CLASSDEF_NAMES, CLASSDEF_PALETTE } from 'code-mermaid';

const result = validateDiagram('graph LR\n  A --> B');
if (!result.valid) {
  for (const issue of result.issues) {
    console.log(`${issue.level}: ${issue.message}`);
  }
}
```

---

## Module: Refs

Cross-reference analysis between elements.

```ts
import { extractRefs, getIncomingRefs, getOutgoingRefs, buildRefGraph } from 'code-mermaid';

const refs = extractRefs('classDef some-class');        // → ["some-class"]
const outgoing = getOutgoingRefs('overall-architecture'); // elements this references
const incoming = getIncomingRefs('main-process');          // elements referencing main-process
const graph = buildRefGraph();                             // full reference graph
```

---

## Key types

```ts
import type {
  Field, ClassMeta, ClassData, OmmConfig, DeepSeekConfig,
  DiffResult, RefEntry, ValidationIssue, ValidationResult, NodeKind,
  ScanPlan, PerspectivePlan, ElementPlan, ScanOptions, ScanResult,
  ChatMessage, ChatOptions,
} from 'code-mermaid';
```

| Type | Description |
|---|---|
| `Field` | `"description" \| "diagram" \| "constraint" \| "concern" \| "context" \| "todo" \| "note"` |
| `ClassMeta` | `{ created, updated, update_count, last_field, children, ... }` |
| `ClassData` | All fields + meta for one element |
| `OmmConfig` | `.omm/config.yaml` shape (`{ version, language?, deepseek? }`) |
| `DeepSeekConfig` | `{ apiKey?, model?, baseUrl? }` |
| `DiffResult` | `{ added_nodes, removed_nodes, added_edges, removed_edges, has_changes }` |
| `RefEntry` | `{ source_class, target_class, node_id, node_label? }` |
| `ValidationResult` | `{ valid: boolean, issues: ValidationIssue[] }` |
| `ScanPlan` | `{ perspectives: PerspectivePlan[] }` |
| `ScanResult` | `{ plan: ScanPlan, totalElements: number }` |

---

## Integration recipes

### Tauri app

```ts
// In your Tauri command handler (Node.js sidecar or bundled Node)
import { scanProject, listPerspectives, readNodeField, showNode } from 'code-mermaid';

// Scan on user action
async function handleScan(projectPath: string, apiKey: string) {
  const result = await scanProject({
    cwd: projectPath,
    apiKey,
    onProgress: (msg) => console.log('[scan]', msg),
  });
  return {
    perspectives: result.plan.perspectives.map(p => p.name),
    totalElements: result.totalElements,
  };
}

// Read for viewer rendering
function getPerspectiveTree() {
  const perspectives = listPerspectives();
  return perspectives.map(name => showNode(name, []));
}

function getElementDiagram(perspective: string, nodePath: string[]) {
  return readNodeField(perspective, nodePath, 'diagram');
}
```

### CI/CD pipeline

```ts
// .github/scripts/check-architecture.js
import { scanProject, validateDiagram, readNodeField, listPerspectives } from 'code-mermaid';

const cwd = process.cwd();

// Scan on every push to main
if (process.env.CI) {
  await scanProject({ cwd, apiKey: process.env.DEEPSEEK_API_KEY });
}

// Validate all diagrams
for (const p of listPerspectives()) {
  const diagram = readNodeField(p, [], 'diagram');
  if (diagram) {
    const result = validateDiagram(diagram);
    if (!result.valid) {
      console.error(`Issues in ${p}:`, result.issues);
      process.exit(1);
    }
  }
}
```

### Custom viewer (Express)

```ts
import express from 'express';
import { listPerspectives, listNodes, readNodeField, showNode } from 'code-mermaid';

const app = express();

app.get('/api/perspectives', (_req, res) => {
  res.json(listPerspectives().map(name => showNode(name, [])));
});

app.get('/api/nodes/:perspective/*', (req, res) => {
  const nodePath = req.params[0]?.split('/').filter(Boolean) ?? [];
  const data = showNode(req.params.perspective, nodePath);
  res.json(data ?? { error: 'not found' });
});

app.get('/api/children/:perspective/*', (req, res) => {
  const nodePath = req.params[0]?.split('/').filter(Boolean) ?? [];
  res.json(listNodes(req.params.perspective, nodePath));
});
```

### Direct DeepSeek call with custom parsing

```ts
import { chat, parseScanPlan, writeNodeField, ensureOmmForWrite } from 'code-mermaid';

const systemPrompt = 'You are an architecture analyzer. Output ONLY valid JSON: {...}';
const userPrompt = '...project info...';

const raw = await chat([
  { role: 'system', content: systemPrompt },
  { role: 'user', content: userPrompt },
], { maxTokens: 16384 });

const plan = parseScanPlan(raw);

// Write manually (if you don't want auto-write)
ensureOmmForWrite();
for (const p of plan.perspectives) {
  writeNodeField(p.name, [], 'description', p.description);
  writeNodeField(p.name, [], 'diagram', p.diagram);
}
```

---

## Error handling

All functions throw on failure (no `process.exit()` in library code). Wrap calls in try/catch:

```ts
try {
  await scanProject({ cwd, apiKey });
} catch (err) {
  // err.message will contain a descriptive error
  console.error('Scan failed:', err.message);
}
```

Common errors:

| Error | Cause |
|---|---|
| `DeepSeek API key not found` | No `apiKey` provided and `DEEPSEEK_API_KEY` not set |
| `DeepSeek API error 401` | Invalid API key |
| `DeepSeek API error 429` | Rate limited — wait and retry |
| `Failed to parse DeepSeek response as JSON` | Model returned non-JSON output or severely truncated response |
| `Response missing "perspectives" array` | Model returned valid JSON but wrong structure |
| `Perspective missing required fields` | Model returned incomplete perspective data |

---

## Requirements

- Node.js >= 18 (uses native `fetch`)
- DeepSeek API key for `scanProject()` and `chat()` ([get one](https://platform.deepseek.com/api_keys))
