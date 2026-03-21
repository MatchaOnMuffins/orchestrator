import { create } from 'zustand';
import type {
  AgentState,
  AgentStatus,
  ConversationMessage,
  ToolCall,
  PersistedState,
  PersistedAgentState,
  AppSettings,
  PaneNode,
  LayoutPreset,
  SessionState,
} from '../../shared/types';
import { AGENT_COLORS, DEFAULT_SETTINGS } from '../../shared/types';
import { insertLeaf, removeLeaf, replaceAgentId, updateRatio, buildLayout, nextPreset } from './pane-layout';
let colorIndex = 0;

const PR_URL_RE = /https:\/\/github\.com\/[^\s/]+\/[^\s/]+\/pull\/\d+/;

function extractPrUrl(text: string): string | undefined {
  const match = text.match(PR_URL_RE);
  return match ? match[0] : undefined;
}

function autoName(prompt: string): string {
  const words = prompt
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 4);
  if (words.length === 0) return 'Agent';
  const name = words.join(' ');
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function nextColor(): string {
  const color = AGENT_COLORS[colorIndex % AGENT_COLORS.length];
  colorIndex++;
  return color;
}

async function persistState(state: { repoRoot: string | null; agents: Record<string, AgentState> }) {
  if (!state.repoRoot) return;
  const repoRoot = state.repoRoot;

  // Save any unsaved images to disk and update their filePath references in-place
  for (const agent of Object.values(state.agents)) {
    for (const msg of agent.conversation) {
      if (!msg.images) continue;
      for (const img of msg.images) {
        if (img.filePath) continue; // already saved
        try {
          img.filePath = await window.orchestrator.saveImage(repoRoot, img.base64, img.mediaType);
        } catch { /* ignore save failures */ }
      }
    }
  }

  // Only persist agents that have been initialized (have a branch)
  const store = useAgentStore.getState();
  const data: PersistedState = {
    repoRoot,
    tutorialDismissed: store.tutorialDismissed || undefined,
    agents: Object.values(state.agents)
      .filter((a) => a.config.branch)
      .map((a): PersistedAgentState => ({
        name: a.config.name,
        prompt: a.config.prompt,
        color: a.config.color,
        branch: a.config.branch,
        sessionId: a.sessionId ?? null,
        conversation: a.conversation.map((m) =>
          m.images ? { ...m, images: m.images.map((img) => ({ mediaType: img.mediaType, base64: '', filePath: img.filePath })) } : m
        ),
        filesModified: a.filesModified,
        tokensUsed: a.tokensUsed,
        costUsd: a.costUsd,
        archived: a.archived || undefined,
        prUrl: a.prUrl || undefined,
      })),
  };
  window.orchestrator.saveState(data).catch(() => {});
}

// UI event types dispatched from the main process via IPC
export type AgentUIEvent =
  | { type: 'status_change'; status: AgentStatus }
  | { type: 'message'; message: ConversationMessage }
  | { type: 'tool_start'; toolCall: ToolCall }
  | { type: 'tool_end'; toolCall: ToolCall }
  | { type: 'file_modified'; filePath: string }
  | { type: 'files_synced'; files: string[] }
  | { type: 'cost_update'; costUsd: number; tokens: { input: number; output: number } }
  | { type: 'completed'; result: string; durationMs: number }
  | { type: 'error'; error: string }
  | { type: 'session_init'; sessionId: string };

export type TutorialStep = 'welcome' | 'create-agent' | 'give-task' | 'waiting-for-turn' | 'watch-work' | 'done';

export interface AgentStore {
  agents: Record<string, AgentState>;
  focusedAgentIds: string[];
  paneLayout: PaneNode | null;
  currentPreset: LayoutPreset;
  repoRoot: string | null;
  settings: AppSettings;
  tutorialStep: TutorialStep;
  tutorialDismissed: boolean;

