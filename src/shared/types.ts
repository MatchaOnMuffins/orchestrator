// Shared types used by both main and renderer processes

export interface AgentConfig {
  id: string;
  name: string;
  prompt: string;
  color: string;
  repoRoot: string;
  worktreePath: string;
  branch: string;
}

export type AgentStatus =
  | "idle"
  | "thinking"
  | "tool_running"
  | "streaming"
  | "completed"
  | "error"
  | "aborted";

// Stream-json message types from Claude CLI
export interface ClaudeSystemInitMessage {
  type: "system";
  subtype: "init";
  session_id: string;
  tools: string[];
  model: string;
  cwd: string;
  [key: string]: unknown;
}

export interface ClaudeSystemMessage {
  type: "system";
  subtype: string;
  session_id: string;
  [key: string]: unknown;
}

export interface ClaudeAssistantMessage {
  type: "assistant";
  message: {
    id: string;
    model: string;
    role: "assistant";
    content: ClaudeContentBlock[];
    stop_reason: string | null;
    usage: ClaudeUsage;
  };
  session_id: string;
  parent_tool_use_id: string | null;
}

export type ClaudeContentBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean };

export interface ClaudeUsage {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
}

export interface ClaudeResultMessage {
  type: "result";
  subtype: "success" | "error";
  is_error: boolean;
  result: string;
  duration_ms: number;
  num_turns: number;
  total_cost_usd: number;
  session_id: string;
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_read_input_tokens: number;
    cache_creation_input_tokens: number;
    [key: string]: unknown;
  };
}

export type ClaudeStreamMessage =
  | ClaudeSystemInitMessage
  | ClaudeSystemMessage
  | ClaudeAssistantMessage
  | ClaudeResultMessage;

// Processed types for the UI
export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
  output?: string;
  isError?: boolean;
  timestamp: number;
}

export interface ImageAttachment {
  mediaType: "image/png" | "image/jpeg" | "image/gif" | "image/webp";
  base64: string;
  /** Relative path within .orchestrator/images/ — set after saving to disk */
  filePath?: string;
}

export interface ConversationMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  images?: ImageAttachment[];
  toolCalls?: ToolCall[];
  timestamp: number;
}

export interface AgentState {
  config: AgentConfig;
  status: AgentStatus;
  conversation: ConversationMessage[];
  currentToolCall: ToolCall | null;
  filesModified: string[];
  tokensUsed: { input: number; output: number };
  costUsd: number;
  error?: string;
  sessionId?: string;
  lastActivity: number;
  archived: boolean;
  prUrl?: string;
}

// Pane layout tree (tmux-style binary splits)
export type PaneNode =
  | { type: 'leaf'; agentId: string }
  | { type: 'split'; direction: 'h' | 'v'; ratio: number; children: [PaneNode, PaneNode] };

export type LayoutPreset = 'tiled' | 'main-vertical' | 'main-horizontal' | 'even-horizontal' | 'even-vertical';

// App settings
export interface AppSettings {
  envVars: Record<string, string>;
  maxPanes: number;
  modelOverride: string;
  autoResume: boolean;
  showCommitBox: boolean;
  defaultEditor: 'system' | 'code' | 'zed' | 'cursor';
  defaultTerminal: 'system' | 'iterm' | 'warp' | 'alacritty' | 'kitty' | 'terminal';
}

export const DEFAULT_SETTINGS: AppSettings = {
  envVars: {},
  maxPanes: 9,
  modelOverride: '',
  autoResume: true,
  showCommitBox: false,
  defaultEditor: 'system',
  defaultTerminal: 'system',
};

// IPC channel names
export const IPC = {
  AGENT_SPAWN: "agent:spawn",
  AGENT_SEND_MESSAGE: "agent:send-message",
  AGENT_INTERRUPT: "agent:interrupt",
  AGENT_ABORT: "agent:abort",
  AGENT_EVENT: "agent:event",
  AGENTS_LIST: "agents:list",
  GET_REPO_ROOT: "repo:root",
  PICK_FOLDER: "dialog:pick-folder",
  REMOVE_WORKTREE: "agent:remove-worktree",
  SAVE_STATE: "state:save",
  LOAD_STATE: "state:load",
  READ_DIR: "fs:read-dir",
  AGENT_RESTORE: "agent:restore",
  GET_CLAUDE_VERSION: "claude:version",
  SETTINGS_LOAD: "settings:load-global",
  SETTINGS_SAVE: "settings:save-global",
  GIT_STATUS: "git:status",
  GIT_COMMIT: "git:commit",
  GIT_STAGE: "git:stage",
  IMAGE_SAVE: "image:save",
  IMAGE_LOAD: "image:load",
  OPEN_EXTERNAL: "shell:open-external",
  OPEN_IN_EDITOR: "handoff:open-editor",
  OPEN_IN_TERMINAL: "handoff:open-terminal",
  SESSION_STATE: "session:state",
  SESSION_SET_REPO: "session:set-repo",
} as const;

