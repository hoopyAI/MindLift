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
