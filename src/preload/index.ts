import { contextBridge, ipcRenderer } from 'electron';
import type { SpawnAgentPayload, AgentEventPayload } from '../shared/types';

contextBridge.exposeInMainWorld('embedder', {
  spawnAgent: (payload: SpawnAgentPayload): Promise<string> =>
    ipcRenderer.invoke('agent:spawn', payload),

  sendMessage: (agentId: string, message: string): Promise<void> =>
    ipcRenderer.invoke('agent:send-message', agentId, message),

  abortAgent: (agentId: string): Promise<void> =>
    ipcRenderer.invoke('agent:abort', agentId),

  removeWorktree: (agentId: string): Promise<void> =>
    ipcRenderer.invoke('agent:remove-worktree', agentId),

  getRepoRoot: (cwd: string): Promise<string> =>
    ipcRenderer.invoke('repo:root', cwd),

  onAgentEvent: (callback: (payload: AgentEventPayload) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: AgentEventPayload) =>
      callback(payload);
    ipcRenderer.on('agent:event', handler);
    return () => {
      ipcRenderer.removeListener('agent:event', handler);
    };
  },
});
