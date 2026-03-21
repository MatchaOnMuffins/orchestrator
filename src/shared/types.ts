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

export interface ConversationMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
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
}

// IPC channel names
export const IPC = {
  AGENT_SPAWN: "agent:spawn",
  AGENT_SEND_MESSAGE: "agent:send-message",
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
} as const;

export interface DirEntry {
  name: string;
  path: string;
  isDirectory: boolean;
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
}

export interface PersistedState {
  repoRoot: string;
  agents: PersistedAgentState[];
}

// IPC payload types
export interface SpawnAgentPayload {
  name: string;
  prompt: string;
  color: string;
  repoRoot: string;
}

export interface AgentEventPayload {
  agentId: string;
  event: ClaudeStreamMessage;
}

// Agent colors palette
export const AGENT_COLORS = [
  "#3B82F6", // blue
  "#10B981", // emerald
  "#F59E0B", // amber
  "#EF4444", // red
  "#8B5CF6", // violet
  "#EC4899", // pink
  "#14B8A6", // teal
  "#F97316", // orange
  "#6366F1", // indigo
  "#84CC16", // lime
] as const;
