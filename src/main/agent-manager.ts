import { spawn, ChildProcess, execSync } from 'child_process';
import { randomUUID } from 'crypto';
import * as path from 'path';
import * as fs from 'fs';
import {
  AgentConfig,
  AgentStatus,
  ClaudeStreamMessage,
  ClaudeAssistantMessage,
  ClaudeSystemInitMessage,
  ClaudeResultMessage,
  ConversationMessage,
  ToolCall,
  ImageAttachment,
  SpawnAgentPayload,
  AppSettings,
  DEFAULT_SETTINGS,
  SessionState,
  SessionAgentState,
} from '../shared/types';

// ---------------------------------------------------------------------------
// AgentUIEvent – structured events emitted to the renderer
// ---------------------------------------------------------------------------

export type AgentUIEvent =
  | { type: 'status_change'; status: AgentStatus }
  | { type: 'message'; message: ConversationMessage }
  | { type: 'tool_start'; toolCall: ToolCall }
  | { type: 'tool_end'; toolCall: ToolCall }
  | { type: 'file_modified'; filePath: string }
  | { type: 'files_synced'; files: string[] }
  | { type: 'cost_update'; costUsd: number; tokens: { input: number; output: number } }
  | { type: 'completed'; result: string; durationMs: number }
  | { type: 'error'; error: string }
  | { type: 'session_init'; sessionId: string };

// ---------------------------------------------------------------------------
// Internal per-agent tracking
// ---------------------------------------------------------------------------

interface AgentEntry {
  config: AgentConfig;
  process: ChildProcess | null;
  sessionId: string | null;
  status: AgentStatus;
  conversation: ConversationMessage[];
  activeToolCalls: Map<string, ToolCall>;
  filesModified: Set<string>;
  /** SHA of the commit this branch forked from — used for accurate git diff */
  forkCommit: string | null;
  tokens: { input: number; output: number };
  costUsd: number;
  stdoutBuffer: string;
  interrupting: boolean;
}

// ---------------------------------------------------------------------------
// File-modifying tool names
// ---------------------------------------------------------------------------

const FILE_MODIFY_TOOLS = new Set([
  'Edit',
  'Write',
  'MultiEdit',
  'create_file',
  'edit_file',
  'write_file',
]);

// ---------------------------------------------------------------------------
// Git helpers
// ---------------------------------------------------------------------------

function gitExec(cwd: string, args: string): string {
  return execSync(`git ${args}`, { cwd, encoding: 'utf-8' }).trim();
}

function getRepoRoot(cwd: string): string {
  return gitExec(cwd, 'rev-parse --show-toplevel');
}

function createWorktree(repoRoot: string, branchName: string): { worktreePath: string; forkCommit: string } {
  const worktreeDir = path.join(repoRoot, '.worktrees', branchName);

  if (fs.existsSync(worktreeDir)) {
    try {
      gitExec(repoRoot, `worktree remove --force "${worktreeDir}"`);
    } catch {
      fs.rmSync(worktreeDir, { recursive: true, force: true });
      try { gitExec(repoRoot, 'worktree prune'); } catch { /* ignore */ }
    }
  }

  // Capture HEAD before branching — this is the fork point
  const forkCommit = gitExec(repoRoot, 'rev-parse HEAD');
  gitExec(repoRoot, `worktree add -b "${branchName}" "${worktreeDir}" HEAD`);
  return { worktreePath: worktreeDir, forkCommit };
}

/** Resolve the fork commit for a restored agent by finding the merge-base with main. */
function resolveForkCommit(worktreePath: string): string | null {
  try {
    return gitExec(worktreePath, 'merge-base HEAD main');
  } catch {
    try {
      return gitExec(worktreePath, 'merge-base HEAD master');
    } catch {
      return null;
    }
  }
}

function removeWorktree(repoRoot: string, worktreePath: string, branchName: string): void {
  try {
    gitExec(repoRoot, `worktree remove --force "${worktreePath}"`);
  } catch {
    if (fs.existsSync(worktreePath)) {
      fs.rmSync(worktreePath, { recursive: true, force: true });
    }
    try { gitExec(repoRoot, 'worktree prune'); } catch { /* ignore */ }
  }

  try {
    gitExec(repoRoot, `branch -D "${branchName}"`);
  } catch { /* branch may already be gone */ }
}

