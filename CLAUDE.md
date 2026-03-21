# Orchestrator

Multi-agent Claude Code orchestrator Electron app with deep observability.

## Common Commands

```bash
npm install                  # Install dependencies
npm run dev:electron         # Dev mode (Vite + tsc watchers + Electron)
npm run build                # Build all targets (main + preload + renderer)

# Build individual targets
npx tsc -p tsconfig.main.json       # Main → dist/main/main/
npx tsc -p tsconfig.preload.json    # Preload → dist/preload/preload/
npx vite build                      # Renderer → dist/renderer/

# Type-check all targets (no emit)
npx tsc -p tsconfig.main.json --noEmit && npx tsc -p tsconfig.preload.json --noEmit && npx tsc --noEmit

# Package for distribution (output: release/)
npm run package          # current platform
npm run package:mac      # macOS (.dmg + .zip)
npm run package:win      # Windows (NSIS + .zip)
npm run package:linux    # Linux (AppImage + .deb)
```

## File Structure

```
src/
├── main/                        # Electron main process (CJS)
│   ├── index.ts                 # App init, window creation, shell env inheritance
│   ├── agent-manager.ts         # Agent lifecycle, worktree mgmt, NDJSON stream parsing (~690 lines)
│   └── ipc-handlers.ts          # 20+ IPC handlers, state persistence, git ops (~306 lines)
├── preload/                     # Context bridge (CJS)
│   ├── index.ts                 # 27 methods on window.orchestrator
│   └── types.d.ts               # OrchestratorAPI type declarations for renderer
├── renderer/                    # React UI (ESM, Vite)
│   ├── App.tsx                  # Root: project picker, top bar, layout
│   ├── main.tsx                 # React 19 entry
│   ├── index.html               # Loads Inter + JetBrains Mono fonts
│   ├── styles/index.css         # Tailwind directives, custom scrollbar, animations
│   ├── hooks/use-agent-events.ts # IPC event subscription → store
│   ├── store/
│   │   ├── agent-store.ts       # Zustand store: agents, panes, settings, persistence (~688 lines)
│   │   └── pane-layout.ts       # Binary tree pane operations, 5 layout presets (~197 lines)
│   └── components/
│       ├── AgentPane.tsx         # Main pane: header, conversation, input, handoff buttons
│       ├── AgentStrip.tsx        # Tab bar with status dots, archive dropdown
│       ├── PaneGrid.tsx          # Recursive binary tree renderer with draggable dividers
│       ├── ConversationView.tsx  # Message display with collapsible tool calls
│       ├── ToolCallViewer.tsx    # Tool input/output with JSON highlighting
│       ├── FileActivity.tsx      # Right sidebar: cross-agent file tree, overlap detection
│       ├── FileExplorer.tsx      # Per-agent file tree (demoted, ambient context)
│       ├── CommitBox.tsx         # Per-agent git stage/commit UI (hidden by default)
│       ├── SettingsModal.tsx     # Env vars, model, editor, terminal, toggles
│       ├── DeleteModal.tsx       # Confirmation for agent deletion
│       └── TutorialOverlay.tsx   # 6-step onboarding with spotlight effect
└── shared/
    └── types.ts                 # All TypeScript types shared across targets (~306 lines)
```

## Architecture

- **Electron main** (`src/main/`) — spawns `claude` CLI with `--output-format stream-json --input-format stream-json --verbose --dangerously-skip-permissions`, parses NDJSON stream, emits `AgentUIEvent`s over IPC
- **Preload** (`src/preload/`) — `contextBridge` exposing `window.orchestrator` API (CJS)
- **Renderer** (`src/renderer/`) — React 19 + Zustand 5 + Tailwind 3.4, bundled by Vite. Tmux-like pane layout
- **Shared types** (`src/shared/types.ts`) — used by all three targets

### Agent lifecycle
1. User clicks "+ New" → empty pane appears (no worktree, no process)
2. User types first message → worktree created (`git worktree add -b orchestrator/<slug>-<uuid8>`), process spawns, message sent
3. Agent name auto-derived from prompt, color auto-assigned from `AGENT_COLORS` palette
4. Agent stays alive between turns via bidirectional stdin/stdout streaming
5. User can send follow-up messages at any time
6. Interrupt (SIGINT) → process exits, respawns with `--resume` on next message
7. Delete (trash icon) → SIGTERM/SIGKILL, removes worktree + branch, clears state

Each agent gets its own **git worktree** at `<repo>/.worktrees/orchestrator/<slug>-<uuid8>`. Fork commit (merge-base) is tracked for accurate diffs.

### Bidirectional streaming
- Agents use `--input-format stream-json` for persistent processes (not one-shot `-p`)
- Send messages by writing to stdin: `{"type":"user","message":{"role":"user","content":[{"type":"text","text":"..."}]}}`
- Process stays alive until aborted or deleted
- `--resume <sessionId>` used when restoring agents from saved state