  // Actions
  setRepoRoot: (path: string) => void;
  closeProject: () => void;                                    // abort all agents, return to picker
  reconnectSession: () => Promise<boolean>;                    // reconnect to main process after refresh
  createAgent: () => void;                                     // empty pane, no worktree
  sendMessage: (agentId: string, message: string, images?: import('../../shared/types').ImageAttachment[]) => void;
  interruptAgent: (agentId: string) => void;                   // SIGINT — stop turn, stay alive
  abortAgent: (agentId: string) => void;
  deleteAgent: (agentId: string) => void;                      // remove worktree + state
  focusAgent: (agentId: string) => void;
  unfocusAgent: (agentId: string) => void;
  archiveAgent: (agentId: string) => void;
  unarchiveAgent: (agentId: string) => void;
  updatePaneRatio: (path: number[], ratio: number) => void;
  cycleLayout: () => void;
  loadSettings: () => void;
  saveSettings: (settings: AppSettings) => void;
  startTutorial: () => void;
  dismissTutorial: () => void;
  advanceTutorial: (to: TutorialStep) => void;

  // Internal
  handleAgentEvent: (agentId: string, event: AgentUIEvent) => void;
}

export const useAgentStore = create<AgentStore>((set, get) => ({
  agents: {},
  focusedAgentIds: [],
  paneLayout: null,
  currentPreset: 'tiled' as LayoutPreset,
  repoRoot: null,
  settings: { ...DEFAULT_SETTINGS },
  tutorialStep: 'welcome' as TutorialStep,
  tutorialDismissed: false,

  setRepoRoot: async (repoPath) => {
    set({ repoRoot: repoPath });

    // Tell main process about the repo root so it survives renderer refreshes
    window.orchestrator.setSessionRepo(repoPath).catch(() => {});

    // Ensure settings are loaded before checking autoResume
    const settings = await window.orchestrator.loadSettings();
    set({ settings });

    const saved = await window.orchestrator.loadState(repoPath);

    // Load tutorial state — dismiss for existing users too
    if (saved?.tutorialDismissed || (saved?.agents?.length ?? 0) > 0) {
      set({ tutorialDismissed: true, tutorialStep: 'done' as TutorialStep });
    }

    if (!saved?.agents?.length) return;

    if (!settings.autoResume) return;

    const restoredAgents: Record<string, AgentState> = {};
    const focusedIds: string[] = [];

    for (const savedAgent of saved.agents) {
      const agentId = await window.orchestrator.restoreAgent({
        name: savedAgent.name,
        prompt: savedAgent.prompt,
        color: savedAgent.color,
        branch: savedAgent.branch,
        sessionId: savedAgent.sessionId ?? null,
        repoRoot: repoPath,
      });

      if (!agentId) continue;

      // Reload image base64 data from disk for any messages with images
      const conversation = savedAgent.conversation ?? [];
      for (const msg of conversation) {
        if (!msg.images) continue;
        for (const img of msg.images) {
          if (img.filePath && !img.base64) {
            try {
              const data = await window.orchestrator.loadImage(repoPath, img.filePath);
              if (data) img.base64 = data;
            } catch { /* image file missing */ }
          }
        }
      }

      restoredAgents[agentId] = {
        config: {
          id: agentId,
          name: savedAgent.name,
          prompt: savedAgent.prompt,
          color: savedAgent.color,
          repoRoot: repoPath,
          worktreePath: '',
          branch: savedAgent.branch,
        },
        status: 'idle',
        conversation,
        currentToolCall: null,
        filesModified: savedAgent.filesModified ?? [],
        tokensUsed: savedAgent.tokensUsed ?? { input: 0, output: 0 },
        costUsd: savedAgent.costUsd ?? 0,
        sessionId: savedAgent.sessionId ?? undefined,
        lastActivity: Date.now(),
        archived: savedAgent.archived ?? false,
        prUrl: savedAgent.prUrl ?? undefined,
      };

      if (!savedAgent.archived && focusedIds.length < get().settings.maxPanes) {
        focusedIds.push(agentId);
      }

      colorIndex++;
    }

    if (Object.keys(restoredAgents).length > 0) {
      const allFocused = [...get().focusedAgentIds, ...focusedIds].slice(0, get().settings.maxPanes);
      set((state) => ({
        agents: { ...state.agents, ...restoredAgents },
        focusedAgentIds: allFocused,
        paneLayout: buildLayout(allFocused, get().currentPreset),
      }));
    }
  },

  closeProject: async () => {
    // Persist current state before clearing (must happen while repoRoot is still set)
    await persistState(get());

    // Kill all spawned agent processes (they stay alive between turns)
    for (const [agentId, agent] of Object.entries(get().agents)) {
      if (agent.config.branch) {
        window.orchestrator.abortAgent(agentId).catch(() => {});
      }
    }

    set({
      repoRoot: null,
      agents: {},
      focusedAgentIds: [],
      paneLayout: null,
      currentPreset: 'tiled' as LayoutPreset,
      tutorialStep: 'welcome' as TutorialStep,
      tutorialDismissed: false,
    });
  },

  reconnectSession: async () => {
    const session = await window.orchestrator.getSessionState();
    if (!session.repoRoot || session.agents.length === 0) {
      // No live session in main — if we at least know the repo, set it (triggers normal restore)
      if (session.repoRoot) {
        get().setRepoRoot(session.repoRoot);
        return true;
      }
      return false;
    }

    const repoRoot = session.repoRoot;
    const settings = await window.orchestrator.loadSettings();
    set({ repoRoot, settings });

    // Load persisted state for renderer-only fields (archived, prUrl, images)
    const saved = await window.orchestrator.loadState(repoRoot);
    const savedByBranch = new Map<string, PersistedAgentState>();
    if (saved?.agents) {
      for (const a of saved.agents) savedByBranch.set(a.branch, a);
    }

    // Load tutorial state
    if (saved?.tutorialDismissed || (saved?.agents?.length ?? 0) > 0) {
      set({ tutorialDismissed: true, tutorialStep: 'done' as TutorialStep });
    }

    const restoredAgents: Record<string, AgentState> = {};
    const focusedIds: string[] = [];

    for (const liveAgent of session.agents) {
      const persisted = savedByBranch.get(liveAgent.config.branch);

      // Use live conversation from main (has the latest state), but fall back to
      // persisted if main has none (e.g. agent was restored but hasn't been messaged yet)
      let conversation = liveAgent.conversation.length > 0
        ? liveAgent.conversation
        : (persisted?.conversation ?? []);

      // Reload image base64 data from disk
      for (const msg of conversation) {
        if (!msg.images) continue;
        for (const img of msg.images) {
          if (img.filePath && !img.base64) {
            try {
              const data = await window.orchestrator.loadImage(repoRoot, img.filePath);
              if (data) img.base64 = data;
            } catch { /* image file missing */ }
          }
        }
      }

      restoredAgents[liveAgent.id] = {
        config: liveAgent.config,
        status: liveAgent.status,
        conversation,
        currentToolCall: null,
        filesModified: liveAgent.filesModified,
        tokensUsed: liveAgent.tokens,
        costUsd: liveAgent.costUsd,
        sessionId: liveAgent.sessionId ?? undefined,
        lastActivity: Date.now(),
        archived: persisted?.archived ?? false,
        prUrl: persisted?.prUrl ?? undefined,
      };

      const isArchived = persisted?.archived ?? false;
      if (!isArchived && focusedIds.length < settings.maxPanes) {
        focusedIds.push(liveAgent.id);
      }

      colorIndex++;
    }

    if (Object.keys(restoredAgents).length > 0) {
      set({
        agents: restoredAgents,
        focusedAgentIds: focusedIds,
        paneLayout: buildLayout(focusedIds, get().currentPreset),
      });
    }

    return true;
  },

  createAgent: () => {
    const localId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const color = nextColor();
    const repoRoot = get().repoRoot ?? '';

    const initialState: AgentState = {
      config: {
        id: localId,
        name: '',
        prompt: '',
        color,
        repoRoot,
        worktreePath: '',
        branch: '',
      },
      status: 'idle',
      conversation: [],
      currentToolCall: null,
      filesModified: [],
      tokensUsed: { input: 0, output: 0 },
      costUsd: 0,
      lastActivity: Date.now(),
      archived: false,
    };

    set((state) => {
      const maxPanes = get().settings.maxPanes;
      let focused: string[];
      let layout: PaneNode | null;

      if (state.focusedAgentIds.length >= maxPanes) {
        // Evict oldest, remove from tree, add new
        const evictedId = state.focusedAgentIds[0];
        focused = [...state.focusedAgentIds.slice(1), localId];
        const afterRemove = state.paneLayout ? removeLeaf(state.paneLayout, evictedId) : null;
        layout = afterRemove ? insertLeaf(afterRemove, localId) : { type: 'leaf', agentId: localId };
      } else {
        focused = [...state.focusedAgentIds, localId];
        layout = state.paneLayout ? insertLeaf(state.paneLayout, localId) : { type: 'leaf', agentId: localId };
      }

      return {
        agents: { ...state.agents, [localId]: initialState },
        focusedAgentIds: focused,
        paneLayout: layout,
      };
    });

    // Tutorial: advance from create-agent to give-task
    if (get().tutorialStep === 'create-agent') {
      get().advanceTutorial('give-task');
    }
  },

  sendMessage: async (agentId, message, images) => {
    const agent = get().agents[agentId];
    if (!agent) return;
    const repoRoot = get().repoRoot;
    if (!repoRoot) return;

    // If agent has no branch yet, this is the first message — need to create worktree + spawn
    if (!agent.config.branch) {
      const name = autoName(message);
      try {
        const realAgentId = await window.orchestrator.spawnAgent({ name, prompt: message, color: agent.config.color, repoRoot, images: images && images.length > 0 ? images : undefined });

        const slugName = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        const branch = `orchestrator/${slugName}-${realAgentId.slice(0, 8)}`;

        // Add the first user message to the conversation
        const firstMessage: ConversationMessage = {
          id: `user-${Date.now()}`,
          role: 'user',
          content: message,
          images: images && images.length > 0 ? images : undefined,
          timestamp: Date.now(),
        };

        // Replace the local placeholder with the real agent
        set((state) => {
          const { [agentId]: _removed, ...rest } = state.agents;
          const updatedAgent: AgentState = {
            ...agent,
            config: {
              ...agent.config,
              id: realAgentId,
              name,
              prompt: message,
              branch,
            },
            status: 'thinking',
            conversation: [firstMessage],
            lastActivity: Date.now(),
          };

          // Update focused IDs and pane tree to point to the new real ID
          const focusedAgentIds = state.focusedAgentIds.map(
            (id) => id === agentId ? realAgentId : id
          );
          const paneLayout = state.paneLayout ? replaceAgentId(state.paneLayout, agentId, realAgentId) : null;

          return {
            agents: { ...rest, [realAgentId]: updatedAgent },
            focusedAgentIds,
            paneLayout,
          };
        });
        persistState(get());

        // Tutorial: advance from give-task — watch-work will trigger when agent completes first turn
        if (get().tutorialStep === 'give-task') {
          set({ tutorialStep: 'waiting-for-turn' as TutorialStep });
        }
      } catch (err) {
        console.error('Failed to spawn agent:', err);
      }
      return;
    }

    // Agent already initialized — just send the message
    window.orchestrator.sendMessage(agentId, message, images);
  },

  interruptAgent: (agentId) => {
    window.orchestrator.interruptAgent(agentId);
  },

  abortAgent: (agentId) => {
    window.orchestrator.abortAgent(agentId);
  },

  deleteAgent: (agentId) => {
    const agent = get().agents[agentId];

    // Kill process + remove worktree if it exists
    if (agent?.config.branch) {
      window.orchestrator.abortAgent(agentId).catch(() => {});
      window.orchestrator.removeWorktree(agentId).catch(() => {});
    }

    set((state) => {
      const { [agentId]: _removed, ...rest } = state.agents;
      return {
        agents: rest,
        focusedAgentIds: state.focusedAgentIds.filter((id) => id !== agentId),
        paneLayout: state.paneLayout ? removeLeaf(state.paneLayout, agentId) : null,
      };
    });
    persistState(get());
  },

  focusAgent: (agentId) => {
    set((state) => {
      if (state.focusedAgentIds.includes(agentId)) {
        // Toggle off — unfocus
        const focused = state.focusedAgentIds.filter((id) => id !== agentId);
        return {
          focusedAgentIds: focused,
          paneLayout: state.paneLayout ? removeLeaf(state.paneLayout, agentId) : null,
        };
      }
      const maxPanes = get().settings.maxPanes;
      let focused: string[];
      let layout: PaneNode | null;
      if (state.focusedAgentIds.length >= maxPanes) {
        const evictedId = state.focusedAgentIds[0];
        focused = [...state.focusedAgentIds.slice(1), agentId];
        const afterRemove = state.paneLayout ? removeLeaf(state.paneLayout, evictedId) : null;
        layout = afterRemove ? insertLeaf(afterRemove, agentId) : { type: 'leaf', agentId };
      } else {
        focused = [...state.focusedAgentIds, agentId];
        layout = state.paneLayout ? insertLeaf(state.paneLayout, agentId) : { type: 'leaf', agentId };
      }
      return { focusedAgentIds: focused, paneLayout: layout };
    });
  },

  unfocusAgent: (agentId) => {
    set((state) => ({
      focusedAgentIds: state.focusedAgentIds.filter((id) => id !== agentId),
      paneLayout: state.paneLayout ? removeLeaf(state.paneLayout, agentId) : null,
    }));
  },

  archiveAgent: (agentId) => {
    set((state) => {
      const agent = state.agents[agentId];
      if (!agent) return state;
      return {
        agents: { ...state.agents, [agentId]: { ...agent, archived: true } },
        focusedAgentIds: state.focusedAgentIds.filter((id) => id !== agentId),
        paneLayout: state.paneLayout ? removeLeaf(state.paneLayout, agentId) : null,
      };
    });
    persistState(get());
  },

  unarchiveAgent: (agentId) => {
    set((state) => {
      const agent = state.agents[agentId];
      if (!agent) return state;
      const alreadyFocused = state.focusedAgentIds.includes(agentId);
      let focused: string[];
      let layout: PaneNode | null;
      if (alreadyFocused) {
        focused = state.focusedAgentIds;
        layout = state.paneLayout;
      } else if (state.focusedAgentIds.length >= get().settings.maxPanes) {
        const evictedId = state.focusedAgentIds[0];
        focused = [...state.focusedAgentIds.slice(1), agentId];
        const afterRemove = state.paneLayout ? removeLeaf(state.paneLayout, evictedId) : null;
        layout = afterRemove ? insertLeaf(afterRemove, agentId) : { type: 'leaf', agentId };
      } else {
        focused = [...state.focusedAgentIds, agentId];
        layout = state.paneLayout ? insertLeaf(state.paneLayout, agentId) : { type: 'leaf', agentId };
      }
      return {
        agents: { ...state.agents, [agentId]: { ...agent, archived: false } },
        focusedAgentIds: focused,
        paneLayout: layout,
      };
    });
    persistState(get());
  },

  updatePaneRatio: (path, ratio) => {
    set((state) => ({
      paneLayout: state.paneLayout ? updateRatio(state.paneLayout, path, ratio) : null,
    }));
  },

  cycleLayout: () => {
    set((state) => {
      const ids = state.focusedAgentIds;
      if (ids.length === 0) return state;
      const next = nextPreset(state.currentPreset);
      return {
        currentPreset: next,
        paneLayout: buildLayout(ids, next),
      };
    });
  },

  loadSettings: async () => {
    const settings = await window.orchestrator.loadSettings();
    set({ settings });
  },

  saveSettings: async (settings) => {
    set({ settings });
    await window.orchestrator.saveSettings(settings);
  },

  startTutorial: () => set({ tutorialStep: 'welcome', tutorialDismissed: false }),

  dismissTutorial: () => {
    set({ tutorialStep: 'done', tutorialDismissed: true });
    persistState(get());
  },

  advanceTutorial: (to) => {
    if (get().tutorialDismissed) return;
    set({ tutorialStep: to });
    if (to === 'done') {
      set({ tutorialDismissed: true });
      persistState(get());
    }
  },

  handleAgentEvent: (agentId, event) => {
    set((state) => {
      const agent = state.agents[agentId];
      if (!agent) return state;

      const updated = applyEvent(agent, event);
      return {
        agents: { ...state.agents, [agentId]: updated },
      };
    });
    if (event.type === 'message' || event.type === 'completed' || event.type === 'status_change') {
      persistState(get());
    }

    // Tutorial: show archive/PR tooltips after first turn completes
    if (event.type === 'completed' && get().tutorialStep === 'waiting-for-turn') {
      get().advanceTutorial('watch-work');
    }
  },
}));

