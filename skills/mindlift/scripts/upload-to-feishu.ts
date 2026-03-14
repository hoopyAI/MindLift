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
    console.error('Token expired or invalid. Run: node skills/mindlift/scripts/auth-feishu.mjs');
    process.exit(2);
  }
  return data;
}

// ─── Token management (auto-refresh) ──────────────────────────────────────

async function updateEnv(updates: Record<string, string>) {
  let content = existsSync('.env') ? readFileSync('.env', 'utf-8') : '';
  for (const [key, value] of Object.entries(updates)) {
    if (content.includes(`${key}=`)) {
      content = content.replace(new RegExp(`${key}=.*`), `${key}=${value}`);
    } else {
      content += `\n${key}=${value}`;
    }
  }
  await fs.writeFile('.env', content, 'utf-8');
}

async function getAppToken(): Promise<string> {
  const res = await fetch(`${BASE_URL}/open-apis/auth/v3/app_access_token/internal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app_id: APP_ID, app_secret: APP_SECRET }),
  });
  const data = await res.json() as any;
  if (!data.app_access_token) throw new Error(`App token failed: ${JSON.stringify(data)}`);
  return data.app_access_token;
}

async function refreshAccessToken(refreshToken: string): Promise<string> {
  const appToken = await getAppToken();
  const res = await fetch(`${BASE_URL}/open-apis/authen/v1/oidc/refresh_access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${appToken}` },
    body: JSON.stringify({ grant_type: 'refresh_token', refresh_token: refreshToken }),
  });
  const data = await res.json() as any;
  if (!data.data?.access_token) {
    throw new Error(`Token refresh failed: ${JSON.stringify(data)}\nRun: node skills/mindlift/scripts/auth-feishu.mjs`);
  }
  const newAccess = data.data.access_token;
  const newRefresh = data.data.refresh_token;
  const expiresAt = Math.floor(Date.now() / 1000) + data.data.expires_in - 300;

  await updateEnv({
    FEISHU_USER_ACCESS_TOKEN: newAccess,
    FEISHU_USER_REFRESH_TOKEN: newRefresh,
    FEISHU_TOKEN_EXPIRES_AT: String(expiresAt),
  });
  process.env.FEISHU_USER_ACCESS_TOKEN = newAccess;
  process.env.FEISHU_USER_REFRESH_TOKEN = newRefresh;
  process.env.FEISHU_TOKEN_EXPIRES_AT = String(expiresAt);

  console.error('Token auto-refreshed');
  return newAccess;
}

async function getToken(): Promise<string> {
  const userToken = process.env.FEISHU_USER_ACCESS_TOKEN;
  const expiresAt = parseInt(process.env.FEISHU_TOKEN_EXPIRES_AT ?? '0');
  const refreshToken = process.env.FEISHU_USER_REFRESH_TOKEN;
  const now = Math.floor(Date.now() / 1000);

  // Token still valid
  if (userToken && expiresAt > now) return userToken;

  // Token expired but we have a refresh token — auto-refresh
  if (refreshToken) return await refreshAccessToken(refreshToken);

  // No refresh token — require manual auth
  console.error('No valid token. Run: node skills/mindlift/scripts/auth-feishu.mjs');
  process.exit(2);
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

// block_type: 2=text, 3=h1, 4=h2, 5=h3, 12=bullet, 22=divider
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
    const typeNames: Record<number, string> = { 2: 'text', 3: 'h1', 4: 'h2', 5: 'h3', 12: 'bullet', 22: 'divider' };
    console.log(`[DRY RUN] ${feishuFolder}/${title}`);
    console.log(`  Category: ${category} → ${feishuFolder}`);
    console.log(`  Blocks: ${blocks.length}`);
    for (const b of blocks) {
      const bt = (b as any).block_type;
      console.log(`    ${typeNames[bt] ?? `type-${bt}`}`);
    }
    process.exit(0);
  }

  // Validate env
  if (!APP_ID || !APP_SECRET) {
    console.error('FEISHU_APP_ID and FEISHU_APP_SECRET required in .env');
    process.exit(1);
  }
  if (!SPACE_ID) {
    console.error('FEISHU_WIKI_SPACE_ID required in .env');
    process.exit(1);
  }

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
