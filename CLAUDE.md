# Embedder

Multi-agent Claude Code orchestrator Electron app with deep observability.

## Common Commands

```bash
# Install dependencies
npm install

# Build main + preload (TypeScript → CJS)
npx tsc -p tsconfig.main.json && npx tsc -p tsconfig.preload.json

# Build renderer (Vite)
npx vite build

# Dev mode (all three + electron)
npm run dev:electron

# Type-check all targets
npx tsc -p tsconfig.main.json --noEmit && npx tsc -p tsconfig.preload.json --noEmit && npx tsc --noEmit
```

## Architecture

- **Electron main** (`src/main/`) — spawns `claude` CLI processes with `--output-format stream-json --verbose --dangerously-skip-permissions`, parses NDJSON stream, emits structured `AgentUIEvent`s over IPC
- **Preload** (`src/preload/`) — `contextBridge` exposing `window.embedder` API. Compiles to CJS via `tsconfig.preload.json`
- **Renderer** (`src/renderer/`) — React 19 + Zustand 5 + Tailwind 3.4, bundled by Vite. Dashboard grid view → click into AgentDetail
- **Shared types** (`src/shared/types.ts`) — used by all three targets

Each agent gets its own **git worktree** (`git worktree add`) with a branch named `embedder/<slug>-<uuid8>`. Worktrees live in `<repo>/.worktrees/`. Preserved after completion for review/merge.

## Key Patterns

- Three separate tsconfig files: `tsconfig.json` (renderer, noEmit), `tsconfig.main.json` (CJS, outDir dist/main), `tsconfig.preload.json` (CJS, outDir dist/preload)
- Main/preload `rootDir` is `src` (not `src/main`) so they can import from `../shared/types`. Output lands at `dist/main/main/`, `dist/preload/preload/`
- `package.json` `"main"` points to `dist/main/main/index.js`
- Preload path from main: `path.join(__dirname, '..', '..', 'preload', 'preload', 'index.js')`
- Renderer tsconfig includes `src/preload/types.d.ts` for `Window.embedder` typing
- Agent events flow: claude CLI stdout → NDJSON parse → `AgentUIEvent` → IPC `agent:event` → Zustand store

## Important Notes

- `claude --output-format stream-json` requires `--verbose` flag or it errors
- `process.cwd()` doesn't exist in renderer — use IPC `repo:root` to resolve git roots
- The `AgentEventPayload.event` type in shared types is `ClaudeStreamMessage` but the actual IPC payload is `AgentUIEvent` (transformed by main process) — cast through `unknown` at the boundary
- Don't add `"type": "module"` to package.json — main/preload compile to CJS and would break
- `.worktrees/` is gitignored
