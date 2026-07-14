# code-mermaid 原理文档

> 本文档详细阐述 code-mermaid (omm) 的设计原理、核心架构、数据模型和工作流程。

---

## 目录

1. [概述](#1-概述)
2. [核心设计哲学](#2-核心设计哲学)
3. [数据模型](#3-数据模型)
4. [文件系统架构](#4-文件系统架构)
5. [CLI 命令体系](#5-cli-命令体系)
6. [AI 扫描引擎](#6-ai-扫描引擎)
7. [Web 查看器](#7-web-查看器)
8. [跨元素引用系统](#8-跨元素引用系统)
9. [Diff 变更追踪](#9-diff-变更追踪)
10. [程序化 API](#10-程序化-api)
11. [AI 工具技能系统](#11-ai-工具技能系统)
12. [云服务](#12-云服务)
13. [技术栈](#13-技术栈)
14. [构建与部署](#14-构建与部署)

---

## 1. 概述

**code-mermaid**（CLI 命令 `omm`）是一个为 **vibe coding**（AI 辅助编程）场景设计的架构文档工具。

### 核心问题

AI 用几十秒写出代码，人类可能需要数小时来理解它。如果不花时间去理解，代码库会变成黑盒——甚至对写代码的人也是如此。

### 解决方案

omm 让 AI 在写代码的同时自动生成并维护 **人类可读的架构文档**，弥合 AI 编码速度与人类理解速度之间的鸿沟。

### 三种使用方式

| 方式 | 描述 | 适用场景 |
|------|------|----------|
| **AI 工具技能** (`/omm-scan`) | 在 Claude Code、Cursor 等 AI 编程工具中直接调用 | 深度交互式分析，可利用工具的完整上下文 |
| **内置 DeepSeek** (`omm scan`) | omm 直接调用 DeepSeek API，无需 AI 编程工具 | 快速扫描、CI/CD、任何终端环境 |
| **程序化 API** | 将 omm 作为库导入 Node.js 项目 | 自定义集成、CI/CD 流水线、Tauri 应用 |

---

## 2. 核心设计哲学

### 2.1 文件即真相

`.omm/` 目录是唯一的真相来源（Single Source of Truth）。所有架构信息以纯文本文件（Markdown + Mermaid + YAML）存储，与 IDE、版本管理、diff 工具完全兼容。

### 2.2 决定性的 CLI

CLI 工具负责所有文件 I/O 操作，确保 `.omm/` 的格式一致性和正确性。AI（Skill 或 DeepSeek）只负责分析生成内容，不直接操作文件系统。

### 2.3 递归分析

架构不是扁平的。每个节点都可以被递归分析——复杂节点展开为嵌套的子元素，拥有自己的子图和文档；简单节点保持为叶子。文件系统的目录嵌套自然反映了架构的层级关系。

### 2.4 分离关注点

每个元素的文档被拆分为 7 个独立字段（每个字段一个文件），而非一个巨大的文档。这使得 AI 可以单独更新某个方面（如只在 `concern.md` 中标注风险），而不会影响其他内容。

---

## 3. 数据模型

### 3.1 术语

| 术语 | 定义 |
|------|------|
| **perspective**（视角） | 顶层的架构分析维度（如 `overall-architecture`、`data-flow`） |
| **element**（元素） | `.omm/` 下任意架构单元 |
| **group**（分组） | 包含子元素的元素，在查看器中渲染为可展开的盒子 |
| **leaf**（叶子） | 没有子元素的元素 |

### 3.2 七字段模型

每个元素可以携带最多 7 个字段：

| 字段 | 文件名 | 用途 |
|------|--------|------|
| `description` | `description.md` | 描述这个元素/图是什么 |
| `diagram` | `diagram.mmd` | Mermaid 图表代码 |
| `constraint` | `constraint.md` | 必须遵守的规则/约束 |
| `concern` | `concern.md` | 风险、技术债务、注意事项 |
| `context` | `context.md` | 为什么这样设计、背景、决策理由 |
| `todo` | `todo.md` | 待办事项、改进计划 |
| `note` | `note.md` | 其他补充说明 |

### 3.3 元数据 (`meta.yaml`)

每个元素自动维护元数据，用于追踪变更历史和层级关系：

```yaml
created: "2026-07-14T12:00:00.000Z"
updated: "2026-07-14T12:30:00.000Z"
update_count: 5
last_field: diagram
kind: perspective           # perspective 或 nested-class
title: "Overall Architecture"
children:                   # 直接子元素的名称列表
  - main-process
  - renderer
parentPath:                 # 父元素路径（根元素无此字段）
  - parent-name
prev_diagram: "graph LR..." # 上一次的 diagram 内容（用于 diff）
```

---

## 4. 文件系统架构

### 4.1 `.omm/` 目录结构

```
.omm/
├── config.yaml                       # 项目配置（版本、语言、DeepSeek 配置）
├── overall-architecture/             # ← perspective（顶层视角）
│   ├── description.md
│   ├── diagram.mmd
│   ├── context.md
│   ├── constraint.md
│   ├── concern.md
│   ├── todo.md
│   ├── note.md
│   ├── meta.yaml
│   ├── main-process/                 # ← 嵌套元素（group）
│   │   ├── description.md
│   │   ├── diagram.mmd
│   │   ├── meta.yaml
│   │   └── auth-service/             # ← 深度嵌套元素
│   │       ├── description.md
│   │       └── meta.yaml
│   └── renderer/                     # ← 另一个嵌套元素
│       ├── description.md
│       └── meta.yaml
├── data-flow/                        # ← 另一个 perspective
│   ├── description.md
│   ├── diagram.mmd
│   └── meta.yaml
└── external-integrations/
    └── ...
```

### 4.2 配置 (`config.yaml`)

```yaml
version: "0.1.0"
language: "English"          # AI 输出语言
theme: "dark"
deepseek:
  apiKey: "sk-xxx"          # 可选，也可用环境变量
  model: "deepseek-chat"
  baseUrl: "https://api.deepseek.com/v1"
```

### 4.3 设计决策：直接嵌套 vs 分离目录

项目最初设计为扁平的 `nodes/` 子目录存放嵌套元素，后改为**直接嵌套**：

```
# 旧设计（已废弃）
.omm/
├── overall-architecture/
│   └── nodes/
│       └── main-process/

# 新设计（当前）
.omm/
├── overall-architecture/
│   └── main-process/        # 直接作为子目录
```

**理由**：文件系统天然表达层级，无需额外抽象层。查看器通过检测目录下是否有子目录来判断一个元素是 group 还是 leaf，而非依赖配置字段。

---

## 5. CLI 命令体系

### 5.1 命令路由

CLI 入口 `src/cli.ts` 采用简单的 `switch-case` 路由。参数解析使用 `process.argv` 直接解析（零依赖），因为命令语法简单、参数少。

```typescript
// 支持两种调用方式
omm <command> [args...]       // 现代风格
omm <class> <field> [content] // 传统 class-field 风格（向后兼容）
```

### 5.2 命令清单

#### 初始化与设置
| 命令 | 功能 |
|------|------|
| `omm init` | 创建 `.omm/` 目录（通常不需要手动调用，skill 会自动处理） |
| `omm setup [platform]` | 将 skill 注册到 AI 编程工具 |
| `omm setup --teardown` | 从所有平台取消注册 |

#### 扫描
| 命令 | 功能 |
|------|------|
| `omm scan` | 使用 DeepSeek 扫描代码库，生成 `.omm/` 文档 |
| `omm scan --model deepseek-reasoner` | 指定模型 |

#### 读写
| 命令 | 功能 |
|------|------|
| `omm read <path> <field>` | 读取字段，输出到 stdout |
| `omm write <path> <field> <text>` | 写入字段 |
| `omm write <path> <field> -` | 从 stdin 多行写入 |
| `omm show <path>` | 显示元素的所有字段 |

#### 查看与导航
| 命令 | 功能 |
|------|------|
| `omm list` | 列出所有 perspective |
| `omm tree <path>` | 显示元素树 |
| `omm view [--port 3000]` | 启动 Web 查看器 |
| `omm status` | 显示所有元素概览 |

#### 分析
| 命令 | 功能 |
|------|------|
| `omm diff <path>` | 比较当前与上一个版本的 diagram |
| `omm refs <path>` | 显示引用该元素的其他元素 |
| `omm refs --reverse <path>` | 显示该元素引用的其他元素 |
| `omm validate [path]` | 验证 diagram 语法和惯例 |

#### 云服务
| 命令 | 功能 |
|------|------|
| `omm login` | 登录 omm.dev |
| `omm link [org/slug]` | 将项目链接到云端 |
| `omm push` | 推送 `.omm/` 到云端 |
| `omm pull` | 从云端拉取 `.omm/` |
| `omm share` | 打印分享 URL |

#### 维护
| 命令 | 功能 |
|------|------|
| `omm update` | 更新 CLI 到最新版本 |
| `omm config <key> [value]` | 读取/设置配置项 |

---

## 6. AI 扫描引擎

### 6.1 两种扫描路径

```
                    ┌─────────────────────┐
                    │    用户触发扫描      │
                    └─────────┬───────────┘
                              │
              ┌───────────────┴───────────────┐
              ▼                               ▼
    ┌──────────────────┐           ┌──────────────────┐
    │   /omm-scan      │           │   omm scan       │
    │   (AI 工具 Skill) │           │   (DeepSeek API) │
    └────────┬─────────┘           └────────┬─────────┘
             │                              │
             ▼                              ▼
     AI Tool 执行:                  CLI 执行:
     1. Glob/Read 探索项目          1. gatherProjectInfo()
     2. AI 分析代码               2. buildSystemPrompt()
     3. 逐个调用 omm CLI 写入        3. chatWithRetry() → DeepSeek
                                    4. parseScanPlan()
                                    5. writeElement() 递归写入
```

### 6.2 DeepSeek 扫描流程 (`omm scan`)

#### Step 1: 收集项目信息

`gatherProjectInfo()` 函数收集：
- `package.json`（或 pyproject.toml、Cargo.toml 等）
- 目录树（2 层深度，最多 80 条）
- 入口文件内容（`src/index.ts`、`src/cli.ts` 等，每个最多 3KB）
- TypeScript 配置（`tsconfig.json`、`tsup.config.ts`）

#### Step 2: 构建系统提示词

`buildSystemPrompt()` 生成详细的 instructions：
- **Perspective 目录**：定义了 12 种标准视角（`overall-architecture` 为必选，其余按需）
- **Diagram 规则**：节点 ID 用 kebab-case、边必须有标签、指定图方向
- **递归规则**：何时将元素标记为 group（有独立内部组件）vs leaf（简单文件/外部系统）
- **输出格式**：严格的 JSON schema 约束

#### Step 3: 调用 DeepSeek API

使用 OpenAI 兼容接口，支持：
- 自定义 base URL（可替换为其他兼容 provider）
- 自动重试（`chatWithRetry`：失败后提高 temperature 再试一次）
- 可配置模型（默认 `deepseek-chat`，支持 `deepseek-reasoner`）

#### Step 4: 解析响应

`parseScanPlan()` 处理 AI 返回：
1. 去除 markdown 代码块标记
2. 提取 JSON 对象
3. 如果 JSON 被截断，自动修复（补全未闭合的括号）
4. 验证必需字段（`name`、`diagram`）

#### Step 5: 写入文件系统

递归遍历 `ScanPlan`，对每个 perspective 和 element：
- 调用 `writeNodeField()` 写入所有字段
- 自动创建目录结构
- 自动更新 `meta.yaml`（时间戳、children 列表、prev_diagram）

### 6.3 视角目录

AI 根据代码库特征自动选择适用的视角：

| 视角 | 触发条件 | 回答的问题 |
|------|----------|-----------|
| `overall-architecture` | **总是** | 系统由哪些部分组成，它们如何关联 |
| `request-lifecycle` | 有服务端/API | 请求如何进入系统并端到端处理 |
| `data-flow` | 有数据处理/数据库 | 数据从哪里来、经过什么转换、最终去向 |
| `dependency-map` | 有复杂模块依赖 | 谁依赖谁、共享了什么 |
| `external-integrations` | 有外部 API/服务 | 系统连接了什么外部系统 |
| `state-transitions` | 有状态管理 | 状态如何流转、什么触发变更 |
| `route-page-map` | 有前端路由 | 页面结构和导航流 |
| `command-surface` | 是 CLI 工具 | 命令层次和分发 |
| `extension-points` | 有插件系统 | 扩展架构和注册机制 |
| `pipeline` | 有 ML/数据流水线 | 阶段拓扑和数据流 |
| `orchestration` | 有事件驱动/队列 | 发布者、订阅者、代理拓扑 |
| `storage` | 有 2 种以上存储 | 存储拓扑（DB、缓存、队列、对象存储） |

---

## 7. Web 查看器

### 7.1 架构

```
omm view --port 3000
       │
       ▼
┌──────────────────────────────────┐
│  HTTP Server (Node.js http)      │
│                                  │
│  GET  /              → viewer.html (单文件 SPA)
│  GET  /api/classes   → 列出所有 perspective
│  GET  /api/class/:name → 获取元素详情
│  GET  /api/class/:name/refs → 获取引用关系
│  GET  /events        → SSE 实时推送
│                                  │
├──────────────────────────────────┤
│  File Watcher (fs.watch)         │
│  检测 .omm/ 变更 → SSE 推送       │
└──────────────────────────────────┘
```

### 7.2 前端技术

- **Mermaid.js** (CDN)：客户端渲染 Mermaid 图表为 SVG
- **marked.js** (CDN)：Markdown 字段渲染
- **Server-Sent Events (SSE)**：文件变更实时推送，无需 WebSocket
- **零构建**：单个 `viewer.html`，所有依赖从 CDN 加载

### 7.3 交互功能

- **侧边栏导航**：所有 perspective 列表，当前选中高亮
- **递归展开**：group 元素可展开查看子元素
- **`@` 引用导航**：图中 `@class-name` 节点可点击跳转
- **Diff 视图**：Before/After 并排比较，新增/删除/修改高亮
- **暗色主题**：默认暗色，Mermaid 主题自动适配

---

## 8. 跨元素引用系统

### 8.1 `@` 约定

在 `diagram.mmd` 中，以 `@` 开头的节点 ID 表示对其他元素的引用：

```mermaid
graph LR
    Client --> @auth-flow[Auth Service]
    Client --> @data-pipeline[Data Pipeline]
    @auth-flow --> DB[(Database)]
```

### 8.2 解析机制

`src/lib/refs.ts` 使用正则 `/@([\w-]+)/g` 提取所有引用：

```typescript
// 获取 auth-flow 引用的元素
getOutgoingRefs('overall-architecture')
// → [{ source_class: 'overall-architecture', target_class: 'auth-flow', ... }]

// 获取引用 auth-flow 的元素
getIncomingRefs('auth-flow')
// → [{ source_class: 'overall-architecture', target_class: 'auth-flow', ... }]

// 构建全量引用图
buildRefGraph()
// → 所有引用关系的数组
```

### 8.3 设计约束

- **文件结构保持扁平**：被引用的元素和引用者在 `.omm/` 下是同级目录，不嵌套
- **N:N 关系**：一个元素可以被多个图引用，也可以引用多个其他元素
- **断开检测**：查看器检测到 `@` 引用指向不存在的元素时显示警告

---

## 9. Diff 变更追踪

### 9.1 工作原理

每次写入 `diagram` 字段时，`store.ts` 自动将旧内容保存到 `meta.yaml` 的 `prev_diagram` 字段：

```typescript
// store.ts writeNodeField() 中的逻辑
if (field === 'diagram') {
  const prev = readNodeField(perspective, nodePath, 'diagram', cwd);
  if (prev !== null) {
    meta.prev_diagram = prev;  // 保存旧版本
    writeNodeMeta(perspective, nodePath, meta, cwd);
  }
}
```

### 9.2 轻量级 Mermaid 解析器

`src/lib/diff.ts` 实现了正则基的 Mermaid 解析器（不依赖 mermaid.js 服务端渲染）：

```typescript
parseMermaid('graph LR\n  A --> B\n  B --> C')
// → { nodes: Set{"A", "B", "C"}, edges: Set{"A --> B", "B --> C"} }
```

支持的语法：
- `graph LR/TD/TB`、`flowchart`
- 节点形状：`[矩形]`、`(圆角)`、`{菱形}`、`((圆))`、`>标签]`
- 箭头类型：`-->`、`--->`、`==>`、`-.->`、`--|label|`
- `subgraph`（跳过，不参与 diff）
- `classDef`、`click`、`style`（跳过）

### 9.3 Diff 算法

```typescript
diffMermaid(before, after)
// → {
//     added_nodes: ["D"],        // 新增节点
//     removed_nodes: [],          // 删除节点
//     added_edges: ["B --> D"],   // 新增边
//     removed_edges: ["B --> E"], // 删除边
//     has_changes: true
//   }
```

基于 Set 运算（集合差），时间复杂度 O(n)。

---

## 10. 程序化 API

### 10.1 导出模块

```typescript
// 文件 I/O
export { initOmm, listPerspectives, listNodes, readNodeField, writeNodeField, showNode, deleteClass } from './lib/store.js';

// 扫描
export { scanProject, parseScanPlan } from './lib/scan.js';

// AI
export { chat, chatWithRetry } from './lib/ai.js';

// 分析
export { diffMermaid, parseMermaid, formatDiff } from './lib/diff.js';
export { extractRefs, getIncomingRefs, getOutgoingRefs, buildRefGraph } from './lib/refs.js';
export { validateDiagram } from './lib/validate.js';
```

### 10.2 设计原则

- **纯库代码不调用 `process.exit()`**：错误通过 throw 抛出
- **不直接写 stderr**：库代码不产生副作用输出
- **可配置 cwd**：所有函数接受可选的 `cwd` 参数，默认 `process.cwd()`
- **类型导出**：完整 TypeScript 类型定义

### 10.3 集成示例

```typescript
// CI/CD 管线
import { scanProject } from 'code-mermaid';
await scanProject({ cwd: process.cwd(), apiKey: process.env.DEEPSEEK_API_KEY });

// 自定义查看器
import { listPerspectives, showNode } from 'code-mermaid';
const data = listPerspectives().map(name => showNode(name, []));
express.get('/api/arch', (_, res) => res.json(data));
```

---

## 11. AI 工具技能系统

### 11.1 技能是什么

Skill 是运行在 AI 编程工具**内部**（非终端）的命令，以 `/` 开头。它们通过调用 CLI 来操作 `.omm/` 文件。

### 11.2 可用技能

| 技能 | 功能 |
|------|------|
| `/omm-scan` | 分析代码库，生成架构文档 |
| `/omm-push` | 登录 + 链接 + 推送到云端（一步完成） |

### 11.3 技能分发机制

1. **打包**：`skills/` 目录随 npm 包一起发布（在 `package.json` 的 `files` 中声明）
2. **注册**：`omm setup` 将 skill 文件复制到各平台的 skill 目录
   - Claude Code：`claude plugin install code-mermaid`
   - Cursor：`~/.cursor/skills/omm-scan/`
   - Codex：`~/.agents/skills/code-mermaid/`
   - OpenClaw：`~/.openclaw/skills/code-mermaid/`
   - Antigravity：`~/.gemini/antigravity/skills/code-mermaid/`

### 11.4 omm-scan 工作流

```
用户: /omm-scan

Skill 执行:
  1. 检查 CLI 是否已安装，否则引导安装
  2. 运行 omm init（如果需要）
  3. 用 Glob/Read 探索项目结构
  4. AI 分析代码，生成架构方案
  5. 逐个调用 omm write <path> <field> - 写入文件
  6. 验证 @引用 一致性
  7. 输出变更摘要
```

### 11.5 集中分析模式

```
用户: /omm-scan auth flow

Skill 执行:
  1. 解析参数，确定分析主题
  2. 深度分析相关代码
  3. 创建/更新目标元素
  4. 自动检测父图，添加 @引用
  5. 输出：auth-flow 已创建，overall-architecture 已更新引用
```

---

## 12. 云服务

### 12.1 架构

```
┌──────────┐   omm push    ┌──────────────┐   浏览器访问
│  omm CLI │ ────────────→ │ Vercel API   │ ←────────────
│ (本地)   │ ←──────────── │ (Next.js)    │   共享 URL
└──────────┘   omm pull    └──────┬───────┘
                                  │
                        ┌─────────┴─────────┐
                        ▼                   ▼
                 ┌──────────┐      ┌──────────────┐
                 │ Supabase │      │ Supabase     │
                 │   DB     │      │  Storage     │
                 │ (PG)     │      │ (.omm files) │
                 └──────────┘      └──────────────┘
```

### 12.2 数据模型

- **用户**：通过 GitHub OAuth 认证
- **项目**：每个项目有唯一的 slug（URL 标识）
- **API Token**：CLI 认证使用（SHA-256 哈希存储）
- **Push 历史**：追踪每次推送的 commit、class 数量等

### 12.3 商业模式

| 层级 | 限制 | 价格 |
|------|------|------|
| **Free** | 1 个项目 | 免费 |
| **Pro** | 无限项目 | $9/月 |

---

## 13. 技术栈

| 领域 | 选择 | 理由 |
|------|------|------|
| **语言** | TypeScript | 类型安全，IDE 支持好 |
| **运行时** | Node.js ≥ 18 | 原生 `fetch` 支持，无需额外依赖 |
| **构建** | tsup | 基于 esbuild，零配置，快速 |
| **CLI 参数解析** | `process.argv` 直接解析 | 命令语法简单（<30 个命令），避免额外依赖 |
| **YAML** | `yaml` npm | config.yaml 和 meta.yaml 的读写 |
| **HTTP 服务器** | Node.js `http` 标准库 | 零依赖，仅需处理少量 API 路由 |
| **Mermaid 渲染** | mermaid.js CDN | 客户端渲染，服务端零依赖 |
| **Markdown 渲染** | marked.js CDN | 客户端渲染 |
| **测试** | vitest | 与 tsup 共用 esbuild，配置最少 |

### 依赖最小化原则

整个项目只有 **1 个运行时依赖**（`yaml`），其余全靠 Node.js 标准库和浏览器 CDN。这带来：
- 极快的安装速度（`npm install` 几乎瞬时完成）
- 无安全漏洞审计负担
- 极小的 `node_modules` 体积

---

## 14. 构建与部署

### 14.1 构建配置

```typescript
// tsup.config.ts
export default defineConfig({
  entry: {
    cli: 'src/cli.ts',       // CLI 入口（带 shebang）
    index: 'src/index.ts',   // 库入口
  },
  format: ['esm'],
  dts: true,
  clean: true,
  banner: { js: '#!/usr/bin/env node' },
  onSuccess: 'cp src/server/viewer.html dist/',
})
```

### 14.2 发布产物

```
dist/
├── cli.js          # CLI 入口 (#!/usr/bin/env node)
├── index.js        # 库 API
├── index.d.ts      # 类型定义
└── viewer.html     # Web 查看器（单文件）
```

### 14.3 npm 包配置

```json
{
  "bin": { "omm": "dist/cli.js" },
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "files": ["dist/", "skills/", ".claude-plugin/", "LICENSE"]
}
```

### 14.4 部署方式

| 方式 | 命令 | 用途 |
|------|------|------|
| 全局安装 | `npm install -g code-mermaid` | 日常使用 |
| npx 运行 | `npx code-mermaid init` | 快速体验 |
| 项目依赖 | `npm install -D code-mermaid` | CI/CD 集成 |

---

## 附录 A：数据流全貌

```
                         用户/CI
                            │
              ┌─────────────┼─────────────┐
              ▼             ▼             ▼
         /omm-scan     omm scan     Programmatic API
         (AI Tool)     (DeepSeek)   (import { scanProject })
              │             │             │
              └─────────────┼─────────────┘
                            │
                            ▼
                    ┌───────────────┐
                    │   AI 分析层    │
                    │ scanProject() │
                    │ chatWithRetry │
                    └───────┬───────┘
                            │
                            ▼
                    ┌───────────────┐
                    │  Write Layer  │
                    │ writeNodeField│
                    │ updateMeta    │
                    │ prev_diagram  │
                    └───────┬───────┘
                            │
                            ▼
                    ┌───────────────┐
                    │   .omm/       │
                    │ 文件系统       │
                    │ (真相来源)     │
                    └───────┬───────┘
                            │
              ┌─────────────┼─────────────┐
              ▼             ▼             ▼
         omm view      omm push      Git commit
         (Web查看器)    (Cloud)       (版本管理)
              │             │
              ▼             ▼
         浏览器访问     omm.dev/p/slug
```

## 附录 B：关键文件索引

```
src/
├── cli.ts                 # CLI 入口，命令路由
├── index.ts               # 库公共 API 导出
├── types.ts               # 核心类型定义 + 7 字段常量
├── commands/
│   ├── scan.ts            # omm scan（DeepSeek 扫描）
│   ├── setup.ts           # omm setup（平台注册）
│   ├── view.ts            # omm view（启动 Web 查看器）
│   ├── class-field.ts     # omm <class> <field>（legacy）
│   ├── read-write.ts      # omm read/write
│   ├── tree.ts            # omm tree
│   ├── config.ts          # omm config
│   ├── validate.ts        # omm validate
│   ├── diff.ts            # omm diff
│   ├── refs.ts            # omm refs
│   ├── update.ts          # omm update
│   ├── login/logout/push/pull/link/share.ts  # 云服务命令
│   └── org.ts             # omm org
├── lib/
│   ├── store.ts           # .omm/ 文件 I/O 核心（最关键的模块）
│   ├── scan.ts            # DeepSeek 扫描引擎
│   ├── ai.ts              # DeepSeek API 客户端
│   ├── diff.ts            # Mermaid 解析 + Diff
│   ├── refs.ts            # @引用 解析 + 引用图
│   ├── validate.ts        # Diagram 验证
│   ├── meta.ts            # meta.yaml 管理
│   └── platforms/         # 各 AI 工具平台适配
│       ├── claude.ts
│       ├── cursor.ts
│       ├── codex.ts
│       ├── openclaw.ts
│       └── antigravity.ts
├── server/
│   ├── index.ts           # HTTP 服务器
│   ├── api.ts             # REST API
│   ├── watcher.ts         # fs.watch + SSE
│   └── viewer.html        # Web 查看器 UI
└── __tests__/             # 测试文件
```
