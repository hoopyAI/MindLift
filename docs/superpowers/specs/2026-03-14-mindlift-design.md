# MindLift — Design Spec

**Date**: 2026-03-14
**Status**: Approved
**Repo**: `mindlift`
**Skill command**: `/mindlift`

## Purpose

A portable plugin for AI-powered coding tools (Claude Code, Cursor, OpenClaw, Gemini CLI) that captures knowledge from live AI sessions and pushes it to Feishu Wiki. The skill inserts naturally into conversation flow — no manual copy-paste, no bulk export.

## Categories

Three knowledge types:

| Category value | Local directory | Feishu folder name | What it captures |
|----------------|----------------|--------------------|-----------------|
| `concept` | `entries/concepts/` | `Concepts` | Knowledge you've collected: definitions, explanations, how things work. Curated from research, not original. |
| `tutorial` | `entries/tutorials/` | `Tutorials` | Actionable how-to's you've found: a link to someone's guide, or a summarized procedure. Practical, not theoretical. |
| `inspiration` | `entries/inspirations/` | `Inspirations` | YOUR ideas: things you want to try, build, explore. A personal backlog of "what if..." |

Examples:
- **concept**: "What is MCP", "How transformers work"
- **tutorial**: "How to set up RAG pipeline", link to a blog post
- **inspiration**: "Build a skill that auto-generates video from blog post"

## Invocation Flow

When user types `/mindlift` mid-conversation:

```
Step 1 — Skill activates, reads conversation context
Step 2 — Asks: "What would you like to capture?"
         User gives a brief description or references recent discussion
Step 3 — Skill infers category and confirms:
         "Category: Concept — 'What is MCP'. Sound right?"
         User confirms or corrects
Step 4 — Skill drafts the entry in markdown, shows preview
         User confirms, edits, or asks for revision
Step 5 — Skill writes local file to entries/{category}/
Step 6 — Skill runs upload script to push to Feishu
Step 7 — Returns Feishu wiki URL (or error message with recovery instructions)
```

Three confirmation points: what to capture, category, preview.

## SKILL.md Outline

The SKILL.md is the core deliverable — it instructs the AI agent how to behave. Located at `skills/mindlift/SKILL.md`.

### Frontmatter
```yaml
---
name: mindlift
description: Capture knowledge from the current conversation and sync to Feishu Wiki. Use when the user wants to save a concept, tutorial, or inspiration to their knowledge base.
disable-model-invocation: false
metadata: {"clawdbot": {"emoji": "🧠", "requires": {"env": ["FEISHU_APP_ID", "FEISHU_APP_SECRET", "FEISHU_WIKI_SPACE_ID", "FEISHU_USER_ACCESS_TOKEN"]}}}
---
```

### Instructions for the AI agent

1. **Context reading**: Read the recent conversation to understand what the user has been working on. This informs the draft.

2. **Prompt for topic**: Ask "What would you like to capture?" — accept free-form input or references like "the MCP concept we just discussed".

3. **Category inference**: Based on the user's description, infer the category:
   - If it's about understanding what something IS → `concept`
   - If it's about HOW to do something → `tutorial`
   - If it starts with "I want to...", "what if...", "I could try..." → `inspiration`
   - Show inferred category + proposed title, ask for confirmation.

4. **Draft the entry**: Write a markdown entry. Constrain output to the supported markdown subset (see "Supported Markdown" section). Show the full draft to the user for confirmation.

5. **Write local file**: Use the Write tool to save to `entries/{category}/{slugified-title}.md` with YAML frontmatter.

6. **Upload to Feishu**: Locate the upload script dynamically (see "Script Resolution" section), then run it via Bash tool.
   - On success: report the Feishu URL.
   - On auth error (exit code 2): tell the user to run `node scripts/auth-feishu.mjs` to refresh the token, then retry.
   - On other errors (exit code 1): report the error, note that the local file was saved successfully.

7. **Error recovery principle**: The local file is always written BEFORE the upload attempt. If upload fails, the entry is safe. User can retry upload later with the same command.

### Script Resolution

When installed as a plugin, the scripts live in the platform's plugin cache (e.g., `~/.claude/plugins/` or `%LOCALAPPDATA%\.claude\plugins`), not the working directory. The SKILL.md must use dynamic path resolution:

