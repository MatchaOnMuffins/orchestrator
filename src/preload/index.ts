import { contextBridge, ipcRenderer } from 'electron';
import type { SpawnAgentPayload, AgentEventPayload, PersistedState, DirEntry, AppSettings, GitStatusResult, SessionState } from '../shared/types';

contextBridge.exposeInMainWorld('orchestrator', {
  spawnAgent: (payload: SpawnAgentPayload): Promise<string> =>
    ipcRenderer.invoke('agent:spawn', payload),

  restoreAgent: (payload: { name: string; prompt: string; color: string; branch: string; sessionId: string | null; repoRoot: string }): Promise<string | null> =>
    ipcRenderer.invoke('agent:restore', payload),

  sendMessage: (agentId: string, message: string, images?: import('../shared/types').ImageAttachment[]): Promise<void> =>
    ipcRenderer.invoke('agent:send-message', agentId, message, images),

  interruptAgent: (agentId: string): Promise<void> =>
    ipcRenderer.invoke('agent:interrupt', agentId),

  abortAgent: (agentId: string): Promise<void> =>
    ipcRenderer.invoke('agent:abort', agentId),

  removeWorktree: (agentId: string): Promise<void> =>
    ipcRenderer.invoke('agent:remove-worktree', agentId),

  getRepoRoot: (cwd: string): Promise<string> =>
    ipcRenderer.invoke('repo:root', cwd),

  pickFolder: (): Promise<string | null> =>
    ipcRenderer.invoke('dialog:pick-folder'),

  saveState: (data: PersistedState): Promise<void> =>
    ipcRenderer.invoke('state:save', data),

  loadState: (repoRoot: string): Promise<PersistedState | null> =>
    ipcRenderer.invoke('state:load', repoRoot),

  getClaudeVersion: (): Promise<string | null> =>
    ipcRenderer.invoke('claude:version'),

  readDir: (dirPath: string): Promise<DirEntry[]> =>
    ipcRenderer.invoke('fs:read-dir', dirPath),

  loadSettings: (): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:load-global'),

  saveSettings: (settings: AppSettings): Promise<void> =>
    ipcRenderer.invoke('settings:save-global', settings),

  gitStatus: (worktreePath: string): Promise<GitStatusResult> =>
    ipcRenderer.invoke('git:status', worktreePath),

  gitStage: (worktreePath: string, filePath: string, stage: boolean): Promise<void> =>
    ipcRenderer.invoke('git:stage', worktreePath, filePath, stage),

  gitCommit: (worktreePath: string, message: string): Promise<void> =>
    ipcRenderer.invoke('git:commit', worktreePath, message),

  saveImage: (repoRoot: string, base64: string, mediaType: string): Promise<string> =>
    ipcRenderer.invoke('image:save', repoRoot, base64, mediaType),

  loadImage: (repoRoot: string, filename: string): Promise<string | null> =>
    ipcRenderer.invoke('image:load', repoRoot, filename),

  openExternal: (url: string): void => {
    ipcRenderer.invoke('shell:open-external', url);
  },

  openInEditor: (worktreePath: string, editor: string): Promise<string | null> =>
    ipcRenderer.invoke('handoff:open-editor', worktreePath, editor),

  openInTerminal: (worktreePath: string, terminal: string): Promise<string | null> =>
    ipcRenderer.invoke('handoff:open-terminal', worktreePath, terminal),

  getSessionState: (): Promise<SessionState> =>
    ipcRenderer.invoke('session:state'),

  setSessionRepo: (repoRoot: string): Promise<void> =>
    ipcRenderer.invoke('session:set-repo', repoRoot),

  onAgentEvent: (callback: (payload: AgentEventPayload) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: AgentEventPayload) =>
      callback(payload);
    ipcRenderer.on('agent:event', handler);
    return () => {
      ipcRenderer.removeListener('agent:event', handler);
    };
  },
});
