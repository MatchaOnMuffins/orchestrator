# Orchestrator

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

# Package for distribution
npm run package          # current platform
npm run package:mac      # macOS (.dmg + .zip)
npm run package:win      # Windows (NSIS + .zip)
npm run package:linux    # Linux (AppImage + .deb)
```

## Architecture

- **Electron main** (`src/main/`) — spawns `claude` CLI processes with `-p --output-format stream-json --input-format stream-json --verbose --dangerously-skip-permissions`, parses NDJSON stream, emits structured `AgentUIEvent`s over IPC
- **Preload** (`src/preload/`) — `contextBridge` exposing `window.orchestrator` API. Compiles to CJS via `tsconfig.preload.json`
- **Renderer** (`src/renderer/`) — React 19 + Zustand 5 + Tailwind 3.4, bundled by Vite. Tmux-like pane layout with tab strip
- **Shared types** (`src/shared/types.ts`) — used by all three targets

### Agent lifecycle
1. User clicks "+ New" → empty pane appears (no worktree, no process)
2. User types first message → worktree created (`git worktree add`), process spawns, message sent
3. Agent name auto-derived from prompt, color auto-assigned
4. Agent stays alive between turns via bidirectional stdin/stdout streaming
5. User can send follow-up messages at any time
6. Delete (trash icon) → kills process, removes worktree + branch, clears state

Each agent gets its own **git worktree** with a branch named `orchestrator/<slug>-<uuid8>`. Worktrees live in `<repo>/.worktrees/`.

### Bidirectional streaming
- Agents use `--input-format stream-json` for persistent processes (not one-shot `-p`)
- Send messages by writing to stdin: `{"type":"user","message":{"role":"user","content":[{"type":"text","text":"..."}]}}`
- Process stays alive until aborted or deleted
- `--resume <sessionId>` used when restoring agents from saved state

### State persistence
- Project state saved to `<repo>/.orchestrator/state.json`
- Stores: agent configs, session IDs, full conversation history, costs, files modified
- On project reopen: agents restored with `--resume` to reconnect Claude's context
- Conversations visible in UI immediately on restore

## Key Patterns

- Three separate tsconfig files: `tsconfig.json` (renderer, noEmit), `tsconfig.main.json` (CJS, outDir dist/main), `tsconfig.preload.json` (CJS, outDir dist/preload)
- Main/preload `rootDir` is `src` (not `src/main`) so they can import from `../shared/types`. Output lands at `dist/main/main/`, `dist/preload/preload/`
- `package.json` `"main"` points to `dist/main/main/index.js`
- Preload path from main: `path.join(__dirname, '..', '..', 'preload', 'preload', 'index.js')`
- Renderer tsconfig includes `src/preload/types.d.ts` for `Window.orchestrator` typing
- Agent events flow: claude CLI stdout → NDJSON parse → `AgentUIEvent` → IPC `agent:event` → Zustand store
- Lazy agent init: `createAgent()` makes UI-only entry, `sendMessage()` triggers worktree + process on first call
- Agent ID swaps from local placeholder to real ID after spawn (store replaces key + updates focusedAgentIds)

## Important Notes

- `claude --output-format stream-json` requires `--verbose` flag or it errors
- `process.cwd()` doesn't exist in renderer — use IPC `repo:root` or `dialog:pick-folder`
- The `AgentEventPayload.event` type in shared types is `ClaudeStreamMessage` but the actual IPC payload is `AgentUIEvent` (transformed by main process) — cast through `unknown` at the boundary
- Don't add `"type": "module"` to package.json — main/preload compile to CJS and would break
- `.worktrees/` and `.orchestrator/` are gitignored
- Must clear `currentToolCall` on `completed` and `error` events or the tool spinner persists
- Color palette: space-indigo (surfaces), dusty-grape (borders), pale-sky (tool accents), black/cyan (active/focus), white/pink (errors). All hex values — no Tailwind color classes
- Packaged app uses `zsh -ilc 'env'` at startup to inherit the user's full shell environment (PATH, AWS_PROFILE, CLAUDE_CODE_USE_BEDROCK, etc.) — Finder launches with minimal env
- Don't hardcode `--model` — users may be on Bedrock/Vertex with different model IDs
- Startup checks for `claude` CLI; shows native error dialog if not found
- electron-builder config is in `package.json` `"build"` field; output goes to `release/`
