# Orchestrator

A desktop app for running multiple Claude Code agents in parallel, each in its own isolated git worktree. Built with Electron, React, and TypeScript.

![Orchestrator running 4 agents simultaneously](assets/orchestrator.png)

## What it does

Orchestrator lets you spin up multiple Claude Code instances against the same repository simultaneously. Each agent works in its own git branch and worktree, so they never conflict with each other.

- **Tmux-like pane layout** — view 1-4 agents side by side with auto-arranging grid
- **Bidirectional streaming** — agents stay alive between turns; send follow-up messages anytime
- **Isolated worktrees** — each agent gets its own `git worktree` branch, created on first message
- **Deep observability** — see every tool call, file modification, token count, and cost in real time
- **Per-agent file explorer** — browse each agent's worktree to see what changed
- **Session persistence** — close and reopen the app; agents resume where they left off via `--resume`
- **Lazy initialization** — create empty agent panes, worktree only created when you send the first message

## Getting started

### Prerequisites

- Node.js 18+
- [Claude Code CLI](https://www.npmjs.com/package/@anthropic-ai/claude-code) installed globally
- A git repository to work in

### Install and run

```bash
git clone git@github.com:MatchaOnMuffins/orchestrator.git
cd orchestrator
npm install
npm run dev:electron
```

This starts Vite (renderer), TypeScript watchers (main + preload), and Electron concurrently.

### Usage

1. **Open a project** — native folder picker, validates it's a git repo
2. **Create an agent** — click "+ New", an empty pane appears
3. **Give it a task** — type in the pane's input bar, hit Enter
4. A worktree and Claude process are created automatically
5. **Watch it work** — tool calls stream in real time with expandable details
6. **Send follow-ups** — agents stay alive, type another message anytime
7. **Run multiple** — create more agents, they tile automatically (up to 4 panes)

Click agent tabs to focus/unfocus panes. Use the trash icon to delete an agent (removes the worktree and branch). Use the folder icon to browse an agent's worktree files.

## Architecture

```
src/
├── main/                 # Electron main process
│   ├── index.ts          # Window creation, app lifecycle
│   ├── agent-manager.ts  # Spawns claude CLI, NDJSON parsing, bidirectional I/O
│   └── ipc-handlers.ts   # IPC bridge, state persistence, file system access
├── preload/
│   ├── index.ts          # contextBridge → window.orchestrator API
│   └── types.d.ts        # TypeScript declarations for the bridge
├── renderer/             # React app (Vite)
│   ├── App.tsx           # Project picker + main layout
│   ├── store/            # Zustand state management
│   ├── hooks/            # IPC event listener hook
│   └── components/
│       ├── AgentStrip.tsx       # Tab bar for switching agents
│       ├── PaneGrid.tsx         # Auto-layout grid (1-4 panes)
│       ├── AgentPane.tsx        # Single agent: header + conversation + input
│       ├── ConversationView.tsx # Message stream with inline tool calls
│       ├── FileExplorer.tsx     # Lazy-loading worktree file tree
│       └── ToolCallViewer.tsx   # Detailed tool call inspector
└── shared/
    └── types.ts          # Types shared across all three targets
```

**Key design decisions:**

- Claude CLI spawned with `--input-format stream-json --output-format stream-json` for persistent bidirectional communication
- Each agent's worktree created on first message, not on agent creation (lazy init)
- Agent ID swaps from local placeholder to real CLI-assigned ID after spawn
- State persisted to `<project>/.orchestrator/state.json` with full conversation history and session IDs
- Restored agents use `--resume <sessionId>` so Claude remembers the full conversation context

## Build

```bash
# Type-check all targets
npx tsc -p tsconfig.main.json --noEmit
npx tsc -p tsconfig.preload.json --noEmit
npx tsc --noEmit

# Build for production
npx tsc -p tsconfig.main.json && npx tsc -p tsconfig.preload.json && npx vite build
```

## Tech stack

- **Electron** — desktop shell
- **React 19** — UI
- **Zustand 5** — state management
- **Tailwind CSS 3.4** — styling
- **Vite 6** — renderer bundler
- **TypeScript 5** — everything
- **Lucide React** — icons

## License

MIT
