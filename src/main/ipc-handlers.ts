import { ipcMain, BrowserWindow, dialog, app, shell } from 'electron';
import { execSync } from 'child_process';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { IPC, SpawnAgentPayload, PersistedState, DirEntry, AppSettings, DEFAULT_SETTINGS, GitStatusResult, GitFileStatus, ImageAttachment, SessionState } from '../shared/types';
import { AgentManager, AgentUIEvent } from './agent-manager';

let agentManager: AgentManager | null = null;

const STATE_DIR = '.orchestrator';
const STATE_FILE = 'state.json';

function globalSettingsPath(): string {
  const dir = path.join(app.getPath('home'), '.orchestrator');
  return path.join(dir, 'settings.json');
}

function loadGlobalSettings(): AppSettings {
  const fp = globalSettingsPath();
  if (!fs.existsSync(fp)) return { ...DEFAULT_SETTINGS };
  try {
    const raw = JSON.parse(fs.readFileSync(fp, 'utf-8'));
    return { ...DEFAULT_SETTINGS, ...raw };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveGlobalSettings(settings: AppSettings): void {
  const dir = path.dirname(globalSettingsPath());
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(globalSettingsPath(), JSON.stringify(settings, null, 2), 'utf-8');
}

function statePath(repoRoot: string): string {
  return path.join(repoRoot, STATE_DIR, STATE_FILE);
}

export function setupIpcHandlers(getWindow: () => BrowserWindow | null): AgentManager {
  agentManager = new AgentManager((agentId: string, event: AgentUIEvent) => {
    const win = getWindow();
    if (!win || win.isDestroyed()) return;
    win.webContents.send(IPC.AGENT_EVENT, { agentId, event });
  });


  ipcMain.handle(IPC.AGENT_SPAWN, (_event, payload: SpawnAgentPayload): string => {
    if (!agentManager) throw new Error('AgentManager not initialised');
    return agentManager.spawnAgent(payload);
  });

  ipcMain.handle(IPC.AGENT_RESTORE, (_event, payload: {
    name: string; prompt: string; color: string; branch: string; sessionId: string | null; repoRoot: string;
  }): string | null => {
    if (!agentManager) throw new Error('AgentManager not initialised');
    return agentManager.restoreAgent(payload);
  });

  ipcMain.handle(IPC.AGENT_SEND_MESSAGE, (_event, agentId: string, message: string, images?: ImageAttachment[]): void => {
    if (!agentManager) throw new Error('AgentManager not initialised');
    agentManager.sendMessage(agentId, message, images);
  });

  ipcMain.handle(IPC.AGENT_INTERRUPT, (_event, agentId: string): void => {
    if (!agentManager) throw new Error('AgentManager not initialised');
    agentManager.interruptAgent(agentId);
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

  ipcMain.handle(IPC.PICK_FOLDER, async (): Promise<string | null> => {
    const win = getWindow();
    const result = await dialog.showOpenDialog(win!, {
      properties: ['openDirectory'],
      title: 'Open a git repository',
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle(IPC.SAVE_STATE, (_event, data: PersistedState): void => {
    const dir = path.join(data.repoRoot, STATE_DIR);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(statePath(data.repoRoot), JSON.stringify(data, null, 2), 'utf-8');
  });

  ipcMain.handle(IPC.LOAD_STATE, (_event, repoRoot: string): PersistedState | null => {
    const fp = statePath(repoRoot);
    if (!fs.existsSync(fp)) return null;
    try {
      return JSON.parse(fs.readFileSync(fp, 'utf-8')) as PersistedState;
    } catch {
      return null;
    }
  });

  ipcMain.handle(IPC.READ_DIR, (_event, dirPath: string): DirEntry[] => {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    return entries
      .filter((e) => !e.name.startsWith('.') && e.name !== 'node_modules' && e.name !== '__pycache__')
      .sort((a, b) => {
        // Directories first, then alphabetical
        if (a.isDirectory() && !b.isDirectory()) return -1;
        if (!a.isDirectory() && b.isDirectory()) return 1;
        return a.name.localeCompare(b.name);
      })
      .map((e) => ({
        name: e.name,
        path: path.join(dirPath, e.name),
        isDirectory: e.isDirectory(),
      }));
  });

  ipcMain.handle(IPC.GET_CLAUDE_VERSION, (): string | null => {
    try {
      return require('child_process').execSync('claude --version', { stdio: 'pipe', encoding: 'utf-8' }).trim();
    } catch {
      return null;
    }
  });

  ipcMain.handle(IPC.AGENTS_LIST, (): string[] => {
    if (!agentManager) return [];
    return Array.from(agentManager.getAgents().keys());
  });

  ipcMain.handle(IPC.SETTINGS_LOAD, (): AppSettings => {
    return loadGlobalSettings();
  });

  ipcMain.handle(IPC.SETTINGS_SAVE, (_event, settings: AppSettings): void => {
    saveGlobalSettings(settings);
    if (agentManager) {
      agentManager.updateSettings(settings);
    }
  });

  // Load initial settings into agent manager
  agentManager.updateSettings(loadGlobalSettings());

  ipcMain.handle(IPC.GIT_STATUS, (_event, worktreePath: string): GitStatusResult => {
    const branch = execSync('git rev-parse --abbrev-ref HEAD', { cwd: worktreePath, encoding: 'utf-8' }).trim();
    const porcelain = execSync('git status --porcelain', { cwd: worktreePath, encoding: 'utf-8' });

    const files: GitFileStatus[] = [];
    for (const line of porcelain.split('\n')) {
      if (!line) continue;
      const index = line[0];
      const work = line[1];
      const filePath = line.slice(3);

      // Staged changes
      if (index !== ' ' && index !== '?') {
        files.push({
          path: filePath,
          staged: true,
          status: index === 'A' ? 'added' : index === 'D' ? 'deleted' : index === 'R' ? 'renamed' : 'modified',
        });
      }
      // Unstaged/untracked changes
      if (work === '?' || (work !== ' ' && work !== undefined)) {
        files.push({
          path: filePath,
          staged: false,
          status: work === '?' ? 'untracked' : work === 'D' ? 'deleted' : work === 'A' ? 'added' : 'modified',
        });
      }
    }

    return { branch, files, isClean: files.length === 0 };
  });

  ipcMain.handle(IPC.GIT_STAGE, (_event, worktreePath: string, filePath: string, stage: boolean): void => {
    if (stage) {
      execSync(`git add -- ${JSON.stringify(filePath)}`, { cwd: worktreePath });
    } else {
      execSync(`git reset HEAD -- ${JSON.stringify(filePath)}`, { cwd: worktreePath });
    }
  });

  ipcMain.handle(IPC.GIT_COMMIT, (_event, worktreePath: string, message: string): void => {
    execSync(`git commit -m ${JSON.stringify(message)}`, { cwd: worktreePath });
  });

  // Save a base64 image to .orchestrator/images/<filename> and return the filename
  ipcMain.handle(IPC.IMAGE_SAVE, (_event, repoRoot: string, base64: string, mediaType: string): string => {
    const ext = mediaType.split('/')[1] || 'png';
    const filename = `${randomUUID()}.${ext}`;
    const dir = path.join(repoRoot, STATE_DIR, 'images');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, filename), Buffer.from(base64, 'base64'));
    return filename;
  });

  // Load a saved image from .orchestrator/images/<filename> as base64
  ipcMain.handle(IPC.IMAGE_LOAD, (_event, repoRoot: string, filename: string): string | null => {
    const filePath = path.join(repoRoot, STATE_DIR, 'images', filename);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath).toString('base64');
  });

  ipcMain.handle(IPC.OPEN_EXTERNAL, (_event, url: string): void => {
    shell.openExternal(url);
  });

  // Handoff: open worktree in editor
  ipcMain.handle(IPC.OPEN_IN_EDITOR, (_event, worktreePath: string, editor: string): string | null => {
    const systemOpen = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
    const cmds: Record<string, string> = {
      system: systemOpen,
      code: 'code',
      zed: 'zed',
      cursor: 'cursor',
    };
    const cmd = cmds[editor] ?? systemOpen;
    try {
      require('child_process').execFileSync(cmd, [worktreePath], { stdio: 'ignore' });
      return null;
    } catch (err: any) {
      return `Failed to open editor "${cmd}": ${err.message ?? 'command not found'}`;
    }
  });

  // Handoff: open worktree in terminal
  ipcMain.handle(IPC.OPEN_IN_TERMINAL, (_event, worktreePath: string, terminal: string): string | null => {
    try {
      const escaped = worktreePath.replace(/'/g, "'\\''");

      if (process.platform === 'darwin') {
        // Map terminal setting to macOS app names
        const appNames: Record<string, string> = {
          system: 'Terminal',
          terminal: 'Terminal',
          iterm: 'iTerm',
          warp: 'Warp',
          alacritty: 'Alacritty',
          kitty: 'kitty',
        };
        const app = appNames[terminal] ?? 'Terminal';

        if (app === 'iTerm') {
          require('child_process').execFileSync('osascript', [
            '-e', 'tell application "iTerm"',
            '-e', '  activate',
            '-e', '  set newWindow to (create window with default profile)',
            '-e', `  tell current session of newWindow to write text "cd '${escaped}'"`,
            '-e', 'end tell',
          ], { stdio: 'ignore' });
        } else {
          require('child_process').execFileSync('osascript', [
            '-e', `tell application "${app}" to do script "cd '${escaped}'"`,
            '-e', `tell application "${app}" to activate`,
          ], { stdio: 'ignore' });
        }
      } else if (process.platform === 'win32') {
        require('child_process').spawn('cmd.exe', ['/c', 'start', 'cmd.exe', '/k', `cd /d "${worktreePath}"`], {
          detached: true,
          stdio: 'ignore',
        }).unref();
      } else {
        // Linux
        const cmds: Record<string, string> = {
          system: 'x-terminal-emulator',
          alacritty: 'alacritty',
          kitty: 'kitty',
        };
        const cmd = cmds[terminal] ?? 'x-terminal-emulator';
        require('child_process').spawn(cmd, [], {
          cwd: worktreePath,
          detached: true,
          stdio: 'ignore',
        }).unref();
      }
      return null;
    } catch (err: any) {
      return `Failed to open terminal: ${err.message ?? 'unknown error'}`;
    }
  });

  ipcMain.handle(IPC.SESSION_STATE, (): SessionState => {
    if (!agentManager) return { repoRoot: null, agents: [] };
    return agentManager.getSessionState();
  });

  ipcMain.handle(IPC.SESSION_SET_REPO, (_event, repoRoot: string): void => {
    if (agentManager) agentManager.setRepoRoot(repoRoot);
  });

  return agentManager;
}
