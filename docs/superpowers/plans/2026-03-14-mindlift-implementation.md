# MindLift Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a portable plugin that captures knowledge from AI sessions and syncs to Feishu Wiki.

**Architecture:** Local-first markdown entries with YAML frontmatter, organized by category (concept/tutorial/inspiration). A TypeScript upload script converts entries to Feishu docx blocks and pushes to a wiki space. The skill definition (SKILL.md) instructs the AI agent on the 7-step capture flow.

**Tech Stack:** TypeScript, Node 18+, gray-matter (frontmatter parsing), dotenv, Feishu Open API

**Spec:** `docs/superpowers/specs/2026-03-14-mindlift-design.md`

---

## Chunk 1: Project Scaffolding

### Task 1: Initialize project structure and config files

**Files:**
- Create: `package.json`
- Create: `.gitignore`
- Create: `.env.example`
- Create: `entries/concepts/.gitkeep`
- Create: `entries/tutorials/.gitkeep`
- Create: `entries/inspirations/.gitkeep`
- Create: `.feishu-nodes.json`

- [ ] **Step 1: Create package.json**

```json
{
  "devDependencies": {
    "dotenv": "^17.3.1",
    "gray-matter": "^4.0.3",
    "tsx": "^4.0.0"
  }
}
```

- [ ] **Step 2: Create .gitignore**

```
# Dependencies
node_modules/
package-lock.json

# Environment variables
.env

# Wiki node cache (contains tokens)
.feishu-nodes.json

# Internal planning docs
docs/

# OS
.DS_Store
Thumbs.db
```

- [ ] **Step 3: Create .env.example**

```
FEISHU_APP_ID=cli_xxxx
FEISHU_APP_SECRET=xxxx
FEISHU_WIKI_SPACE_ID=xxxx
FEISHU_USER_ACCESS_TOKEN=xxxx
FEISHU_REFRESH_TOKEN=
FEISHU_BASE_URL=https://open.feishu.cn
FEISHU_PARENT_NODE_TOKEN=
```

- [ ] **Step 4: Create entry directories with .gitkeep**

Create empty `.gitkeep` files in:
- `entries/concepts/.gitkeep`
- `entries/tutorials/.gitkeep`
- `entries/inspirations/.gitkeep`

- [ ] **Step 5: Create empty .feishu-nodes.json**

```json
{}
```

- [ ] **Step 6: Install dependencies**

```bash
cd C:/Users/racwang/hoopy/MindLift && npm install
```

- [ ] **Step 7: Commit**

```bash
git add package.json .gitignore .env.example entries/ .feishu-nodes.json
git commit -m "chore: initialize MindLift project scaffolding"
```

---

### Task 2: Create platform manifests

**Files:**
- Create: `.claude-plugin/plugin.json`
- Create: `.cursor-plugin/plugin.json`
- Create: `gemini-extension.json`

- [ ] **Step 1: Create .claude-plugin/plugin.json**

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

- [ ] **Step 2: Create .cursor-plugin/plugin.json**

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

- [ ] **Step 3: Create gemini-extension.json**

```json
{
  "name": "mindlift",
  "description": "Capture knowledge from AI sessions and sync to Feishu Wiki",
  "version": "1.0.0",
  "contextFileName": "GEMINI.md"
}
```

- [ ] **Step 4: Commit**

```bash
git add .claude-plugin/ .cursor-plugin/ gemini-extension.json
git commit -m "chore: add multi-platform plugin manifests"
```

---

## Chunk 2: Feishu Upload Script

### Task 3: Create upload-to-feishu.ts

**Files:**
- Create: `skills/mindlift/scripts/upload-to-feishu.ts`

This is the core script, adapted from `C:\Users\racwang\hoopy\PostCreatorSkills\upload-to-feishu.ts`. Key changes:
- Single-file input (not directory glob)
- YAML frontmatter parsing via gray-matter
- No image upload, no IMAGE_MAP
- Exit codes: 0 (success + JSON stdout), 1 (general error), 2 (auth error)
- Dry-run mode
- Updates frontmatter with feishu_url after upload

