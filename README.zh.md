[English](./README.md) | [Türkçe](./README.tr.md) | [한국어](./README.ko.md) | [日本語](./README.ja.md) | [中文](./README.zh.md)

> 本文档翻译自英文 README。部分表述可能不够自然。

<p align="center">
  <img src="./docs/logo.jpg" alt="omm logo" width="80"/>
</p>

<h1 align="center">code-mermaid</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/code-mermaid"><img src="https://img.shields.io/npm/v/code-mermaid" alt="npm version"/></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="License: MIT"/></a>
</p>

<p align="center">
  AI 几秒钟就能写出代码。人类理解它需要几个小时。<br/>
  跳过理解，代码库就变成了黑盒 — 即使对你自己而言。<br/><br/>
  <strong>omm 弥合了这个差距 — 由 AI 生成的、为人类准备的架构文档。</strong>
</p>

---

## 快速开始

### 使用 AI 编程工具

```bash
npm install -g code-mermaid && omm setup
```

打开你的 AI 编码工具，使用 `/omm-scan` 技能：

```
/omm-scan
```

### 使用 DeepSeek（内置 AI）

```bash
npm install -g code-mermaid
export DEEPSEEK_API_KEY=sk-xxx       # macOS / Linux
# Windows PowerShell:
# $env:DEEPSEEK_API_KEY = "sk-xxx"
omm scan
```

就这样。查看结果：

```bash
omm view
```

## 示例

> omm 扫描了自己。这是它发现的结果。

<table><tr>
<td width="50%"><img src="./docs/screenshot.png" alt="omm viewer"/></td>
<td width="50%"><img src="./docs/demo.gif" alt="omm scan demo"/></td>
</tr></table>

## 工作原理

生成架构文档的**两种方式**：

| 方式 | 说明 | 适用场景 |
| --- | --- | --- |
| AI 工具技能 (`/omm-scan`) | AI 编程工具（Claude Code、Cursor 等）分析代码库 | 有工具访问权限的深度交互分析 |
| 内置 DeepSeek (`omm scan`) | omm 直接调用 DeepSeek API — 无需 AI 工具 | 快速扫描、CI/CD、任意终端 |

两种方式都生成相同的 `.omm/` 输出：**视角（perspective）** — 观察架构的不同镜头（结构、数据流、外部集成等）。每个视角包含 Mermaid 图表和文档字段。

每个节点都会被**递归分析**。复杂的节点会成为具有自己图表的嵌套子元素。简单的节点保持为叶子节点。文件系统直接反映树结构：

```
.omm/
├── overall-architecture/           ← 视角
│   ├── description.md
│   ├── diagram.mmd
│   ├── context.md
│   ├── main-process/               ← 嵌套元素
│   │   ├── description.md
│   │   ├── diagram.mmd
│   │   └── auth-service/           ← 更深层嵌套
│   │       └── ...
│   └── renderer/
│       └── ...
├── data-flow/
└── external-integrations/
```

查看器自动从文件系统检测嵌套 — 有子元素的元素渲染为可展开的组，其他渲染为节点。

每个元素最多包含 7 个字段：`description`、`diagram`、`context`、`constraint`、`concern`、`todo`、`note`。

## CLI

```bash
omm scan                           # 使用 DeepSeek 扫描（内置 AI）
omm setup                          # 向 AI 工具注册技能
omm view                           # 打开交互式查看器
omm config language zh             # 设置内容语言
omm config deepseek.apiKey sk-xxx  # 设置 DeepSeek API 密钥
omm update                         # 更新到最新版本
```

完整命令列表请运行 `omm help`。

## 编程接口

将 `code-mermaid` 作为库导入 — 扫描项目、读写 `.omm/` 文件、验证图表。详见 [API 参考](./docs/API.md)。

```ts
import { scanProject, readNodeField, writeNodeField } from 'code-mermaid';

await scanProject({ cwd: './project', apiKey: 'sk-xxx' });
const desc = readNodeField('overall-architecture', [], 'description');
```

## 技能

技能是在 **AI 编码工具内部**运行的命令（不是终端）。以 `/` 开头。

| 技能 | 功能 |
| --- | --- |
| `/omm-scan` | 分析代码库 → 生成架构文档 |
| `/omm-push` | 一步完成登录 + 链接 + 推送到云端 |

## 云端

通过 [ohmymermaid.com](https://ohmymermaid.com) 将架构存储在云端。

```bash
omm login && omm link && omm push
```

默认为私有。可以与团队共享，或像[这个示例](https://ohmymermaid.com/share/c47e20a7063c231760361ed9cb9ec4b6)一样公开。

## 内置 DeepSeek 支持

`omm scan` 调用 DeepSeek API 分析代码库并生成 `.omm/` 文档 — 无需 AI 编程工具。

### 配置

```bash
# 设置 API 密钥（三选一）
export DEEPSEEK_API_KEY=sk-xxx           # macOS / Linux
$env:DEEPSEEK_API_KEY = "sk-xxx"         # Windows PowerShell
omm config deepseek.apiKey sk-xxx        # 项目配置（所有平台）

# 可选：配置模型和端点
omm config deepseek.model deepseek-chat
omm config deepseek.baseUrl https://api.deepseek.com/v1
```

### 使用

```bash
omm scan                  # 扫描整个项目
omm scan --model deepseek-reasoner   # 使用指定模型
```

`omm scan` 收集项目结构并发送给 DeepSeek，将所有视角、图表和描述写入 `.omm/`。运行 `omm view` 查看结果。

### 要求

- Node.js >= 18
- DeepSeek API 密钥（[在此获取](https://platform.deepseek.com/api_keys)）

## 支持的 AI 工具

| 平台 | 设置 |
| --- | --- |
| Claude Code | `omm setup claude` |
| Codex | `omm setup codex` |
| Cursor | `omm setup cursor` |
| OpenClaw | `omm setup openclaw` |
| Antigravity | `omm setup antigravity` |

运行 `omm setup` 自动检测并配置所有已安装的工具。

## 路线图

请参阅 [docs/ROADMAP.md](./docs/ROADMAP.md)。

## 开发 & 贡献

```bash
git clone https://github.com/code-mermaid/code-mermaid.git
cd code-mermaid
npm install && npm run build
npm test
```

要测试本地构建，使用 `npm link`（将全局 `omm` 替换为本地版本）：

```bash
npm link
omm scan
```

欢迎提交 Issue 和 PR。请使用 [Conventional Commits](https://www.conventionalcommits.org/)。

## 许可证

[MIT](./LICENSE)
