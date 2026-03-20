import type { SpawnAgentPayload, AgentEventPayload } from '../shared/types';

export interface EmbedderAPI {
  spawnAgent: (payload: SpawnAgentPayload) => Promise<string>;
  sendMessage: (agentId: string, message: string) => Promise<void>;
  abortAgent: (agentId: string) => Promise<void>;
  removeWorktree: (agentId: string) => Promise<void>;
  getRepoRoot: (cwd: string) => Promise<string>;
  onAgentEvent: (callback: (payload: AgentEventPayload) => void) => () => void;
}

declare global {
  interface Window {
    embedder: EmbedderAPI;
  }
}