// ---------------------------------------------------------------------------
// AgentManager – bidirectional streaming via stdin/stdout
// ---------------------------------------------------------------------------

export class AgentManager {
  private agents = new Map<string, AgentEntry>();
  private emitEvent: (agentId: string, event: AgentUIEvent) => void;
  private settings: AppSettings = { ...DEFAULT_SETTINGS };
  private repoRoot: string | null = null;

  constructor(emitEvent: (agentId: string, event: AgentUIEvent) => void) {
    this.emitEvent = emitEvent;
  }

  updateSettings(settings: AppSettings): void {
    this.settings = settings;
  }

  setRepoRoot(path: string): void {
    this.repoRoot = path;
  }

  getSessionState(): SessionState {
    const agents: SessionAgentState[] = [];
    for (const [id, entry] of this.agents) {
      agents.push({
        id,
        config: entry.config,
        status: entry.status,
        conversation: entry.conversation,
        filesModified: Array.from(entry.filesModified),
        tokens: { ...entry.tokens },
        costUsd: entry.costUsd,
        sessionId: entry.sessionId,
      });
    }
    return { repoRoot: this.repoRoot, agents };
  }

  // -----------------------------------------------------------------------
  // Public API
  // -----------------------------------------------------------------------

  spawnAgent(payload: SpawnAgentPayload): string {
    if (!this.repoRoot) this.repoRoot = payload.repoRoot;
    const id = randomUUID();
    const slugName = payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const branchName = `orchestrator/${slugName}-${id.slice(0, 8)}`;

    let worktreePath: string;
    let forkCommit: string;
    try {
      ({ worktreePath, forkCommit } = createWorktree(payload.repoRoot, branchName));
    } catch (err: any) {
      const config: AgentConfig = {
        id,
        name: payload.name,
        prompt: payload.prompt,
        color: payload.color,
        repoRoot: payload.repoRoot,
        worktreePath: '',
        branch: branchName,
      };
      const entry: AgentEntry = {
        config,
        process: null,
        sessionId: null,
        status: 'error',
        conversation: [],
        activeToolCalls: new Map(),
        filesModified: new Set(),
        forkCommit: null,
        tokens: { input: 0, output: 0 },
        costUsd: 0,
        stdoutBuffer: '',
      interrupting: false,
      };
      this.agents.set(id, entry);
      this.emitEvent(id, { type: 'error', error: `Failed to create worktree: ${err.message}` });
      this.emitEvent(id, { type: 'status_change', status: 'error' });
      return id;
    }

    const config: AgentConfig = {
      id,
      name: payload.name,
      prompt: payload.prompt,
      color: payload.color,
      repoRoot: payload.repoRoot,
      worktreePath,
      branch: branchName,
    };

    const entry: AgentEntry = {
      config,
      process: null,
      sessionId: null,
      status: 'idle',
      conversation: [],
      activeToolCalls: new Map(),
      filesModified: new Set(),
      forkCommit,
      tokens: { input: 0, output: 0 },
      costUsd: 0,
      stdoutBuffer: '',
      interrupting: false,
    };

    this.agents.set(id, entry);
    this.launchProcess(entry);
    // Send the initial prompt as the first message
    this.writeMessage(entry, payload.prompt, payload.images);
    return id;
  }

  restoreAgent(payload: {
    name: string;
    prompt: string;
    color: string;
    branch: string;
    sessionId: string | null;
    repoRoot: string;
  }): string | null {
    if (!this.repoRoot) this.repoRoot = payload.repoRoot;
    const worktreePath = path.join(payload.repoRoot, '.worktrees', payload.branch);
    if (!fs.existsSync(worktreePath)) return null;

    const id = randomUUID();
    const config: AgentConfig = {
      id,
      name: payload.name,
      prompt: payload.prompt,
      color: payload.color,
      repoRoot: payload.repoRoot,
      worktreePath,
      branch: payload.branch,
    };

    const entry: AgentEntry = {
      config,
      process: null,
      sessionId: payload.sessionId,
      status: 'idle',
      conversation: [],
      activeToolCalls: new Map(),
      filesModified: new Set(),
      forkCommit: resolveForkCommit(worktreePath),
      tokens: { input: 0, output: 0 },
      costUsd: 0,
      stdoutBuffer: '',
      interrupting: false,
    };

    this.agents.set(id, entry);
    // Don't launch process yet — it will spawn on first sendMessage()
    // via the existing respawn logic (checks entry.sessionId when process is null).
    return id;
  }

