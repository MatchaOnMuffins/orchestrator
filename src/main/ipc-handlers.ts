import { ipcMain, BrowserWindow } from 'electron';
import { IPC, SpawnAgentPayload } from '../shared/types';
import { AgentManager, AgentUIEvent } from './agent-manager';

let agentManager: AgentManager | null = null;

export function setupIpcHandlers(mainWindow: BrowserWindow): AgentManager {
  agentManager = new AgentManager((agentId: string, event: AgentUIEvent) => {
    if (mainWindow.isDestroyed()) return;
    mainWindow.webContents.send(IPC.AGENT_EVENT, { agentId, event });
  });

  // agent:spawn – create worktree + spawn claude agent, returns agent id
  ipcMain.handle(IPC.AGENT_SPAWN, (_event, payload: SpawnAgentPayload): string => {
    if (!agentManager) throw new Error('AgentManager not initialised');
    return agentManager.spawnAgent(payload);
  });

  // agent:abort – kill a running agent
  ipcMain.handle(IPC.AGENT_ABORT, (_event, agentId: string): void => {
    if (!agentManager) throw new Error('AgentManager not initialised');
    agentManager.abortAgent(agentId);
  });

  // agent:intervene – interrupt an agent with a new message
  ipcMain.handle(
    IPC.AGENT_INTERVENE,
    (_event, agentId: string, message: string): void => {
      if (!agentManager) throw new Error('AgentManager not initialised');
      agentManager.intervene(agentId, message);
    },
  );

  // agent:remove-worktree – clean up a finished agent's worktree
  ipcMain.handle(IPC.REMOVE_WORKTREE, (_event, agentId: string): void => {
    if (!agentManager) throw new Error('AgentManager not initialised');
    agentManager.removeWorktree(agentId);
  });

  // repo:root – resolve the git repo root for a given directory
  ipcMain.handle(IPC.GET_REPO_ROOT, (_event, cwd: string): string => {
    return AgentManager.getRepoRoot(cwd);
  });

  // agents:list – return ids of active agents
  ipcMain.handle(IPC.AGENTS_LIST, (): string[] => {
    if (!agentManager) return [];
    return Array.from(agentManager.getAgents().keys());
  });

  return agentManager;
}

export function getAgentManager(): AgentManager | null {
  return agentManager;
}