### State persistence
- Project state saved to `<repo>/.orchestrator/state.json`
- Stores: agent configs, session IDs, full conversation history, costs, files modified
- Images saved to `<repo>/.orchestrator/images/<uuid>.{png,jpg}` (base64 on disk, filePath in state)
- On project reopen: agents restored with `--resume` to reconnect Claude's context
- Settings stored globally at `~/.orchestrator/settings.json` (not per-repo)

### Event flow
```
claude CLI stdout → NDJSON line buffer → JSON parse → AgentUIEvent → IPC agent:event → useAgentEvents hook → Zustand store
```

Event types: `system` (init/session ID), `assistant` (streaming text + tool calls), `result` (turn completion with usage stats)

### Agent ID lifecycle
1. `createAgent()` assigns local placeholder ID: `local-<timestamp>-<random>`
2. `sendMessage()` spawns process, main returns real UUID
3. Store swaps placeholder → real ID in agents map, focusedAgentIds, and paneLayout tree

### Pane layout
Binary tree (`PaneNode`): each node is either a `leaf` (agentId) or a `split` (direction + ratio + two children). 5 presets: `tiled`, `main-vertical`, `main-horizontal`, `even-horizontal`, `even-vertical`. All mutations are immutable.

## Key Patterns

### Build system
- Three tsconfig files: `tsconfig.json` (renderer, noEmit), `tsconfig.main.json` (CJS → dist/main), `tsconfig.preload.json` (CJS → dist/preload)
- Main/preload `rootDir` is `src` (not `src/main`) so they can import from `../shared/types` — output lands at `dist/main/main/`, `dist/preload/preload/`
- `package.json` `"main"` → `dist/main/main/index.js`
- Preload path from main: `path.join(__dirname, '..', '..', 'preload', 'preload', 'index.js')`
- Renderer tsconfig includes `src/preload/types.d.ts` for `Window.orchestrator` typing
- Path alias `@shared/*` resolves to `src/shared/` in all configs

### Styling
- All hex values — **no Tailwind color classes**
- Background: `#0f0d16` (space-indigo dark), Surfaces: `#1a1726`
- Borders: `#2c2640` (dusty-grape)
- Accent/active: `#00cccc` (cyan), Focus rings: `#000000`
- Tool accents: `#87ceeb` (pale-sky)
- Errors: `#ff6b9d` (pink), Text: `#ffffff`
- Agent colors: 10-color palette in `AGENT_COLORS` array (`shared/types.ts`)
- Fonts: Inter (UI), JetBrains Mono (code) — loaded from Google Fonts

### Dependencies
- **Runtime:** react 19, react-dom 19, zustand 5, lucide-react (icons)
- **Dev:** electron 35, electron-builder 26, typescript 5.7, vite 6, tailwindcss 3.4, concurrently, wait-on

## Important Notes

### Will break if you don't know this
- `claude --output-format stream-json` **requires** `--verbose` flag or CLI errors
- Don't add `"type": "module"` to package.json — main/preload compile to CJS
- `process.cwd()` doesn't exist in renderer — use IPC `repo:root` or `dialog:pick-folder`
- Must clear `currentToolCall` on `completed` and `error` events or the tool spinner persists forever
- Don't hardcode `--model` — users may be on Bedrock/Vertex with different model IDs

### Type boundary gotcha
- `AgentEventPayload.event` type in shared types is `ClaudeStreamMessage` but the actual IPC payload is `AgentUIEvent` (transformed by main process) — cast through `unknown` at the boundary

### Environment
- Packaged app uses `zsh -ilc 'env'` at startup to inherit the user's full shell environment (PATH, AWS_PROFILE, CLAUDE_CODE_USE_BEDROCK, etc.) — Finder launches with minimal env
- Startup checks for `claude` CLI; shows native error dialog if not found

### Runtime paths
- `.worktrees/` and `.orchestrator/` are gitignored and created at runtime
- electron-builder config is in `package.json` `"build"` field; output goes to `release/`

### File tracking
- `agent-manager.ts` detects tool names (`Edit`, `Write`, `MultiEdit`, `Bash`) to track modified files
- After each turn, runs `git diff --name-only <forkCommit>` to reconcile actual changes
- `normalizeWorktreePath()` in shared types strips worktree prefix for cross-agent file comparison

## Design Principles

- **Command center, not IDE.** Dispatch agents, monitor progress, hand off to real dev tools. (Air traffic control: see all planes at once, don't build a better cockpit.)
- **Build what only the orchestrator can do:** cross-agent awareness. Don't replicate editors/terminals.
- **CommitBox** hidden by default — agents already commit as they work.
- **FileExplorer** kept but demoted — ambient context, not primary feature.
- **No raw file viewer** — diffs are what users need. If we add viewing, use Monaco.

## Future Work

- **Conflict prediction + resolution:** Diff two agents' versions of same file, detect overlapping vs non-overlapping changes, "Rebase against" action
- **Monaco diff modal:** Inline syntax-highlighted diff viewer for modified files