function applyEvent(agent: AgentState, event: AgentUIEvent): AgentState {
  const now = Date.now();

  switch (event.type) {
    case 'status_change': {
      const clearTool = event.status === 'idle' || event.status === 'error' || event.status === 'aborted';
      return { ...agent, status: event.status, currentToolCall: clearTool ? null : agent.currentToolCall, lastActivity: now };
    }

    case 'message': {
      const prUrl = extractPrUrl(event.message.content) ?? agent.prUrl;
      return { ...agent, conversation: [...agent.conversation, event.message], prUrl, lastActivity: now };
    }

    case 'tool_start':
      return { ...agent, status: 'tool_running', currentToolCall: event.toolCall, lastActivity: now };

    case 'tool_end': {
      const conversation = [...agent.conversation];
      for (let i = conversation.length - 1; i >= 0; i--) {
        if (conversation[i].role === 'assistant') {
          const msg = { ...conversation[i] };
          msg.toolCalls = [...(msg.toolCalls ?? []), event.toolCall];
          conversation[i] = msg;
          break;
        }
      }
      const prUrl = (event.toolCall.output ? extractPrUrl(event.toolCall.output) : undefined) ?? agent.prUrl;
      return { ...agent, currentToolCall: null, conversation, prUrl, lastActivity: now };
    }

    case 'file_modified': {
      const filesModified = agent.filesModified.includes(event.filePath)
        ? agent.filesModified
        : [...agent.filesModified, event.filePath];
      return { ...agent, filesModified, lastActivity: now };
    }

    case 'files_synced':
      return { ...agent, filesModified: event.files, lastActivity: now };

    case 'cost_update':
      return { ...agent, costUsd: event.costUsd, tokensUsed: { input: event.tokens.input, output: event.tokens.output }, lastActivity: now };

    case 'completed':
      return { ...agent, status: 'idle', currentToolCall: null, lastActivity: now };

    case 'error':
      return { ...agent, status: 'error', error: event.error, currentToolCall: null, lastActivity: now };

    case 'session_init':
      return { ...agent, sessionId: event.sessionId, lastActivity: now };

    default:
      return agent;
  }
}