- [ ] **Step 1: Create the upload script**

Create `skills/mindlift/scripts/upload-to-feishu.ts` with the following structure:

```typescript
/**
 * upload-to-feishu.ts
 * Uploads a single MindLift entry (markdown with YAML frontmatter) to Feishu Wiki.
 *
 * Usage:
 *   npx tsx skills/mindlift/scripts/upload-to-feishu.ts entries/concepts/what-is-mcp.md
 *   npx tsx skills/mindlift/scripts/upload-to-feishu.ts --dry-run entries/concepts/what-is-mcp.md
 *
 * Exit codes:
 *   0 — success, prints JSON to stdout: { url, nodeToken, docToken }
 *   1 — general error
 *   2 — auth error (expired/missing token)
 */

import 'dotenv/config';
import fs from 'fs/promises';
import { readFileSync, existsSync } from 'fs';
import path from 'path';
import matter from 'gray-matter';

// ─── Config ────────────────────────────────────────────────────────────────
const APP_ID = process.env.FEISHU_APP_ID ?? '';
const APP_SECRET = process.env.FEISHU_APP_SECRET ?? '';
const SPACE_ID = process.env.FEISHU_WIKI_SPACE_ID ?? '';
const PARENT_TOKEN = process.env.FEISHU_PARENT_NODE_TOKEN ?? '';
const BASE_URL = (process.env.FEISHU_BASE_URL ?? 'https://open.feishu.cn').replace(/\/$/, '');
const NODES_FILE = '.feishu-nodes.json';

// Category value → Feishu folder name
const CATEGORY_MAP: Record<string, string> = {
  concept: 'Concepts',
  tutorial: 'Tutorials',
  inspiration: 'Inspirations',
};

// ─── CLI args ──────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const filePath = args.find(a => !a.startsWith('--'));

if (!filePath) {
  console.error('Usage: npx tsx upload-to-feishu.ts [--dry-run] <entry-file.md>');
  process.exit(1);
}

// ─── Node token storage ────────────────────────────────────────────────────
type NodeStore = Record<string, { nodeToken: string; docToken: string }>;

function loadNodes(): NodeStore {
  if (!existsSync(NODES_FILE)) return {};
  try { return JSON.parse(readFileSync(NODES_FILE, 'utf-8')); } catch { return {}; }
}

async function saveNodes(store: NodeStore) {
  await fs.writeFile(NODES_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

// ─── Feishu API helpers ────────────────────────────────────────────────────

const AUTH_ERROR_CODES = [99991663, 99991664, 99991668];

async function feishuFetch(url: string, token: string, options: RequestInit = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...((options.headers as Record<string, string>) ?? {}),
    },
  });
  const data = await res.json() as any;
  if (data.code && AUTH_ERROR_CODES.includes(data.code)) {
    console.error(`Auth error (${data.code}): ${data.msg}`);
    console.error('Run: node skills/mindlift/scripts/auth-feishu.mjs');
    process.exit(2);
  }
  return data;
}

async function getToken(): Promise<string> {
  const userToken = process.env.FEISHU_USER_ACCESS_TOKEN;
  if (userToken) return userToken;
  const res = await fetch(`${BASE_URL}/open-apis/auth/v3/app_access_token/internal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app_id: APP_ID, app_secret: APP_SECRET }),
  });
  const data = await res.json() as any;
  if (!data.app_access_token) throw new Error(`Auth failed: ${JSON.stringify(data)}`);
  return data.app_access_token;
}

async function createWikiNode(
  token: string, title: string, parentNodeToken?: string
): Promise<{ objToken: string; nodeToken: string }> {
  const body: Record<string, string> = { obj_type: 'docx', node_type: 'origin', title };
  const parent = parentNodeToken ?? PARENT_TOKEN;
  if (parent) body.parent_node_token = parent;
  const data = await feishuFetch(
    `${BASE_URL}/open-apis/wiki/v2/spaces/${SPACE_ID}/nodes`,
    token, { method: 'POST', body: JSON.stringify(body) }
  );
  if (data.code !== 0) throw new Error(`Create wiki node failed: ${JSON.stringify(data)}`);
  return { objToken: data.data.node.obj_token, nodeToken: data.data.node.node_token };
}

