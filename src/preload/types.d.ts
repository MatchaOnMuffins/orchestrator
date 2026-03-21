import type { SpawnAgentPayload, AgentEventPayload, PersistedState, DirEntry } from '../shared/types';

export interface OrchestratorAPI {
  spawnAgent: (payload: SpawnAgentPayload) => Promise<string>;
  restoreAgent: (payload: { name: string; prompt: string; color: string; branch: string; sessionId: string | null; repoRoot: string }) => Promise<string | null>;
  sendMessage: (agentId: string, message: string) => Promise<void>;
  interruptAgent: (agentId: string) => Promise<void>;
  abortAgent: (agentId: string) => Promise<void>;
  removeWorktree: (agentId: string) => Promise<void>;
  getRepoRoot: (cwd: string) => Promise<string>;
  pickFolder: () => Promise<string | null>;
  saveState: (data: PersistedState) => Promise<void>;
  loadState: (repoRoot: string) => Promise<PersistedState | null>;
  getClaudeVersion: () => Promise<string | null>;
  readDir: (dirPath: string) => Promise<DirEntry[]>;
  onAgentEvent: (callback: (payload: AgentEventPayload) => void) => () => void;
}

declare global {
  interface Window {
    orchestrator: OrchestratorAPI;
  }
}