  sendMessage(agentId: string, message: string, images?: ImageAttachment[]): void {
    const entry = this.agents.get(agentId);
    if (!entry) return;

    // Add user message to conversation
    const userMsg: ConversationMessage = {
      id: randomUUID(),
      role: 'user',
      content: message,
      images: images && images.length > 0 ? images : undefined,
      timestamp: Date.now(),
    };
    entry.conversation.push(userMsg);
    this.emitEvent(agentId, { type: 'message', message: userMsg });

    // After SIGINT the CLI exits — respawn with --resume so we can continue the session.
    // spawn() is synchronous so entry.process is set immediately; stdin is a pipe and buffers
    // writes until the CLI is ready to read.
    if (!entry.process) {
      if (entry.sessionId) {
        this.launchProcess(entry, entry.sessionId);
      }
      if (!entry.process) return;
    }

    this.writeMessage(entry, message, images);
  }

  interruptAgent(agentId: string): void {
    const entry = this.agents.get(agentId);
    if (!entry || !entry.process) return;

    // SIGINT tells Claude CLI to cancel the current turn.
    // The CLI emits a result (is_error=false, subtype=error_during_execution) then exits with code 0.
    // The next sendMessage() will respawn the process with --resume.
    entry.interrupting = true;
    entry.process.kill('SIGINT');
  }

  abortAgent(agentId: string): void {
    const entry = this.agents.get(agentId);
    if (!entry) return;

    this.killProcess(entry);
    this.setStatus(entry, 'aborted');
  }

  removeWorktree(agentId: string): void {
    const entry = this.agents.get(agentId);
    if (!entry || !entry.config.worktreePath) return;

    removeWorktree(entry.config.repoRoot, entry.config.worktreePath, entry.config.branch);
    this.agents.delete(agentId);
  }

  getAgents(): Map<string, AgentEntry> {
    return this.agents;
  }

  disposeAll(): void {
    for (const entry of this.agents.values()) {
      this.killProcess(entry);
    }
    this.agents.clear();
  }

  static getRepoRoot(cwd: string): string {
    return getRepoRoot(cwd);
  }

  // -----------------------------------------------------------------------
  // Process lifecycle
  // -----------------------------------------------------------------------

