import type { SpawnAgentPayload, AgentEventPayload, PersistedState, DirEntry, AppSettings, GitStatusResult, SessionState } from '../shared/types';

export interface OrchestratorAPI {
  spawnAgent: (payload: SpawnAgentPayload) => Promise<string>;
  restoreAgent: (payload: { name: string; prompt: string; color: string; branch: string; sessionId: string | null; repoRoot: string }) => Promise<string | null>;
  sendMessage: (agentId: string, message: string, images?: import('../shared/types').ImageAttachment[]) => Promise<void>;
  interruptAgent: (agentId: string) => Promise<void>;
  abortAgent: (agentId: string) => Promise<void>;
  removeWorktree: (agentId: string) => Promise<void>;
  getRepoRoot: (cwd: string) => Promise<string>;
  pickFolder: () => Promise<string | null>;
  saveState: (data: PersistedState) => Promise<void>;
  loadState: (repoRoot: string) => Promise<PersistedState | null>;
  getClaudeVersion: () => Promise<string | null>;
  readDir: (dirPath: string) => Promise<DirEntry[]>;
  loadSettings: () => Promise<AppSettings>;
  saveSettings: (settings: AppSettings) => Promise<void>;
  gitStatus: (worktreePath: string) => Promise<GitStatusResult>;
  gitStage: (worktreePath: string, filePath: string, stage: boolean) => Promise<void>;
  gitCommit: (worktreePath: string, message: string) => Promise<void>;
  saveImage: (repoRoot: string, base64: string, mediaType: string) => Promise<string>;
  loadImage: (repoRoot: string, filename: string) => Promise<string | null>;
  openExternal: (url: string) => void;
  openInEditor: (worktreePath: string, editor: string) => Promise<string | null>;
  openInTerminal: (worktreePath: string, terminal: string) => Promise<string | null>;
  getSessionState: () => Promise<SessionState>;
  setSessionRepo: (repoRoot: string) => Promise<void>;
  onAgentEvent: (callback: (payload: AgentEventPayload) => void) => () => void;
}

declare global {
  interface Window {
    orchestrator: OrchestratorAPI;
  }
}