async function getDocumentBlockCount(token: string, docToken: string): Promise<number> {
  const data = await feishuFetch(
    `${BASE_URL}/open-apis/docx/v1/documents/${docToken}/blocks?page_size=500`, token
  );
  return Math.max(0, (data.data?.items?.length ?? 1) - 1);
}

async function clearDocumentContent(token: string, docToken: string) {
  const CHUNK = 50;
  while (true) {
    const count = await getDocumentBlockCount(token, docToken);
    if (count === 0) break;
    const end = Math.min(count, CHUNK);
    const data = await feishuFetch(
      `${BASE_URL}/open-apis/docx/v1/documents/${docToken}/blocks/${docToken}/children/batch_delete`,
      token,
      { method: 'DELETE', body: JSON.stringify({ start_index: 0, end_index: end }) }
    );
    if (data.code !== 0) throw new Error(`Clear document failed: ${JSON.stringify(data)}`);
    await sleep(300);
  }
}

async function getOrCreatePage(
  token: string, storeKey: string, title: string,
  store: NodeStore, parentNodeToken?: string
): Promise<{ objToken: string; nodeToken: string; isNew: boolean }> {
  const existing = store[storeKey];
  if (existing) {
    await clearDocumentContent(token, existing.docToken);
    await sleep(1000);
    return { objToken: existing.docToken, nodeToken: existing.nodeToken, isNew: false };
  }
  const { objToken, nodeToken } = await createWikiNode(token, title, parentNodeToken);
  store[storeKey] = { nodeToken, docToken: objToken };
  await saveNodes(store);
  await sleep(5000);
  return { objToken, nodeToken, isNew: true };
}

async function appendBlocks(token: string, docToken: string, blocks: unknown[]) {
  const data = await feishuFetch(
    `${BASE_URL}/open-apis/docx/v1/documents/${docToken}/blocks/${docToken}/children`,
    token,
    { method: 'POST', body: JSON.stringify({ children: blocks }) }
  );
  if (data.code !== 0) throw new Error(`Append blocks failed: ${JSON.stringify(data)}`);
}

// ─── Markdown → Feishu Blocks ──────────────────────────────────────────────

type Run = { content: string; bold?: boolean };

function parseInline(text: string): Run[] {
  const runs: Run[] = [];
  const re = /\*\*([^*]+)\*\*/g;
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) runs.push({ content: text.slice(last, m.index) });
    runs.push({ content: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) runs.push({ content: text.slice(last) });
  return runs.filter(r => r.content.length > 0);
}

function toEl(run: Run) {
  const el: any = { text_run: { content: run.content } };
  if (run.bold) el.text_run.text_element_style = { bold: true };
  return el;
}

const h1   = (t: string) => ({ block_type: 3, heading1: { elements: [toEl({ content: t })] } });
const h2   = (t: string) => ({ block_type: 4, heading2: { elements: [toEl({ content: t })] } });
const h3   = (t: string) => ({ block_type: 5, heading3: { elements: [toEl({ content: t })] } });
const para = (r: Run[])  => ({ block_type: 2, text:     { elements: r.map(toEl) } });
const bul  = (r: Run[])  => ({ block_type: 12, bullet:  { elements: r.map(toEl) } });
const div  = ()           => ({ block_type: 22, divider: {} });

