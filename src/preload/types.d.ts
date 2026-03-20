import type { SpawnAgentPayload, AgentEventPayload } from '../shared/types';

export interface EmbedderAPI {
  spawnAgent: (payload: SpawnAgentPayload) => Promise<string>;
  abortAgent: (agentId: string) => Promise<void>;
  intervene: (agentId: string, message: string) => Promise<void>;
  removeWorktree: (agentId: string) => Promise<void>;
  getRepoRoot: (cwd: string) => Promise<string>;
  onAgentEvent: (callback: (payload: AgentEventPayload) => void) => () => void;
}

declare global {
  interface Window {
    embedder: EmbedderAPI;
  }
}
