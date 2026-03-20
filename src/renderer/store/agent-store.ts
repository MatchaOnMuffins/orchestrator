import { create } from 'zustand';
import type {
  AgentState,
  AgentStatus,
  ConversationMessage,
  ToolCall,
} from '../../shared/types';

const MAX_PANES = 4;

// UI event types dispatched from the main process via IPC
export type AgentUIEvent =
  | { type: 'status_change'; status: AgentStatus }
  | { type: 'message'; message: ConversationMessage }
  | { type: 'tool_start'; toolCall: ToolCall }
  | { type: 'tool_end'; toolCall: ToolCall }
  | { type: 'file_modified'; filePath: string }
  | { type: 'cost_update'; costUsd: number; tokens: { input: number; output: number } }
  | { type: 'completed'; result: string; durationMs: number }
  | { type: 'error'; error: string };

export interface AgentStore {
  agents: Record<string, AgentState>;
  focusedAgentIds: string[];    // ordered list of agents shown in panes (max 4)
  showLaunchPanel: boolean;

  // Actions
  spawnAgent: (name: string, prompt: string, color: string, repoRoot: string) => Promise<void>;
  sendMessage: (agentId: string, message: string) => void;
  abortAgent: (agentId: string) => void;
  focusAgent: (agentId: string) => void;
  unfocusAgent: (agentId: string) => void;
  setShowLaunchPanel: (show: boolean) => void;

  // Internal - called by event listener
  handleAgentEvent: (agentId: string, event: AgentUIEvent) => void;
}

export const useAgentStore = create<AgentStore>((set, get) => ({
  agents: {},
  focusedAgentIds: [],
  showLaunchPanel: false,

  spawnAgent: async (name, prompt, color, repoRoot) => {
    const agentId = await window.embedder.spawnAgent({ name, prompt, color, repoRoot });

    const slugName = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const branch = `embedder/${slugName}-${agentId.slice(0, 8)}`;

    const now = Date.now();
    const initialState: AgentState = {
      config: {
        id: agentId,
        name,
        prompt,
        color,
        repoRoot,
        worktreePath: '',
        branch,
      },
      status: 'idle',
      conversation: [],
      currentToolCall: null,
      filesModified: [],
      tokensUsed: { input: 0, output: 0 },
      costUsd: 0,
      lastActivity: now,
    };

    set((state) => {
      // Auto-focus the new agent, respecting the pane cap
      const focused = state.focusedAgentIds.includes(agentId)
        ? state.focusedAgentIds
        : state.focusedAgentIds.length >= MAX_PANES
          ? [...state.focusedAgentIds.slice(1), agentId]
          : [...state.focusedAgentIds, agentId];

      return {
        agents: { ...state.agents, [agentId]: initialState },
        focusedAgentIds: focused,
      };
    });
  },

  sendMessage: (agentId, message) => {
    window.embedder.sendMessage(agentId, message);
  },

  abortAgent: (agentId) => {
    window.embedder.abortAgent(agentId);
  },

  focusAgent: (agentId) => {
    set((state) => {
      // Toggle: if already focused, unfocus it
      if (state.focusedAgentIds.includes(agentId)) {
        return {
          focusedAgentIds: state.focusedAgentIds.filter((id) => id !== agentId),
        };
      }
      // Cap at MAX_PANES — drop the oldest pane if full
      const focused = state.focusedAgentIds.length >= MAX_PANES
        ? [...state.focusedAgentIds.slice(1), agentId]
        : [...state.focusedAgentIds, agentId];
      return { focusedAgentIds: focused };
    });
  },

  unfocusAgent: (agentId) => {
    set((state) => ({
      focusedAgentIds: state.focusedAgentIds.filter((id) => id !== agentId),
    }));
  },

  setShowLaunchPanel: (show) => {
    set({ showLaunchPanel: show });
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
  },
}));

function applyEvent(agent: AgentState, event: AgentUIEvent): AgentState {
  const now = Date.now();

  switch (event.type) {
    case 'status_change':
      return {
        ...agent,
        status: event.status,
        lastActivity: now,
      };

    case 'message':
      return {
        ...agent,
        conversation: [...agent.conversation, event.message],
        lastActivity: now,
      };

    case 'tool_start':
      return {
        ...agent,
        status: 'tool_running',
        currentToolCall: event.toolCall,
        lastActivity: now,
      };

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

      return {
        ...agent,
        currentToolCall: null,
        conversation,
        lastActivity: now,
      };
    }

    case 'file_modified': {
      const filesModified = agent.filesModified.includes(event.filePath)
        ? agent.filesModified
        : [...agent.filesModified, event.filePath];

      return {
        ...agent,
        filesModified,
        lastActivity: now,
      };
    }

    case 'cost_update':
      return {
        ...agent,
        costUsd: event.costUsd,
        tokensUsed: {
          input: event.tokens.input,
          output: event.tokens.output,
        },
        lastActivity: now,
      };

    case 'completed':
      return {
        ...agent,
        status: 'idle',
        lastActivity: now,
      };

    case 'error':
      return {
        ...agent,
        status: 'error',
        error: event.error,
        lastActivity: now,
      };

    default:
      return agent;
  }
}