  private launchProcess(entry: AgentEntry, resumeSessionId?: string): void {
    const args: string[] = [];

    if (resumeSessionId) {
      args.push('--resume', resumeSessionId);
    }

    args.push(
      '-p',
      '--output-format', 'stream-json',
      '--input-format', 'stream-json',
      '--verbose',
      '--dangerously-skip-permissions',
    );

    if (this.settings.modelOverride) {
      args.push('--model', this.settings.modelOverride);
    }

    const env = { ...process.env, ...this.settings.envVars };

    const child = spawn('claude', args, {
      cwd: entry.config.worktreePath,
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    entry.process = child;
    entry.stdoutBuffer = '';

    child.stdout?.on('data', (chunk: Buffer) => {
      this.handleStdoutData(entry, chunk);
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      console.error(`[agent:${entry.config.id}] stderr: ${text}`);
    });

    child.on('error', (err: Error) => {
      this.emitEvent(entry.config.id, { type: 'error', error: err.message });
      this.setStatus(entry, 'error');
    });

    child.on('close', (code: number | null) => {
      if (entry.status !== 'aborted' && entry.status !== 'error') {
        // SIGINT exit (code 130 or null with interrupting flag) is not an error —
        // it means the process died from our interrupt instead of gracefully finishing.
        // Treat it as idle so the user can re-send to respawn.
        if (entry.interrupting) {
          entry.interrupting = false;
          entry.activeToolCalls.clear();
          this.setStatus(entry, 'idle');
        } else if (code !== 0 && code !== null) {
          this.emitEvent(entry.config.id, {
            type: 'error',
            error: `Process exited with code ${code}`,
          });
          this.setStatus(entry, 'error');
        }
      }
      entry.process = null;
    });
  }

  private writeMessage(entry: AgentEntry, text: string, images?: ImageAttachment[]): void {
    if (!entry.process || !entry.process.stdin?.writable) return;

    const content: Record<string, unknown>[] = [];
    if (images && images.length > 0) {
      for (const img of images) {
        content.push({
          type: 'image',
          source: { type: 'base64', media_type: img.mediaType, data: img.base64 },
        });
      }
    }
    content.push({ type: 'text', text });

    const msg = JSON.stringify({
      type: 'user',
      message: {
        role: 'user',
        content,
      },
    });

    entry.process.stdin.write(msg + '\n');
    this.setStatus(entry, 'thinking');
  }

  private killProcess(entry: AgentEntry): void {
    if (entry.process) {
      entry.process.removeAllListeners();
      entry.process.stdout?.removeAllListeners();
      entry.process.stderr?.removeAllListeners();

      // Close stdin gracefully first, then kill
      try { entry.process.stdin?.end(); } catch { /* ignore */ }
      entry.process.kill('SIGTERM');
      const proc = entry.process;
      setTimeout(() => {
        if (!proc.killed) {
          proc.kill('SIGKILL');
        }
      }, 3000);

      entry.process = null;
    }
  }

  // -----------------------------------------------------------------------
  // NDJSON stream parsing
  // -----------------------------------------------------------------------

  private handleStdoutData(entry: AgentEntry, chunk: Buffer): void {
    entry.stdoutBuffer += chunk.toString();

    const lines = entry.stdoutBuffer.split('\n');
    entry.stdoutBuffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      try {
        const msg = JSON.parse(trimmed) as ClaudeStreamMessage;
        this.processMessage(entry, msg);
      } catch {
        console.warn(`[agent:${entry.config.id}] non-JSON stdout: ${trimmed}`);
      }
    }
  }

  private processMessage(entry: AgentEntry, msg: ClaudeStreamMessage): void {
    switch (msg.type) {
      case 'system':
        this.handleSystemMessage(entry, msg);
        break;

      case 'assistant':
        this.handleAssistantMessage(entry, msg as ClaudeAssistantMessage);
        break;

      case 'result':
        this.handleResultMessage(entry, msg as ClaudeResultMessage);
        break;

      default:
        break;
    }
  }

  // -----------------------------------------------------------------------
  // Message handlers
  // -----------------------------------------------------------------------

  private handleSystemMessage(entry: AgentEntry, msg: ClaudeStreamMessage): void {
    if (msg.type !== 'system') return;

    if (msg.subtype === 'init') {
      const init = msg as ClaudeSystemInitMessage;
      entry.sessionId = init.session_id;
      this.emitEvent(entry.config.id, { type: 'session_init', sessionId: init.session_id });
    }
  }

  private handleAssistantMessage(entry: AgentEntry, msg: ClaudeAssistantMessage): void {
    const agentId = entry.config.id;
    const content = msg.message.content;

    if (msg.message.usage) {
      const u = msg.message.usage;
      entry.tokens.input += u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
      entry.tokens.output += u.output_tokens;
      this.emitEvent(agentId, {
        type: 'cost_update',
        costUsd: entry.costUsd,
        tokens: { ...entry.tokens },
      });
    }

    const textParts: string[] = [];
    const toolCalls: ToolCall[] = [];

    for (const block of content) {
      if (block.type === 'text') {
        textParts.push(block.text);
        this.setStatus(entry, 'streaming');
      } else if (block.type === 'tool_use') {
        const toolCall: ToolCall = {
          id: block.id,
          name: block.name,
          input: block.input,
          timestamp: Date.now(),
        };
        toolCalls.push(toolCall);
        entry.activeToolCalls.set(block.id, toolCall);

        this.setStatus(entry, 'tool_running');
        this.emitEvent(agentId, { type: 'tool_start', toolCall });

        this.trackFileModifications(entry, block.name, block.input);
      } else if (block.type === 'tool_result') {
        const existing = entry.activeToolCalls.get(block.tool_use_id);
        if (existing) {
          existing.output = block.content;
          existing.isError = block.is_error ?? false;
          entry.activeToolCalls.delete(block.tool_use_id);
          this.emitEvent(agentId, { type: 'tool_end', toolCall: existing });
        }

        this.setStatus(entry, 'thinking');
      }
    }

    if (textParts.length > 0 || toolCalls.length > 0) {
      const conversationMsg: ConversationMessage = {
        id: msg.message.id,
        role: 'assistant',
        content: textParts.join(''),
        toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
        timestamp: Date.now(),
      };
      entry.conversation.push(conversationMsg);
      this.emitEvent(agentId, { type: 'message', message: conversationMsg });
    }
  }

  private handleResultMessage(entry: AgentEntry, msg: ClaudeResultMessage): void {
    const agentId = entry.config.id;

    entry.interrupting = false;
    entry.costUsd = msg.total_cost_usd;
    const ru = msg.usage;
    entry.tokens.input = ru.input_tokens + (ru.cache_creation_input_tokens ?? 0) + (ru.cache_read_input_tokens ?? 0);
    entry.tokens.output = ru.output_tokens;

    this.emitEvent(agentId, {
      type: 'cost_update',
      costUsd: msg.total_cost_usd,
      tokens: { input: entry.tokens.input, output: entry.tokens.output },
    });

    // "result" means the current turn is done.
    // After normal completion the process stays alive; after SIGINT interrupt it exits (code 0).
    if (msg.is_error) {
      this.emitEvent(agentId, { type: 'error', error: msg.result });
      this.setStatus(entry, 'error');
    } else {
      this.emitEvent(agentId, {
        type: 'completed',
        result: msg.result,
        durationMs: msg.duration_ms,
      });
      // Set to idle — agent is alive and waiting for more messages
      this.setStatus(entry, 'idle');
      // Reconcile tracked files with actual git state (catches reverts, bash edits, etc.)
      this.syncFilesFromGit(entry);
    }
  }

  // -----------------------------------------------------------------------
  // Helpers
  // -----------------------------------------------------------------------

  private setStatus(entry: AgentEntry, status: AgentStatus): void {
    if (entry.status === status) return;
    entry.status = status;
    this.emitEvent(entry.config.id, { type: 'status_change', status });
  }

  private trackFileModifications(
    entry: AgentEntry,
    toolName: string,
    input: Record<string, unknown>,
  ): void {
    if (!FILE_MODIFY_TOOLS.has(toolName)) return;

    const filePath =
      (input.file_path as string | undefined) ??
      (input.path as string | undefined) ??
      (input.filePath as string | undefined) ??
      (input.file as string | undefined);

    if (filePath) {
      // Normalize to repo-relative path so cross-agent comparison works
      const worktreePrefix = `${entry.config.repoRoot}/.worktrees/${entry.config.branch}/`;
      const relative = filePath.startsWith(worktreePrefix)
        ? filePath.slice(worktreePrefix.length)
        : filePath.startsWith(entry.config.repoRoot + '/')
          ? filePath.slice(entry.config.repoRoot.length + 1)
          : filePath;

      if (!entry.filesModified.has(relative)) {
        entry.filesModified.add(relative);
        this.emitEvent(entry.config.id, { type: 'file_modified', filePath: relative });
      }
    }
  }

  private syncFilesFromGit(entry: AgentEntry): void {
    if (!entry.config.worktreePath) return;
    try {
      const forkCommit = entry.forkCommit ?? resolveForkCommit(entry.config.worktreePath);
      if (!forkCommit) return;
      // Cache for future calls
      if (!entry.forkCommit) entry.forkCommit = forkCommit;

      // Diff working tree against fork point: catches committed + uncommitted changes
      const output = gitExec(entry.config.worktreePath, `diff --name-only ${forkCommit}`);
      const gitFiles = output ? output.split('\n').filter(Boolean) : [];
      const gitSet = new Set(gitFiles);

      // Only emit if the set actually changed
      const same =
        gitSet.size === entry.filesModified.size &&
        gitFiles.every((f) => entry.filesModified.has(f));
      if (!same) {
        entry.filesModified = gitSet;
        this.emitEvent(entry.config.id, { type: 'files_synced', files: gitFiles });
      }
    } catch {
      // git diff can fail if worktree was just created or HEAD doesn't exist yet — ignore
    }
  }
}
