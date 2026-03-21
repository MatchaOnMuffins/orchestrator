<div align="center">

# Orchestrator

**Run multiple Claude Code agents in parallel, each in its own git worktree.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Electron](https://img.shields.io/badge/Electron-35-47848F.svg)](https://www.electronjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6.svg)](https://www.typescriptlang.org/)

![Orchestrator running 4 agents simultaneously](assets/orchestrator.png)

</div>

## Why

You have a repo. You want 5 things done at once. Each Claude Code agent needs its own space to work without stepping on the others.

Orchestrator gives each agent an isolated git worktree and branch, shows you what they're all doing in real time, and lets you talk to any of them whenever you want.

## What You Get

- **Parallel agents** — up to 10 Claude Code instances working simultaneously
- **Isolated worktrees** — each agent on its own branch, no conflicts
- **Live observability** — tool calls, file changes, tokens, cost per agent
- **Persistent sessions** — close the app, reopen it, pick up where you left off
- **Tmux-like panes** — 1–4 agents visible at once, tab to switch

## Get Running

```bash
git clone https://github.com/MatchaOnMuffins/orchestrator.git
cd orchestrator
npm install
npm run dev:electron
```

Requires Node 18+ and [Claude Code CLI](https://www.npmjs.com/package/@anthropic-ai/claude-code) installed.

## How It Works

Open a repo. Click **+ New**. Type a task. A worktree is created, a Claude process spawns, and the agent starts working. Send follow-ups anytime — agents stay alive between turns.

State saves to `.orchestrator/state.json` in your project. Agents resume with full context on reopen.

## Stack

Electron &middot; React 19 &middot; Zustand &middot; Tailwind &middot; Vite &middot; TypeScript

## License

[MIT](LICENSE)