function markdownToBlocks(md: string): unknown[] {
  const blocks: unknown[] = [];
  for (const raw of md.split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    if (line.startsWith('#### '))      { blocks.push(h3(line.slice(5).trim())); }
    else if (line.startsWith('### '))  { blocks.push(h2(line.slice(4).trim())); }
    else if (line.startsWith('## '))   { blocks.push(h1(line.slice(3).trim())); }
    else if (line === '---')           { blocks.push(div()); }
    else if (line.startsWith('- '))    { blocks.push(bul(parseInline(line.slice(2)))); }
    else {
      const runs = parseInline(line);
      if (runs.length > 0) blocks.push(para(runs));
    }
  }
  return blocks;
}

// ─── Main ──────────────────────────────────────────────────────────────────

async function main() {
  // Parse entry file
  const raw = await fs.readFile(filePath!, 'utf-8');
  const { data: frontmatter, content: body } = matter(raw);

  const title = frontmatter.title;
  const category = frontmatter.category;
  if (!title || !category) {
    console.error('Entry file must have "title" and "category" in frontmatter');
    process.exit(1);
  }

  const feishuFolder = CATEGORY_MAP[category];
  if (!feishuFolder) {
    console.error(`Unknown category: ${category}. Must be one of: ${Object.keys(CATEGORY_MAP).join(', ')}`);
    process.exit(1);
  }

  const blocks = markdownToBlocks(body);

  if (DRY_RUN) {
    console.log(`[DRY RUN] ${feishuFolder}/${title}`);
    console.log(`  Category: ${category} → ${feishuFolder}`);
    console.log(`  Blocks: ${blocks.length}`);
    for (const b of blocks) {
      const bt = (b as any).block_type;
      const typeNames: Record<number, string> = { 2: 'text', 3: 'h1', 4: 'h2', 5: 'h3', 12: 'bullet', 22: 'divider' };
      console.log(`    ${typeNames[bt] ?? `type-${bt}`}`);
    }
    process.exit(0);
  }

  // Validate env
  if (!APP_ID || !APP_SECRET) { console.error('FEISHU_APP_ID and FEISHU_APP_SECRET required in .env'); process.exit(1); }
  if (!SPACE_ID) { console.error('FEISHU_WIKI_SPACE_ID required in .env'); process.exit(1); }

  const token = await getToken();
  const store = loadNodes();

  // Ensure category folder exists
  const categoryStoreKey = feishuFolder;
  const { nodeToken: categoryNodeToken } =
    await getOrCreatePage(token, categoryStoreKey, feishuFolder, store);
  console.error(`📁 ${feishuFolder} → ${categoryNodeToken}`);

  // Create or update entry page
  const entryStoreKey = `${feishuFolder}/${title}`;
  const { objToken: docToken, nodeToken, isNew } =
    await getOrCreatePage(token, entryStoreKey, title, store, categoryNodeToken);
  console.error(`📄 ${title} → ${nodeToken} (${isNew ? 'new' : 'updated'})`);

  // Upload blocks in batches
  const BATCH = 20;
  for (let i = 0; i < blocks.length; i += BATCH) {
    await appendBlocks(token, docToken, blocks.slice(i, i + BATCH));
    await sleep(400);
  }

  // Build wiki URL
  const url = `${BASE_URL.replace('open.feishu.cn', 'feishu.cn')}/wiki/${nodeToken}`;

  // Update frontmatter with feishu_url
  frontmatter.feishu_url = url;
  const updated = matter.stringify(body, frontmatter);
  await fs.writeFile(filePath!, updated, 'utf-8');

  // Output success JSON to stdout
  console.log(JSON.stringify({ url, nodeToken, docToken }));
}

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }

main().catch(err => {
  console.error('❌', err.message);
  process.exit(1);
});
```

- [ ] **Step 2: Test with dry-run**

Create a test entry file `entries/concepts/test-entry.md`:
```markdown
---
title: Test Entry
category: concept
created: 2026-03-14T00:00:00+08:00
tags: [test]
---

## What is this

This is a **test entry** for MindLift.

- Point one
- Point two with **bold**

---

### Details

