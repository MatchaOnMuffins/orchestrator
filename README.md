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

Orchestrator is a desktop application for running multiple [Claude Code](https://claude.com/product/claude-code) instances against the same repository at the same time. Each agent gets its own git worktree and branch, so they never conflict. You can watch all agents work in real time, send follow-up messages, and pick up exactly where you left off between sessions.

## Quick Start

### Prerequisites

- **Node.js 18+**
- **[Claude Code CLI](https://www.npmjs.com/package/@anthropic-ai/claude-code)** installed globally and authenticated
- A **git repository** to work in

### Install and Run

```bash
# Clone and install
git clone https://github.com/MatchaOnMuffins/orchestrator.git
cd orchestrator
npm install

# Start in development mode (Vite + TypeScript watchers + Electron)
npm run dev:electron
```

The app opens a folder picker. Select any git repository, then start creating agents.

### Create Your First Agent

```
1. Click "+ New" in the top bar        → empty pane appears
2. Type a task: "Add input validation   → worktree created on branch
   to the signup form"                     orchestrator/add-input-validation-a1b2c3d4
3. Agent starts working                → watch tool calls stream in real time
4. Send follow-ups anytime             → agent stays alive between turns
```

No naming, no config — just type a task and go. The agent name and worktree branch are derived from your prompt automatically.

## Features

### Parallel Agents with Isolated Worktrees

Each agent runs in its own `git worktree`, so multiple agents can edit the same files in the same repo without conflicts. Worktrees are created under `<repo>/.worktrees/` with branches named `orchestrator/<task>-<id>`.

```
your-repo/
├── src/                                        # your main working tree
├── .worktrees/
│   ├── orchestrator/auth-refactor-a1b2c3d4/    # Agent 1's isolated copy
│   └── orchestrator/api-migration-f9e8d7c6/    # Agent 2's isolated copy
└── .orchestrator/
    └── state.json                              # persisted session state
```

### Tmux-Like Pane Layout

View 1–4 agents side by side in an auto-arranging grid. Click tabs to focus/unfocus panes.

```
┌─────────────────────────────────────────────────────┐
│  project  [Agent 1] [Agent 2] [Agent 3]    + New   │
├────────────────────────┬────────────────────────────┤
│  Auth Refactor         │  API Migration              │
│  orchestrator/auth-... │  orchestrator/api-...       │
│                        │                             │
│  ▸ Read  src/auth.ts   │  I'll refactor the API      │
│  ▸ Edit  src/auth.ts   │  endpoints to use...        │
│  ▸ Bash  npm test      │  ▸ Read  src/api/v2.ts      │
│                        │                             │
│  [Send a message...]   │  [Send a message...]        │
└────────────────────────┴────────────────────────────┘
```

### Bidirectional Streaming

Agents communicate with the Claude CLI via persistent NDJSON streams. They stay alive between turns — send follow-up messages without restarting the process.

```
Orchestrator                          Claude CLI
    │                                     │
    │── stdin: JSON message ──────────────▸│
    │                                     │── thinking
    │◂── stdout: assistant text ──────────│
    │◂── stdout: tool_use (Read) ─────────│
    │◂── stdout: tool_result ─────────────│
    │◂── stdout: assistant text ──────────│
    │◂── stdout: result (turn complete) ──│
    │                                     │
    │── stdin: follow-up message ─────────▸│
    │                                     │── thinking...
```

The stdin message format:

```json
{
  "type": "user",
  "message": {
    "role": "user",
    "content": [{ "type": "text", "text": "Now add tests for the auth module" }]
  }
}
```

### Real-Time Observability

Every agent pane shows:
- **Tool calls** with expandable input/output (Read, Edit, Bash, Grep, etc.)
- **File modifications** tracked automatically from Edit/Write tool calls
- **Token usage** (input/output) and **cost** in real time
- **Status indicators** — idle, thinking, running tool, streaming, error
- **Per-agent file explorer** — toggle a sidebar to browse the agent's worktree

### Session Persistence

State is saved to `<repo>/.orchestrator/state.json` and includes:
- Agent configs (name, color, branch, prompt)
- Full conversation history
- Claude session IDs
- Token usage and costs
- Modified file lists

On reopen, agents are restored with `--resume <sessionId>`, so Claude retains its full conversation context. The UI shows previous messages immediately.

### Lazy Initialization

Agents are created in two phases:
1. **Click "+ New"** — an empty pane appears with an input bar. No worktree, no process yet.
2. **Send first message** — the worktree is created, a Claude process spawns, and the message is sent.

This means you can prepare multiple empty panes, then fire off tasks in quick succession.

## Controls

| Action | How |
|--------|-----|
| Create agent | Click **+ New** in the top bar |
| Give task | Type in the pane's input and press Enter |
| Focus/unfocus pane | Click the agent's tab |
| Send follow-up | Type in the input bar of a running agent |
| Browse files | Click the folder icon in the pane header |
| Abort agent | Click the Abort button (visible while running) |
| Delete agent | Click the trash icon (removes worktree + branch) |

## Architecture

```
src/
├── main/                   # Electron main process
│   ├── index.ts            # BrowserWindow, app lifecycle
│   ├── agent-manager.ts    # Spawns claude CLI, NDJSON stream parsing,
│   │                       # worktree creation, bidirectional I/O
│   └── ipc-handlers.ts     # IPC bridge, state persistence, fs access,
│                           # native folder picker dialog
├── preload/
│   ├── index.ts            # contextBridge → window.orchestrator API
│   └── types.d.ts          # TypeScript declarations for the bridge
├── renderer/               # React app bundled by Vite
│   ├── App.tsx             # Project picker + main layout shell
│   ├── store/
│   │   └── agent-store.ts  # Zustand store: agents, panes, lazy init,
│   │                       # event handling, state persistence
│   ├── hooks/
│   │   └── use-agent-events.ts  # IPC event listener hook
│   └── components/
│       ├── AgentStrip.tsx       # Tab bar with status indicators
│       ├── PaneGrid.tsx         # Auto-layout grid (1, 2, 2×2)
│       ├── AgentPane.tsx        # Pane: header + conversation + input
│       ├── ConversationView.tsx # Message stream with inline tool calls
│       ├── FileExplorer.tsx     # Lazy-loading worktree file tree
│       └── ToolCallViewer.tsx   # Detailed tool call inspector
└── shared/
    └── types.ts            # Types shared across all three targets
```

**Data flow:**

```
Claude CLI stdout → NDJSON parse → AgentUIEvent → IPC → Zustand store → React
```

**Key design decisions:**
- Three separate tsconfig files (renderer=ESM/noEmit, main=CJS, preload=CJS) with shared `rootDir: src`
- Agent IDs swap from local placeholder to real CLI-assigned ID after worktree creation
- `--resume <sessionId>` restores Claude's context on app reopen
- All colors are hex values from a custom palette (space-indigo, dusty-grape, pale-sky, cyan, pink)

## Build

```bash
# Type-check all three targets
npx tsc -p tsconfig.main.json --noEmit
npx tsc -p tsconfig.preload.json --noEmit
npx tsc --noEmit

# Compile main + preload to CJS, bundle renderer with Vite
npx tsc -p tsconfig.main.json
npx tsc -p tsconfig.preload.json
npx vite build
```

Output structure:
```
dist/
├── main/main/        # Electron main process (CJS)
├── preload/preload/  # Preload script (CJS)
└── renderer/         # Vite-bundled React app
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Desktop shell | Electron 35 |
| Frontend | React 19 |
| State management | Zustand 5 |
| Styling | Tailwind CSS 3.4 |
| Bundler | Vite 6 |
| Language | TypeScript 5 |
| Icons | Lucide React |
| CLI backend | Claude Code (`@anthropic-ai/claude-code`) |

## Contributing

Contributions are welcome. Please open an issue to discuss changes before submitting a PR.

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/my-feature`)
3. Commit your changes
4. Push to the branch (`git push origin feature/my-feature`)
5. Open a Pull Request

## License

[MIT](LICENSE)