**Unix/macOS:**
```bash
SCRIPT=$(find ~/.claude/plugins -name "upload-to-feishu.ts" -path "*/mindlift/*" 2>/dev/null | head -1)
npx -y -p tsx -p dotenv -p gray-matter tsx "$SCRIPT" entries/{category}/{slug}.md
```

**Windows PowerShell:**
```powershell
$SCRIPT = Get-ChildItem "$env:LOCALAPPDATA\.claude\plugins" -Recurse -Filter "upload-to-feishu.ts" | Where-Object { $_.FullName -like "*mindlift*" } | Select-Object -First 1 -ExpandProperty FullName
npx -y -p tsx -p dotenv -p gray-matter tsx $SCRIPT entries/{category}/{slug}.md
```

**Fallback**: If running from the repo directly (not as installed plugin), use `skills/mindlift/scripts/upload-to-feishu.ts`.

## Entry File Format

Each entry is a markdown file with YAML frontmatter:

```markdown
---
title: 什么是MCP
category: concept
created: 2026-03-14T15:30:00+08:00
feishu_url: https://xxx.feishu.cn/wiki/xxx
tags: [AI, protocol, tool-use]
---

Body content here. Structure varies by content — no rigid template enforced.
The skill drafts whatever structure fits the content naturally.
```

**File naming convention**: `entries/{category}/{slugified-title}.md`

Examples:
- `entries/concepts/what-is-mcp.md`
- `entries/tutorials/build-rag-pipeline.md`
- `entries/inspirations/agent-swarm-skill-idea.md`

**Language**: Bilingual — entries match whatever language the conversation is in.

## Supported Markdown Subset

The SKILL.md must instruct the AI to only use markdown elements that the Feishu block converter supports. The skill prompt should explicitly say: "Use only these markdown elements in the draft."

| Markdown syntax | Feishu block_type |
|----------------|------------------|
| `## heading` | heading1 (3) |
| `### heading` | heading2 (4) |
| `#### heading` | heading3 (5) |
| paragraph text | text (2) |
| `- bullet item` | bullet (12) |
| `---` | divider (22, needs `divider: {}`) |
| `**bold text**` | text_element_style: `{ bold: true }` |

**Not supported in v1** (will be silently treated as plain text): italic, links, inline code, code blocks, numbered lists, blockquotes. These can be added later by extending the block converter.

## Feishu Wiki Structure

All entries live in one Feishu wiki space. Three-level hierarchy:

```
MindLift (wiki space root or parent node)
├── Concepts/                        ← wiki folder node
│   ├── 什么是MCP                    ← doc node (one page per entry)
│   └── 什么是RAG
├── Tutorials/
│   ├── 如何搭建RAG Pipeline
│   └── ...
└── Inspirations/
    ├── 写一个auto-video skill
    └── ...
```

- Category folders are wiki nodes with `obj_type: docx, node_type: origin`
- Each entry is a child doc node under its category folder
- Node tokens cached in `.feishu-nodes.json` to avoid re-creation

### Deduplication / Update Strategy

The `.feishu-nodes.json` cache key format: `"{CategoryName}/{entry-title}"` (e.g., `"Concepts/什么是MCP"`).

- If the key exists: clear existing doc content and re-upload (update in place). This uses the existing `clearDocContent()` + `appendBlocks()` pattern from PostCreatorSkills.
- If the key does not exist: create a new wiki node under the category folder.

This means re-running upload on an edited local file updates the Feishu page rather than creating a duplicate.

## Project Structure

```
MindLift/
├── .claude-plugin/
│   └── plugin.json                   # Claude Code platform manifest
├── .cursor-plugin/
│   └── plugin.json                   # Cursor platform manifest
├── gemini-extension.json             # Gemini CLI platform manifest
├── GEMINI.md                         # Gemini CLI skill context (no frontmatter)
├── skills/
│   └── mindlift/
│       ├── SKILL.md                  # Main skill definition (with frontmatter)
│       └── scripts/
│           ├── upload-to-feishu.ts   # Feishu API: create node, convert blocks, upload
│           └── auth-feishu.mjs       # OAuth token flow (browser → localhost:3000)
├── entries/
│   ├── concepts/
│   │   └── .gitkeep
│   ├── tutorials/
│   │   └── .gitkeep
│   └── inspirations/
│       └── .gitkeep
├── .feishu-nodes.json                # Wiki node token cache
├── .env.example                      # Template for credentials
├── .env                              # Credentials (git-ignored)
├── .gitignore
├── package.json                      # tsx, dotenv, gray-matter
├── CLAUDE.md                         # Project conventions for AI tools
└── README.md                         # English-first, bilingual
```