Some detail paragraph here.
```

Run:
```bash
cd C:/Users/racwang/hoopy/MindLift && npx tsx skills/mindlift/scripts/upload-to-feishu.ts --dry-run entries/concepts/test-entry.md
```

Expected: prints block count and types, exits 0. No API calls made.

- [ ] **Step 3: Delete test entry, commit**

```bash
rm entries/concepts/test-entry.md
git add skills/mindlift/scripts/upload-to-feishu.ts
git commit -m "feat: add Feishu upload script with frontmatter parsing and dry-run"
```

---

### Task 4: Create auth-feishu.mjs

**Files:**
- Create: `skills/mindlift/scripts/auth-feishu.mjs`

Adapted from `C:\Users\racwang\hoopy\PostCreatorSkills\auth-feishu.mjs` with:
- Dead first fetch removed
- refresh_token persisted to .env
- Cross-platform browser open

- [ ] **Step 1: Create the auth script**

Create `skills/mindlift/scripts/auth-feishu.mjs`:

```javascript
/**
 * auth-feishu.mjs
 * One-time OAuth flow to get a Feishu user_access_token.
 * Saves FEISHU_USER_ACCESS_TOKEN and FEISHU_REFRESH_TOKEN to .env.
 *
 * Usage: node skills/mindlift/scripts/auth-feishu.mjs
 *
 * Prerequisites:
 *   - Add http://localhost:3000/callback as redirect URI in Feishu app settings
 */

import { config } from 'dotenv';
import http from 'http';
import { readFile, writeFile } from 'fs/promises';
import { platform } from 'os';
import { exec } from 'child_process';

config();

const APP_ID = process.env.FEISHU_APP_ID;
const APP_SECRET = process.env.FEISHU_APP_SECRET;
const BASE_URL = (process.env.FEISHU_BASE_URL || 'https://open.feishu.cn').replace(/\/$/, '');
const REDIRECT_URI = 'http://localhost:3000/callback';

if (!APP_ID || !APP_SECRET) {
  console.error('FEISHU_APP_ID and FEISHU_APP_SECRET must be set in .env');
  process.exit(1);
}

const state = Math.random().toString(36).slice(2);
const authUrl = `${BASE_URL}/open-apis/authen/v1/index?redirect_uri=${encodeURIComponent(REDIRECT_URI)}&app_id=${APP_ID}&state=${state}`;

console.log('\nFeishu OAuth Authorization\n');
console.log('Opening browser... If it doesn\'t open, paste this URL manually:\n');
console.log(authUrl + '\n');

// Cross-platform browser open
const os = platform();
if (os === 'win32') exec(`start "" "${authUrl}"`);
else if (os === 'darwin') exec(`open "${authUrl}"`);
else exec(`xdg-open "${authUrl}"`);