/**
 * Normalize an absolute worktree file path to a repo-relative path.
 * Strips the worktree prefix (e.g. /repo/.worktrees/branch-name/src/foo.ts → src/foo.ts).
 * Falls back to stripping via regex if repoRoot isn't provided.
 */
export function normalizeWorktreePath(filePath: string, repoRoot?: string): string {
  if (repoRoot) {
    const worktreePrefix = repoRoot + '/.worktrees/';
    if (filePath.startsWith(worktreePrefix)) {
      // Strip repoRoot/.worktrees/ prefix, then strip the branch directory
      // Branch can be multi-segment (e.g. orchestrator/slug-uuid), so match
      // against known branch pattern: orchestrator/<slug>/ or just <slug>/
      const afterWorktrees = filePath.slice(worktreePrefix.length);
      const orchPrefix = afterWorktrees.match(/^orchestrator\/[^/]+\//);
      if (orchPrefix) return afterWorktrees.slice(orchPrefix[0].length);
      const slashIdx = afterWorktrees.indexOf('/');
      return slashIdx >= 0 ? afterWorktrees.slice(slashIdx + 1) : afterWorktrees;
    }
    if (filePath.startsWith(repoRoot + '/')) {
      return filePath.slice(repoRoot.length + 1);
    }
  }
  // Fallback: strip via pattern (handles .worktrees/orchestrator/<slug>/ or .worktrees/<slug>/)
  const stripped = filePath.replace(/^.*?\.worktrees\/(?:orchestrator\/)?[^/]+\//, '');
  if (stripped !== filePath) return stripped;
  // Handle orchestrator/<slug>/path or bare <slug-uuid>/path from partially stripped paths
  const orchMatch = filePath.match(/^orchestrator\/[^/]+\/(.+)$/);
  if (orchMatch) return orchMatch[1];
  // Handle bare slug-uuid/path (8+ hex chars at end of first segment)
  const slugMatch = filePath.match(/^[a-z0-9-]+-[0-9a-f]{8,}\/(.+)$/);
  if (slugMatch) return slugMatch[1];
  return filePath;
}

export interface DirEntry {
  name: string;
  path: string;
  isDirectory: boolean;
}

export interface GitFileStatus {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked';
  staged: boolean;
}

export interface GitStatusResult {
  branch: string;
  files: GitFileStatus[];
  isClean: boolean;
}

// Persisted state shape
export interface PersistedAgentState {
  name: string;
  prompt: string;
  color: string;
  branch: string;
  sessionId: string | null;
  conversation: ConversationMessage[];
  filesModified: string[];
  tokensUsed: { input: number; output: number };
  costUsd: number;
  archived?: boolean;
  prUrl?: string;
}

export interface PersistedState {
  repoRoot: string;
  agents: PersistedAgentState[];
  tutorialDismissed?: boolean;
}

// Session state returned from main process on reconnect (e.g. after renderer refresh)
export interface SessionAgentState {
  id: string;
  config: AgentConfig;
  status: AgentStatus;
  conversation: ConversationMessage[];
  filesModified: string[];
  tokens: { input: number; output: number };
  costUsd: number;
  sessionId: string | null;
}

export interface SessionState {
  repoRoot: string | null;
  agents: SessionAgentState[];
}

// IPC payload types
export interface SpawnAgentPayload {
  name: string;
  prompt: string;
  color: string;
  repoRoot: string;
  images?: ImageAttachment[];
}

export interface AgentEventPayload {
  agentId: string;
  event: ClaudeStreamMessage;
}

// Agent colors palette
export const AGENT_COLORS = [
  "#00ffff", // black-500 (cyan)
  "#8b80b3", // space-indigo-400
  "#5378ac", // pale-sky-500
  "#cc6699", // white-400 (pink)
  "#8989a9", // dusty-grape-400
  "#00cccc", // black-600
  "#a89fc6", // space-indigo-300
  "#7593bd", // pale-sky-400
  "#bf4080", // white-500
  "#6b6b94", // dusty-grape-500
] as const;
