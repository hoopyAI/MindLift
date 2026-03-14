# MindLift

<div align="center">

[English](#english) · [中文](#中文)

</div>

---

## English

MindLift is a portable AI plugin that captures knowledge from your coding sessions and syncs it to Feishu Wiki. No manual copy-paste — just say `/mindlift` and the AI extracts, categorizes, and uploads what you've learned.

### How it works

While you're working with an AI assistant — debugging, researching, brainstorming — you encounter things worth remembering. Instead of switching to a note app, you invoke MindLift right there in the conversation. It asks what you want to capture, figures out whether it's a concept, tutorial, or inspiration, drafts a clean wiki entry from the conversation context, and pushes it to your Feishu knowledge base. Three quick confirmations and it's done. Your entry is saved locally first, then synced — so nothing is lost even if the upload fails.

### Workflow

```mermaid
flowchart LR
    A["💬 **Step 1**\nWhat to capture?\nUser describes topic"]
    B["📂 **Step 2**\nCategorize\nConcept / Tutorial / Inspiration"]
    C["📝 **Step 3**\nDraft & Preview\nUser confirms entry"]
    D["💾 **Step 4**\nSave Locally\nentries/{category}/"]
    E["🚀 **Step 5**\nSync to Feishu\nReturns wiki URL"]

    A --> B --> C --> D --> E

    style A fill:#E3F2FD,stroke:#1976D2,stroke-width:2px
    style B fill:#F3E5F5,stroke:#7B1FA2,stroke-width:2px
    style C fill:#FFF8E1,stroke:#F9A825,stroke-width:2px
    style D fill:#E8F5E9,stroke:#388E3C,stroke-width:2px
    style E fill:#FCE4EC,stroke:#C2185B,stroke-width:2px
```

> Each step waits for your confirmation. Nothing syncs without your approval.

### Installation

**Note:** Installation differs by platform. Claude Code and Cursor have built-in plugin marketplaces. Gemini CLI uses the extensions system. OpenClaw uses ClawHub.

#### Claude Code (Official Marketplace)

```bash
/plugin install mindlift@hoopyAI
```

#### Claude Code (GitHub)

```bash
/plugin install github:hoopyAI/mindlift
```

#### Cursor

In Cursor Agent chat:

```text
/add-plugin mindlift
```

Or search for "mindlift" in the Cursor plugin marketplace.

#### Gemini CLI

```bash
gemini extensions install https://github.com/hoopyAI/mindlift
```

To update:

```bash
gemini extensions update mindlift
```

#### OpenClaw

```bash
clawhub install hoopyAI/mindlift
```

To update:

```bash
clawhub update mindlift
```

#### Codex

Tell Codex:

```
Fetch and follow instructions from https://raw.githubusercontent.com/hoopyAI/mindlift/main/README.md
```

#### OpenCode

Tell OpenCode:

```
Fetch and follow instructions from https://raw.githubusercontent.com/hoopyAI/mindlift/main/README.md
```

#### Verify Installation

Start a new session and say: "I'd like to capture a concept about MCP" — your agent should automatically pick up the skill and begin Step 1.

### Prerequisites

This plugin syncs to **Feishu Wiki** using the Feishu Open API.

#### Step 1: Create a Feishu self-built app

1. Go to [Feishu Open Platform](https://open.feishu.cn/app) and create a new app
2. Copy the **App ID** and **App Secret**

#### Step 2: Enable permissions

Add these scopes (both app and user identity):
- `wiki:wiki` or `wiki:node:create`
- `docx:document` and `docx:document:create`

#### Step 3: Enable robot feature

App settings > Features > Robot > Enable

#### Step 4: Add redirect URI

App settings > Security > Redirect URL > Add `http://localhost:3000/callback`

#### Step 5: Publish the app

Publish a version after every permission change for changes to take effect.

#### Step 6: Configure environment

Create a `.env` file in your working directory:

```
FEISHU_APP_ID=cli_xxxx
FEISHU_APP_SECRET=xxxx
FEISHU_WIKI_SPACE_ID=xxxx
FEISHU_USER_ACCESS_TOKEN=xxxx
```

> The `.env` file is git-ignored and will not be committed.

#### Step 7: Get your first token

```bash
node skills/mindlift/scripts/auth-feishu.mjs
```

A browser window opens for OAuth consent. After approval, the token is saved to `.env` automatically. It expires in ~2 hours — re-run this command to refresh.

### Categories

| Category | What it captures | Example |
|----------|-----------------|---------|
| **concept** | Knowledge collected: definitions, explanations, how things work | "What is MCP", "How transformers work" |
| **tutorial** | How-to's found: guides, procedures, step-by-step instructions | "Set up RAG pipeline", link to a tutorial |
| **inspiration** | Your own ideas: things to try, build, explore | "Build a video generation skill" |

### What's Inside

| Skill | Trigger | Purpose |
|-------|---------|---------|
| `mindlift` | `/mindlift` or describe a knowledge capture task | Capture knowledge from conversation and sync to Feishu Wiki |

### Updating

```bash
/plugin update mindlift
```

### License

MIT License — see [LICENSE](LICENSE) file for details.

### Support

- **Issues**: https://github.com/hoopyAI/mindlift/issues

---

## 中文

MindLift 是一个跨平台 AI 插件，帮你从编程对话中捕获知识并同步到飞书知识库。不需要手动复制粘贴 — 只需说 `/mindlift`，AI 就会提取、分类、上传你学到的内容。

### 工作原理

在你和 AI 助手工作的过程中 — 调试、调研、头脑风暴 — 你会遇到值得记住的东西。MindLift 让你不用切换到笔记应用，直接在对话中捕获知识。它会询问你想记录什么，判断是概念、教程还是灵感，从对话上下文中起草一条干净的 wiki 条目，然后推送到你的飞书知识库。三次快速确认就完成了。条目先保存在本地，再同步到飞书 — 即使上传失败也不会丢失任何内容。

### 工作流程

```mermaid
flowchart LR
    A["💬 **第1步**\n捕获什么？\n用户描述主题"]
    B["📂 **第2步**\n分类\n概念 / 教程 / 灵感"]
    C["📝 **第3步**\n起草预览\n用户确认内容"]
    D["💾 **第4步**\n本地保存\nentries/{分类}/"]
    E["🚀 **第5步**\n同步飞书\n返回 wiki 链接"]

    A --> B --> C --> D --> E

    style A fill:#E3F2FD,stroke:#1976D2,stroke-width:2px
    style B fill:#F3E5F5,stroke:#7B1FA2,stroke-width:2px
    style C fill:#FFF8E1,stroke:#F9A825,stroke-width:2px
    style D fill:#E8F5E9,stroke:#388E3C,stroke-width:2px
    style E fill:#FCE4EC,stroke:#C2185B,stroke-width:2px
```

> 每一步都等待你的确认。未经你的同意，不会同步任何内容。

### 安装

> 各平台安装方式不同。Claude Code 和 Cursor 有内置插件市场，Gemini CLI 使用扩展系统，OpenClaw 使用 ClawHub。

#### Claude Code（官方市场）

```bash
/plugin install mindlift@hoopyAI
```

#### Claude Code（GitHub）

```bash
/plugin install github:hoopyAI/mindlift
```

#### Cursor

在 Cursor Agent 对话框中：

```text
/add-plugin mindlift
```

或在 Cursor 插件市场搜索 "mindlift"。

#### Gemini CLI

```bash
gemini extensions install https://github.com/hoopyAI/mindlift
```

更新：

```bash
gemini extensions update mindlift
```

#### OpenClaw

```bash
clawhub install hoopyAI/mindlift
```

更新：

```bash
clawhub update mindlift
```

#### Codex

告诉 Codex：

```
Fetch and follow instructions from https://raw.githubusercontent.com/hoopyAI/mindlift/main/README.md
```

#### OpenCode

告诉 OpenCode：

```
Fetch and follow instructions from https://raw.githubusercontent.com/hoopyAI/mindlift/main/README.md
```

#### 验证安装

新开一个会话，说："帮我记录一个关于 MCP 的概念" — AI 助手会自动识别技能并启动第一步。

### 前置条件

本插件使用**飞书开放平台 API** 同步到飞书知识库。

#### 第1步：创建飞书自建应用

1. 前往 [飞书开放平台](https://open.feishu.cn/app)，创建一个新应用
2. 复制 **App ID** 和 **App Secret**

#### 第2步：开启权限

添加以下权限（应用身份和用户身份都需要）：
- `wiki:wiki` 或 `wiki:node:create`
- `docx:document` 和 `docx:document:create`

#### 第3步：启用机器人功能

应用设置 > 功能 > 机器人 > 启用

#### 第4步：添加重定向 URI

应用设置 > 安全设置 > 重定向URL > 添加 `http://localhost:3000/callback`

#### 第5步：发布应用

每次修改权限后都需要发布新版本才能生效。

#### 第6步：配置环境变量

在工作目录下创建 `.env` 文件：

```
FEISHU_APP_ID=cli_xxxx
FEISHU_APP_SECRET=xxxx
FEISHU_WIKI_SPACE_ID=xxxx
FEISHU_USER_ACCESS_TOKEN=xxxx
```

> `.env` 文件已被 git 忽略，不会被提交到代码仓库。

#### 第7步：获取首次令牌

```bash
node skills/mindlift/scripts/auth-feishu.mjs
```

浏览器会打开进行 OAuth 授权。授权后令牌自动保存到 `.env`。令牌约 2 小时过期 — 重新运行此命令即可刷新。

### 知识分类

| 分类 | 记录什么 | 示例 |
|------|---------|------|
| **concept（概念）** | 收集的知识：定义、解释、工作原理 | "什么是MCP"、"Transformer是怎么工作的" |
| **tutorial（教程）** | 发现的教程：指南、操作步骤 | "搭建RAG Pipeline"、某篇教程的链接 |
| **inspiration（灵感）** | 你自己的想法：想尝试、构建、探索的东西 | "做一个自动生成视频的skill" |

### 内容说明

| 技能 | 触发方式 | 用途 |
|------|---------|------|
| `mindlift` | `/mindlift` 或描述知识捕获需求 | 从对话中捕获知识并同步到飞书知识库 |

### 更新

```bash
/plugin update mindlift
```

### 许可证

MIT License — 详见 [LICENSE](LICENSE) 文件。

### 支持

- **Issues**: https://github.com/hoopyAI/mindlift/issues