function upsertEnvVar(envContent, key, value) {
  const re = new RegExp(`^${key}=.*$`, 'm');
  if (re.test(envContent)) {
    return envContent.replace(re, `${key}=${value}`);
  }
  return envContent.trimEnd() + `\n${key}=${value}`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:3000');
  if (url.pathname !== '/callback') return;

  const code = url.searchParams.get('code');
  const returnedState = url.searchParams.get('state');

  if (!code) { res.writeHead(400); res.end('Missing code parameter'); return; }
  if (returnedState !== state) { res.writeHead(400); res.end('State mismatch'); return; }

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<h2>Authorization successful! Return to your terminal.</h2><p>You can close this tab.</p>');
  server.close();

  console.log('Got authorization code, exchanging for token...');

  // Get app_access_token first
  const appTokenRes = await fetch(`${BASE_URL}/open-apis/auth/v3/app_access_token/internal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app_id: APP_ID, app_secret: APP_SECRET }),
  });
  const appTokenData = await appTokenRes.json();
  const appToken = appTokenData.app_access_token;

  if (!appToken) {
    console.error('Failed to get app_access_token:', JSON.stringify(appTokenData, null, 2));
    process.exit(1);
  }

  // Exchange code for user_access_token
  const tokenRes = await fetch(`${BASE_URL}/open-apis/authen/v1/oidc/access_token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${appToken}`,
    },
    body: JSON.stringify({ grant_type: 'authorization_code', code }),
  });
  const tokenData = await tokenRes.json();

  if (!tokenData.data?.access_token) {
    console.error('Token exchange failed:', JSON.stringify(tokenData, null, 2));
    process.exit(1);
  }

  const userToken = tokenData.data.access_token;
  const refreshToken = tokenData.data.refresh_token;
  const expiresIn = tokenData.data.expires_in;

  // Save to .env
  let envContent = await readFile('.env', 'utf-8').catch(() => '');
  envContent = upsertEnvVar(envContent, 'FEISHU_USER_ACCESS_TOKEN', userToken);
  if (refreshToken) {
    envContent = upsertEnvVar(envContent, 'FEISHU_REFRESH_TOKEN', refreshToken);
  }
  await writeFile('.env', envContent);

  console.log(`\nSuccess! user_access_token saved to .env`);
  console.log(`Expires in: ${expiresIn} seconds (~${Math.floor(expiresIn / 3600)}h)`);
  if (refreshToken) console.log('refresh_token also saved for future use.');
  console.log('\nYou can now use /mindlift to capture knowledge.\n');
});

server.listen(3000, () => {
  console.log('Waiting for authorization (local server on port 3000)...');
});
```

- [ ] **Step 2: Commit**

```bash
git add skills/mindlift/scripts/auth-feishu.mjs
git commit -m "feat: add Feishu OAuth auth script with refresh token support"
```

---

## Chunk 3: Skill Definition & Documentation

### Task 5: Create SKILL.md

**Files:**
- Create: `skills/mindlift/SKILL.md`

The core skill definition — this is the product. Follow the BananaPostCreator SKILL.md pattern (frontmatter + phased instructions with WAIT gates).

- [ ] **Step 1: Write SKILL.md**

Create `skills/mindlift/SKILL.md` with:
- Frontmatter: name, description, disable-model-invocation, metadata
- Role statement: "You are a knowledge capture assistant..."
- Step-by-step flow with WAIT gates at each confirmation point
- Category inference logic
- Supported markdown subset constraint
- Script resolution (Unix + Windows) with fallback
- Exit code handling instructions
- Error recovery instructions

Full content per the spec's SKILL.md Outline section. The skill must:
1. Ask "What would you like to capture?"
2. Infer category + propose title, confirm with user
3. Draft entry in supported markdown subset, show preview
4. Write local file with frontmatter
5. Run upload script, handle exit codes
6. Report URL or error

- [ ] **Step 2: Commit**

```bash
git add skills/mindlift/SKILL.md
git commit -m "feat: add MindLift skill definition"
```

---

### Task 6: Create GEMINI.md

**Files:**
- Create: `GEMINI.md`

Mirror SKILL.md content but without YAML frontmatter, starting with `# mindlift — Gemini CLI Extension`. Adjust tool references for Gemini CLI context.

- [ ] **Step 1: Write GEMINI.md**

Same flow as SKILL.md but:
- No frontmatter
- Opens with: `# mindlift — Gemini CLI Extension`
- Replace "AskUserQuestion" with "ask the user"
- Replace "Write tool" with "write the file"
- Replace "Bash tool" with "run the command"

- [ ] **Step 2: Commit**

```bash
git add GEMINI.md
git commit -m "feat: add Gemini CLI extension context file"
```

---

### Task 7: Create CLAUDE.md

**Files:**
- Create: `CLAUDE.md`

Project conventions for AI tools working in this repo.

- [ ] **Step 1: Write CLAUDE.md**

```markdown
# MindLift

Portable plugin for capturing knowledge from AI sessions to Feishu Wiki.

## Project Structure

- `skills/mindlift/SKILL.md` — Main skill definition
- `skills/mindlift/scripts/upload-to-feishu.ts` — Feishu API upload script
- `skills/mindlift/scripts/auth-feishu.mjs` — OAuth token flow
- `entries/{concepts,tutorials,inspirations}/` — Local knowledge entries
- `.feishu-nodes.json` — Wiki node token cache (git-ignored)

## Conventions

- Entry files use YAML frontmatter (title, category, created, feishu_url, tags)
- Categories: concept, tutorial, inspiration
- File naming: `entries/{category}/{slugified-title}.md`
- Supported markdown: ## h1, ### h2, #### h3, paragraphs, - bullets, ---, **bold**
- Scripts live under `skills/mindlift/scripts/`, not project root
- Platform manifests: .claude-plugin/, .cursor-plugin/, gemini-extension.json

## Commands

```bash
# Upload an entry to Feishu
npx tsx skills/mindlift/scripts/upload-to-feishu.ts entries/concepts/example.md

# Dry run (no API calls)
npx tsx skills/mindlift/scripts/upload-to-feishu.ts --dry-run entries/concepts/example.md

# Refresh Feishu OAuth token
node skills/mindlift/scripts/auth-feishu.mjs
```

## Environment

Credentials in `.env` (git-ignored). See `.env.example` for required variables.
Token expires in ~2h — re-run auth-feishu.mjs to refresh.
```

- [ ] **Step 2: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: add CLAUDE.md project conventions"
```

---

### Task 8: Create README.md

**Files:**
- Create: `README.md`

English-first, bilingual. Follow BananaPostCreator README pattern with:
- Title + tagline
- How it works (narrative)
- Installation (per-platform)
- Prerequisites (Feishu app setup)
- The 3-step flow
- What's Inside table
- Updating / License / Support

- [ ] **Step 1: Write README.md**

English section first, then Chinese section. Include:
- Mermaid flowchart showing: Ask → Categorize → Preview → Save → Upload
- Per-platform install commands (Claude Code, Cursor, Gemini CLI, OpenClaw, Codex, OpenCode)
- Feishu app setup steps (create app, enable permissions, add redirect URI, publish)
- `.env` setup with variable descriptions
- Skill trigger: `/mindlift` or describe a knowledge capture task

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs: add bilingual README with installation instructions"
```

---

## Chunk 4: Verification

### Task 9: End-to-end dry-run test

- [ ] **Step 1: Create a sample entry**

Write `entries/concepts/what-is-mcp.md`:
```markdown
---
title: 什么是MCP
category: concept
created: 2026-03-14T16:00:00+08:00
tags: [AI, protocol, tool-use]
---

## 一句话定义

**MCP** (Model Context Protocol) 是一个开放协议，让AI模型能够连接外部工具和数据源。

### 核心要点

- 由Anthropic在2024年底发布
- 类似AI世界的**USB接口** — 统一了模型与工具的连接方式
- 支持工具调用、资源读取、提示词模板三种能力

---

### 为什么重要

MCP让AI从「只能聊天」变成「能做事」。通过MCP，AI可以读文件、查数据库、调用API — 不再局限于训练数据。
```

- [ ] **Step 2: Run dry-run**

```bash
cd C:/Users/racwang/hoopy/MindLift && npx tsx skills/mindlift/scripts/upload-to-feishu.ts --dry-run entries/concepts/what-is-mcp.md
```

Expected output:
```
[DRY RUN] Concepts/什么是MCP
  Category: concept → Concepts
  Blocks: N
    h1
    text
    h2
    bullet
    bullet
    bullet
    divider
    h2
    text
```

- [ ] **Step 3: Verify all files exist**

```bash
ls -la .claude-plugin/plugin.json .cursor-plugin/plugin.json gemini-extension.json skills/mindlift/SKILL.md skills/mindlift/scripts/upload-to-feishu.ts skills/mindlift/scripts/auth-feishu.mjs GEMINI.md CLAUDE.md README.md package.json .gitignore .env.example
```

All files should exist.

- [ ] **Step 4: Keep the sample entry, final commit**

```bash
git add entries/concepts/what-is-mcp.md
git commit -m "feat: add sample MCP concept entry for verification"
```
