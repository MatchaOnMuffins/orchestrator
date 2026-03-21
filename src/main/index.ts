import { app, BrowserWindow, dialog } from 'electron';
import { execSync } from 'child_process';
import * as path from 'path';
import { setupIpcHandlers } from './ipc-handlers';
import { AgentManager } from './agent-manager';

let mainWindow: BrowserWindow | null = null;
let agentManager: AgentManager | null = null;

const isDev = !app.isPackaged;

// ---------------------------------------------------------------------------
// Fix PATH for packaged app — Finder launches with minimal /usr/bin PATH
// ---------------------------------------------------------------------------

function fixPath(): void {
  if (isDev) return; // dev mode inherits terminal PATH

  const shell = process.env.SHELL || '/bin/zsh';
  try {
    const fullPath = execSync(`${shell} -ilc 'echo $PATH'`, {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
    if (fullPath) {
      process.env.PATH = fullPath;
    }
  } catch {
    // Fallback: add common locations manually
    const extra = [
      '/usr/local/bin',
      '/opt/homebrew/bin',
      path.join(process.env.HOME || '', '.nvm/versions/node'),
      path.join(process.env.HOME || '', '.local/bin'),
      path.join(process.env.HOME || '', '.npm-global/bin'),
    ].join(':');
    process.env.PATH = `${extra}:${process.env.PATH || ''}`;
  }
}

fixPath();

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    backgroundColor: '#0f0d16',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, '..', '..', 'preload', 'preload', 'index.js'),
    },
    show: false,
    titleBarStyle: 'hiddenInset',
  });

  // Set up IPC handlers before loading content
  agentManager = setupIpcHandlers(mainWindow);

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools({ mode: 'bottom' });
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', '..', 'renderer', 'index.html'));
  }

  // Show window once ready to avoid visual flash
  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

function checkClaude(): string | null {
  try {
    return execSync('claude --version', { stdio: 'pipe', encoding: 'utf-8' }).trim();
  } catch {
    return null;
  }
}

app.whenReady().then(() => {
  const claudeVersion = checkClaude();
  if (!claudeVersion) {
    dialog.showErrorBox(
      'Claude Code not found',
      'Orchestrator requires the Claude Code CLI to be installed and on your PATH.\n\n'
      + 'Install it with:\n  npm install -g @anthropic-ai/claude-code\n\n'
      + 'Then restart Orchestrator.',
    );
    app.quit();
    return;
  }

  console.log(`Orchestrator starting — Claude Code ${claudeVersion}`);
  createWindow();

  // macOS: re-create window when dock icon clicked and no windows exist
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  // Clean up all agent processes before quitting
  agentManager?.disposeAll();

  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  agentManager?.disposeAll();
});
