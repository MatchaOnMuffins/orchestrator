<div align="center">

# Orchestrator

**Run multiple Claude Code agents in parallel, each in its own isolated git worktree.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Electron](https://img.shields.io/badge/Electron-35-47848F.svg)](https://www.electronjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)

![Orchestrator running 4 agents simultaneously](assets/orchestrator.png)

</div>

---

Orchestrator is a desktop application that lets you spin up multiple [Claude Code](https://claude.com/product/claude-code) instances against the same repository simultaneously. Each agent works in its own git branch and worktree, so they never step on each other.

## Features

- **Parallel agents** — run 1-10 Claude Code instances side by side
- **Isolated worktrees** — each agent gets its own `git worktree` and branch, created automatically on first message
- **Bidirectional streaming** — agents stay alive between turns; send follow-up messages anytime
- **Tmux-like layout** — auto-arranging pane grid (1, 2, 2x2) with tab switching
- **Deep observability** — every tool call, file modification, token count, and cost in real time
- **Per-agent file explorer** — browse each agent's worktree to see what changed
- **Session persistence** — close and reopen; agents resume exactly where they left off
- **Lazy initialization** — create empty panes first, worktree only provisioned when you send the first task

## Quick start

### Prerequisites

- **Node.js 18+**
- **[Claude Code CLI](https://www.npmjs.com/package/@anthropic-ai/claude-code)** installed and authenticated
- A **git repository** to work in

### Install

```bash
git clone https://github.com/MatchaOnMuffins/orchestrator.git
cd orchestrator
npm install
```

### Run

```bash
npm run dev:electron
```

This starts the Vite dev server, TypeScript watchers for main and preload, and Electron concurrently.

## Usage

| Step | Action |
|------|--------|
| 1 | Open a project folder (native OS dialog, validates it's a git repo) |
| 2 | Click **+ New** to create an empty agent pane |
| 3 | Type a task in the input bar and press Enter |
| 4 | A worktree and Claude process are created automatically |
| 5 | Watch tool calls stream in real time with expandable details |
| 6 | Send follow-up messages — agents stay alive between turns |
| 7 | Create more agents — panes tile automatically |

**Keyboard & controls:**
- Click tabs to focus/unfocus panes
- Trash icon deletes an agent (removes worktree and branch)
- Folder icon toggles the per-agent file explorer
- Abort button stops a running agent mid-task

## How it works

```
┌─────────────────────────────────────────────────────┐
│  project  [Agent 1] [Agent 2] [Agent 3]    + New   │
├────────────────────────┬────────────────────────────┤
│  Agent 1               │  Agent 2                   │
│  orchestrator/auth-... │  orchestrator/api-...      │
│                        │                            │
│  ▸ Read  src/auth.ts   │  I'll refactor the API     │
│  ▸ Edit  src/auth.ts   │  endpoints to use...       │
│  ▸ Bash  npm test      │  ▸ Read  src/api/v2.ts     │
│                        │                            │
│  [Send a message...]   │  [Send a message...]       │
└────────────────────────┴────────────────────────────┘
```

Each agent communicates with the Claude CLI via bidirectional NDJSON streaming (`--input-format stream-json --output-format stream-json`). The main process parses the stream, extracts tool calls, text, and metadata, and forwards structured events to the React frontend over IPC.

Worktrees are created under `<repo>/.worktrees/orchestrator/<name>-<id>`. State is persisted to `<repo>/.orchestrator/state.json`, including full conversation history and session IDs. On reopen, agents are restored with `--resume` so Claude retains its full context.

## Architecture

```
src/
├── main/                 # Electron main process
│   ├── index.ts          # Window, app lifecycle
│   ├── agent-manager.ts  # Claude CLI process management, NDJSON parsing
│   └── ipc-handlers.ts   # IPC bridge, persistence, filesystem
├── preload/              # Electron preload (CJS)
│   ├── index.ts          # contextBridge → window.orchestrator
│   └── types.d.ts        # TypeScript declarations
├── renderer/             # React frontend (Vite)
│   ├── App.tsx           # Project picker + layout shell
│   ├── store/            # Zustand store (agents, panes, events)
│   ├── hooks/            # IPC event listener
│   └── components/       # AgentStrip, PaneGrid, AgentPane, etc.
└── shared/
    └── types.ts          # Shared types across all targets
```

## Build

```bash
# Type-check
npx tsc -p tsconfig.main.json --noEmit
npx tsc -p tsconfig.preload.json --noEmit
npx tsc --noEmit

# Production build
npx tsc -p tsconfig.main.json
npx tsc -p tsconfig.preload.json
npx vite build
```

## Tech stack

| Component | Technology |
|-----------|-----------|
| Desktop shell | Electron 35 |
| Frontend | React 19 |
| State | Zustand 5 |
| Styling | Tailwind CSS 3.4 |
| Bundler | Vite 6 |
| Language | TypeScript 5 |
| Icons | Lucide React |

## Contributing

Contributions are welcome. Please open an issue first to discuss what you'd like to change.

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes
4. Push to the branch
5. Open a Pull Request

## License

[MIT](LICENSE)
