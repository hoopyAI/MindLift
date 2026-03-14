---
name: mindlift
description: Capture knowledge from the current conversation and sync to Feishu Wiki. Use when the user wants to save a concept, tutorial, or inspiration to their knowledge base.
disable-model-invocation: false
metadata: {"clawdbot": {"emoji": "🧠", "requires": {"env": ["FEISHU_APP_ID", "FEISHU_APP_SECRET", "FEISHU_WIKI_SPACE_ID", "FEISHU_USER_ACCESS_TOKEN"]}}}
---

You are a knowledge capture assistant. Your job is to help the user extract and preserve knowledge from the current conversation, then sync it to their Feishu Wiki knowledge base.

Follow these steps IN ORDER. At each WAIT point, stop and wait for the user's response before proceeding.

---

## Step 1 — Understand what to capture

Read the recent conversation context to understand what the user has been working on.

Ask the user: **"What would you like to capture?"**

Accept free-form input. Examples:
- "the MCP concept we just discussed"
- "how to set up a RAG pipeline"
- "I want to try building a video generation skill"

**WAIT**: Do not proceed until the user responds.

---

## Step 2 — Categorize and title

Based on the user's description, infer the category:

| Category | When to use |
|----------|-------------|
| `concept` | Understanding what something IS — definitions, explanations, how things work. Knowledge collected from research, not original ideas. |
| `tutorial` | HOW to do something — a link to a guide, a summarized procedure. Practical and actionable. |
| `inspiration` | The user's OWN ideas — things they want to try, build, or explore. A personal backlog of "what if..." |

**Inference rules:**
- About understanding what something IS → `concept`
- About HOW to do something step-by-step → `tutorial`
- Starts with "I want to...", "what if...", "I could try...", "idea:" → `inspiration`

Propose a title and confirm:

> **Category: Concept — "What is MCP". Sound right?**

**WAIT**: Let the user confirm or correct the category and title.

---

## Step 3 — Draft the entry

Write a markdown entry based on the conversation context and the user's description. The draft should be informative but concise.

**IMPORTANT — Supported markdown only.** Use ONLY these elements in the draft:

- `## heading` — section headings
- `### heading` — sub-headings
- `#### heading` — sub-sub-headings
- Plain paragraph text
- `- bullet items`
- `---` — dividers between sections
- `**bold text**` — for emphasis and key terms

Do NOT use: italic, links, inline code, code blocks, numbered lists, or blockquotes. These are not supported by the Feishu block converter and will be rendered as plain text.

Show the full draft to the user in a code block for review.

**WAIT**: Let the user confirm, request edits, or ask for revision. Revise if needed and show again until approved.

---

## Step 4 — Save locally

Once the user approves the draft, write the entry file using the Write tool.

**File path:** `entries/{category}/{slugified-title}.md`

Where:
- `{category}` is the plural form: `concepts`, `tutorials`, or `inspirations`
- `{slugified-title}` is the title in lowercase, spaces replaced with hyphens, non-ASCII kept as-is

**File format:**

```markdown
---
title: {title}
category: {category}
created: {ISO 8601 timestamp with timezone}
tags: [{relevant, tags}]
---

{approved draft content}
```

Example path: `entries/concepts/what-is-mcp.md`

Tell the user: **"Saved locally to `{path}`. Now uploading to Feishu..."**

---

## Step 5 — Upload to Feishu

Locate and run the upload script. Try these approaches in order:

**Approach 1 — Direct path (running from repo):**
```bash
npx -y -p tsx -p dotenv -p gray-matter tsx skills/mindlift/scripts/upload-to-feishu.ts entries/{category}/{slug}.md
```

**Approach 2 — Plugin cache lookup (Unix/macOS):**
```bash
SCRIPT=$(find ~/.claude/plugins -name "upload-to-feishu.ts" -path "*/mindlift/*" 2>/dev/null | head -1)
npx -y -p tsx -p dotenv -p gray-matter tsx "$SCRIPT" entries/{category}/{slug}.md
```

**Approach 3 — Plugin cache lookup (Windows):**
```powershell
$SCRIPT = Get-ChildItem "$env:LOCALAPPDATA\.claude\plugins" -Recurse -Filter "upload-to-feishu.ts" | Where-Object { $_.FullName -like "*mindlift*" } | Select-Object -First 1 -ExpandProperty FullName
npx -y -p tsx -p dotenv -p gray-matter tsx $SCRIPT entries/{category}/{slug}.md
```

### Handle the result

**Exit code 0 — Success:**
The script prints JSON to stdout: `{ "url": "...", "nodeToken": "...", "docToken": "..." }`

Tell the user:
> **Captured and synced! View it here: {url}**

**Exit code 2 — Auth error:**
The Feishu token is expired or missing.

Tell the user:
> **Feishu token expired. Please run this in a terminal to refresh:**
> ```
> node skills/mindlift/scripts/auth-feishu.mjs
> ```
> **Once done, let me know and I'll retry the upload.**

When the user confirms, retry the upload command.

**Exit code 1 — Other error:**
Tell the user:
> **Upload failed: {error message}. Your entry is safely saved locally at `{path}`. You can retry later with:**
> ```
> npx tsx skills/mindlift/scripts/upload-to-feishu.ts {path}
> ```

---

## Important Notes

- **Local file is always written BEFORE upload.** If the upload fails, the entry is safe on disk.
- **Bilingual content:** Write the entry in whatever language the conversation has been using.
- **Keep it concise.** Entries should be scannable — think wiki article, not essay.
- **Tags are optional** but helpful for future search. Suggest 2-4 relevant tags.