**Key structural decisions** (following BananaPostCreator pattern):
- NO `.claude/skills/` — skills live at top-level `skills/` for portability
- Scripts live under `skills/mindlift/scripts/`, not a separate `scripts/` directory
- Multi-platform manifests: `.claude-plugin/`, `.cursor-plugin/`, `gemini-extension.json`
- `GEMINI.md` mirrors SKILL.md content but without frontmatter (Gemini CLI requirement)
- `.env.example` instead of committing real credentials
- Empty entry directories tracked with `.gitkeep`
- `CLAUDE.md` is a MindLift-specific addition (not in BananaPostCreator) — provides project conventions so AI tools understand the repo when working inside it

## Platform Manifests

### .claude-plugin/plugin.json
```json
{
  "name": "mindlift",
  "description": "Capture knowledge from AI sessions and sync to Feishu Wiki",
  "version": "1.0.0",
  "author": { "name": "hoopyAI" },
  "homepage": "https://github.com/hoopyAI/mindlift",
  "repository": "https://github.com/hoopyAI/mindlift",
  "license": "MIT",
  "keywords": ["knowledge-base", "feishu", "wiki", "note-taking"],
  "skills": "./skills/"
}
```

### .cursor-plugin/plugin.json
```json
{
  "name": "mindlift",
  "displayName": "MindLift",
  "description": "Capture knowledge from AI sessions and sync to Feishu Wiki",
  "version": "1.0.0",
  "author": { "name": "hoopyAI" },
  "homepage": "https://github.com/hoopyAI/mindlift",
  "repository": "https://github.com/hoopyAI/mindlift",
  "license": "MIT",
  "keywords": ["knowledge-base", "feishu", "wiki", "note-taking"],
  "skills": "./skills/"
}
```

### gemini-extension.json
```json
{
  "name": "mindlift",
  "description": "Capture knowledge from AI sessions and sync to Feishu Wiki",
  "version": "1.0.0",
  "contextFileName": "GEMINI.md"
}
```

## Installation Commands

| Platform | Command |
|----------|---------|
| Claude Code (official) | `/plugin install mindlift@hoopyAI` |
| Claude Code (GitHub) | `/plugin install github:hoopyAI/mindlift` |
| Cursor | `/add-plugin mindlift` |
| Gemini CLI | `gemini extensions install https://github.com/hoopyAI/mindlift` |
| Codex / OpenCode | Fetch and follow instructions from README.md |

## Scripts

### upload-to-feishu.ts

**Location**: `skills/mindlift/scripts/upload-to-feishu.ts`

Simplified version of PostCreatorSkills' upload script. Key differences:
- No image upload, no `IMAGE_MAP`, no batch file processing
- Accepts a single entry file path as argument
- Reads YAML frontmatter via `gray-matter` to determine category + title
- Creates or reuses wiki node (category folder → entry page)
- Converts markdown body to Feishu docx blocks
- Updates frontmatter with `feishu_url` after successful upload
- Returns the wiki URL to stdout

```bash
npx tsx skills/mindlift/scripts/upload-to-feishu.ts entries/concepts/what-is-mcp.md

# Dry run — parse and preview blocks without calling Feishu API
npx tsx skills/mindlift/scripts/upload-to-feishu.ts --dry-run entries/concepts/what-is-mcp.md
```

**Exit codes:**
- `0` — success, prints JSON to stdout: `{ "url": "https://...", "nodeToken": "...", "docToken": "..." }`
- `1` — general error (network, API, malformed input), prints error message to stderr
- `2` — auth error (expired or missing token), prints auth instructions to stderr

