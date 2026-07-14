[English](./README.md) | [Türkçe](./README.tr.md) | [한국어](./README.ko.md) | [日本語](./README.ja.md) | [中文](./README.zh.md)

> このドキュメントは英語のREADMEから翻訳されたものです。一部の表現が不自然な場合があります。

<p align="center">
  <img src="./docs/logo.jpg" alt="omm logo" width="80"/>
</p>

<h1 align="center">code-mermaid</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/code-mermaid"><img src="https://img.shields.io/npm/v/code-mermaid" alt="npm version"/></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="License: MIT"/></a>
</p>

<p align="center">
  AIは数秒でコードを書きます。人間が理解するには数時間かかります。<br/>
  理解をスキップすると、コードベースはブラックボックスになります — あなた自身にとっても。<br/><br/>
  <strong>ommがそのギャップを埋めます — AIが生成した、人間のためのアーキテクチャドキュメント。</strong>
</p>

---

## クイックスタート

### AIコーディングツールで

```bash
npm install -g code-mermaid && omm setup
```

AIコーディングツールを開き、`/omm-scan`スキルを実行：

```
/omm-scan
```

### DeepSeek内蔵AIで

```bash
npm install -g code-mermaid
export DEEPSEEK_API_KEY=sk-xxx       # macOS / Linux
# Windows PowerShell:
# $env:DEEPSEEK_API_KEY = "sk-xxx"
omm scan
```

以上です。結果を表示：

```bash
omm view
```

## 例

> ommが自分自身をスキャンしました。これがその結果です。

<table><tr>
<td width="50%"><img src="./docs/screenshot.png" alt="omm viewer"/></td>
<td width="50%"><img src="./docs/demo.gif" alt="omm scan demo"/></td>
</tr></table>

## 仕組み

アーキテクチャドキュメントを生成する**2つの方法**：

| 方法 | 説明 | 最適なケース |
| --- | --- | --- |
| AIツールスキル (`/omm-scan`) | AIコーディングツール（Claude Code、Cursor等）がコードベースを分析 | ツールアクセスによる深い対話型分析 |
| 内蔵DeepSeek (`omm scan`) | ommがDeepSeek APIを直接呼び出す — AIツール不要 | クイックスキャン、CI/CD、あらゆる端末 |

両方とも同じ`.omm/`出力を生成します：**パースペクティブ** — アーキテクチャを見るための様々なレンズ（構造、データフロー、外部連携など）。各パースペクティブにはMermaidダイアグラムとドキュメントフィールドが含まれます。

すべてのノードが**再帰的に分析**されます。複雑なノードは独自のダイアグラムを持つネストされた子エレメントになります。シンプルなノードはリーフとして残ります。ファイルシステムがツリーを直接反映します：

```
.omm/
├── overall-architecture/           ← パースペクティブ
│   ├── description.md
│   ├── diagram.mmd
│   ├── context.md
│   ├── main-process/               ← ネストされたエレメント
│   │   ├── description.md
│   │   ├── diagram.mmd
│   │   └── auth-service/           ← より深いネスト
│   │       └── ...
│   └── renderer/
│       └── ...
├── data-flow/
└── external-integrations/
```

ビューアはファイルシステムからネストを自動検出します — 子を持つエレメントは展開可能なグループとして、それ以外はノードとしてレンダリングされます。

各エレメントは最大7つのフィールドを持ちます：`description`、`diagram`、`context`、`constraint`、`concern`、`todo`、`note`。

## CLI

```bash
omm scan                           # DeepSeekでスキャン（内蔵AI）
omm setup                          # AIツールにスキルを登録
omm view                           # インタラクティブビューアを開く
omm config language ja             # コンテンツ言語を設定
omm config deepseek.apiKey sk-xxx  # DeepSeek APIキーを設定
omm update                         # 最新バージョンに更新
```

完全なコマンドリストは`omm help`を参照してください。

## プログラマティックAPI

`code-mermaid`をライブラリとしてインポート — プロジェクトのスキャン、`.omm/`ファイルの読み書き、ダイアグラムの検証。詳細は[APIリファレンス](./docs/API.md)をご覧ください。

```ts
import { scanProject, readNodeField, writeNodeField } from 'code-mermaid';

await scanProject({ cwd: './project', apiKey: 'sk-xxx' });
const desc = readNodeField('overall-architecture', [], 'description');
```

## スキル

スキルは**AIコーディングツール内で**実行するコマンドです（ターミナルではありません）。`/`で始まります。

| スキル | 機能 |
| --- | --- |
| `/omm-scan` | コードベース分析 → アーキテクチャドキュメント生成 |
| `/omm-push` | ログイン + リンク + クラウドプッシュを一度に |

## クラウド

[ohmymermaid.com](https://ohmymermaid.com)を通じてアーキテクチャをクラウドに保存できます。

```bash
omm login && omm link && omm push
```

デフォルトではプライベートです。チームと共有したり、[この例](https://ohmymermaid.com/share/c47e20a7063c231760361ed9cb9ec4b6)のように公開できます。

## 内蔵DeepSeekサポート

`omm scan`はDeepSeek APIを呼び出してコードベースを分析し、`.omm/`ドキュメントを生成します — AIコーディングツールは不要です。

### セットアップ

```bash
# APIキーを設定（どちらか一つ）
export DEEPSEEK_API_KEY=sk-xxx           # macOS / Linux
$env:DEEPSEEK_API_KEY = "sk-xxx"         # Windows PowerShell
omm config deepseek.apiKey sk-xxx        # プロジェクト設定（全プラットフォーム）

# オプション: モデルとエンドポイントを設定
omm config deepseek.model deepseek-chat
omm config deepseek.baseUrl https://api.deepseek.com/v1
```

### 使い方

```bash
omm scan                  # プロジェクト全体をスキャン
omm scan --model deepseek-reasoner   # 特定のモデルを使用
```

`omm scan`はプロジェクト構造を収集してDeepSeekに送信し、すべてのパースペクティブ、ダイアグラム、説明を`.omm/`に書き込みます。`omm view`で結果を確認してください。

### 要件

- Node.js >= 18
- DeepSeek APIキー（[こちらから取得](https://platform.deepseek.com/api_keys)）

## 対応AIツール

| プラットフォーム | セットアップ |
| --- | --- |
| Claude Code | `omm setup claude` |
| Codex | `omm setup codex` |
| Cursor | `omm setup cursor` |
| OpenClaw | `omm setup openclaw` |
| Antigravity | `omm setup antigravity` |

`omm setup`を実行すると、インストール済みのすべてのツールを自動検出して設定します。

## ロードマップ

[docs/ROADMAP.md](./docs/ROADMAP.md)を参照してください。

## 開発 & 貢献

```bash
git clone https://github.com/code-mermaid/code-mermaid.git
cd code-mermaid
npm install && npm run build
npm test
```

ローカルビルドをテストするには `npm link` を使用してください（グローバルの `omm` をローカルバージョンに置き換えます）:

```bash
npm link
omm scan
```

IssueとPRを歓迎します。[Conventional Commits](https://www.conventionalcommits.org/)を使用してください。

## ライセンス

[MIT](./LICENSE)
