import { ipcMain, BrowserWindow } from 'electron';
import { IPC, SpawnAgentPayload } from '../shared/types';
import { AgentManager, AgentUIEvent } from './agent-manager';

let agentManager: AgentManager | null = null;

export function setupIpcHandlers(mainWindow: BrowserWindow): AgentManager {
  agentManager = new AgentManager((agentId: string, event: AgentUIEvent) => {
    if (mainWindow.isDestroyed()) return;
    mainWindow.webContents.send(IPC.AGENT_EVENT, { agentId, event });
  });

  ipcMain.handle(IPC.AGENT_SPAWN, (_event, payload: SpawnAgentPayload): string => {
    if (!agentManager) throw new Error('AgentManager not initialised');
    return agentManager.spawnAgent(payload);
  });

  ipcMain.handle(IPC.AGENT_SEND_MESSAGE, (_event, agentId: string, message: string): void => {
    if (!agentManager) throw new Error('AgentManager not initialised');
    agentManager.sendMessage(agentId, message);
  });

  ipcMain.handle(IPC.AGENT_ABORT, (_event, agentId: string): void => {
    if (!agentManager) throw new Error('AgentManager not initialised');
    agentManager.abortAgent(agentId);
  });

  ipcMain.handle(IPC.REMOVE_WORKTREE, (_event, agentId: string): void => {
    if (!agentManager) throw new Error('AgentManager not initialised');
    agentManager.removeWorktree(agentId);
  });

  ipcMain.handle(IPC.GET_REPO_ROOT, (_event, cwd: string): string => {
    return AgentManager.getRepoRoot(cwd);
  });

  ipcMain.handle(IPC.AGENTS_LIST, (): string[] => {
    if (!agentManager) return [];
    return Array.from(agentManager.getAgents().keys());
  });

  return agentManager;
}