**Reused from PostCreatorSkills:**
- `getToken()` — auth flow (user_access_token preferred, falls back to app_access_token)
- `createWikiNode()` — POST to wiki/v2/spaces/{id}/nodes
- `appendBlocks()` — batch insert blocks (20 per batch, 400ms delay)
- `clearDocContent()` — batch delete for re-uploads
- `topicToBlocks()` / `parseInline()` — markdown-to-Feishu-block conversion (adapted for frontmatter-based input)
- `.feishu-nodes.json` read/write pattern

**Not reused:**
- `uploadCoverImage()` — not needed
- `IMAGE_MAP` — not needed
- Multi-file glob processing — replaced with single-file input

**New code:**
- YAML frontmatter parsing via `gray-matter`
- Exit code handling (0/1/2)
- Dry-run mode

### auth-feishu.mjs

**Location**: `skills/mindlift/scripts/auth-feishu.mjs`

Extracted from PostCreatorSkills with cleanup:
- Remove dead first fetch to OIDC endpoint (dangling unused request in original)
- Persist `refresh_token` to `.env` alongside `access_token` (the Feishu OIDC endpoint returns it but the original script ignores it)
- Cross-platform browser open: use `open` (macOS), `xdg-open` (Linux), `start` (Windows)
- Otherwise same flow: localhost:3000 server, OAuth consent, token saved to `.env`

### Token Expiry Handling

The `user_access_token` expires in ~2 hours. Strategy:

1. **Detection**: `upload-to-feishu.ts` checks the HTTP response. If the API returns error code 99991663 or 99991664 (token expired/invalid), exit with code 2.
2. **Skill behavior on code 2**: The SKILL.md instructs the AI to tell the user: "Feishu token expired. Please run `node skills/mindlift/scripts/auth-feishu.mjs` in a terminal to refresh, then I'll retry the upload."
3. **Future improvement** (not v1): Use the persisted `refresh_token` to auto-refresh without browser interaction.

## GEMINI.md

Mirrors the SKILL.md content but:
- No YAML frontmatter (starts with `# mindlift — Gemini CLI Extension`)
- Formatted as plain context document
- All steps included with same instructions
- Script resolution commands adjusted for Gemini CLI context

## Known Gotchas (from PostCreatorSkills)

- `obj_type` must be `docx` (not `doc`)
- `node_type: 'origin'` required for wiki node creation
- Must wait 3-5s after node creation before inserting blocks (error 1770001)
- Divider blocks need `{ block_type: 22, divider: {} }`, not just `{ block_type: 22 }`
- Wiki write requires `user_access_token`, not app/tenant token
- user_access_token expires in ~2 hours

## Environment Variables

```
FEISHU_APP_ID=cli_xxxx
FEISHU_APP_SECRET=xxxx
FEISHU_WIKI_SPACE_ID=xxxx
FEISHU_USER_ACCESS_TOKEN=xxxx          # written by auth-feishu.mjs, expires ~2h
FEISHU_REFRESH_TOKEN=xxxx              # written by auth-feishu.mjs, for future auto-refresh
FEISHU_BASE_URL=https://open.feishu.cn # optional
FEISHU_PARENT_NODE_TOKEN=              # optional: root node for MindLift folder
```

## README Structure

English-first, bilingual. Following BananaPostCreator pattern:

1. **Title + tagline** — MindLift: capture knowledge from AI sessions to Feishu Wiki
2. **How it works** — Narrative explanation of the flow
3. **Installation** — Per-platform blocks (Claude Code, Cursor, Gemini CLI, Codex, OpenCode)
4. **Prerequisites** — Feishu app setup, environment variables, OAuth flow
5. **The 3-Step Flow** — What to capture → Category → Preview & push
6. **What's Inside** — Skills table: name | trigger | purpose
7. **Updating** — `/plugin update mindlift` command
8. **License** — MIT
9. **Support** — GitHub issues link

## Dependencies

```json
{
  "devDependencies": {
    "dotenv": "^17.3.1",
    "gray-matter": "^4.0.3",
    "tsx": "^4.0.0"
  }
}
```

Following BananaPostCreator pattern: devDependencies only (installed via `npx -p` at runtime), no name/version in package.json (those live in plugin manifests).

**Minimum Node version**: 18+ (required for native `fetch` and `FormData`).
