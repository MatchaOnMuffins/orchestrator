import { create } from 'zustand';
import type {
  AgentState,
  AgentStatus,
  ConversationMessage,
  ToolCall,
} from '../../shared/types';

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
  selectedAgentId: string | null;
  view: 'dashboard' | 'detail';

  // Actions
  spawnAgent: (name: string, prompt: string, color: string, repoRoot: string) => Promise<void>;
  abortAgent: (agentId: string) => void;
  intervene: (agentId: string, message: string) => void;
  selectAgent: (agentId: string | null) => void;
  setView: (view: 'dashboard' | 'detail') => void;

  // Internal - called by event listener
  handleAgentEvent: (agentId: string, event: AgentUIEvent) => void;
}

export const useAgentStore = create<AgentStore>((set, get) => ({
  agents: {},
  selectedAgentId: null,
  view: 'dashboard',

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
        worktreePath: '', // filled by events or known from branch convention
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

    set((state) => ({
      agents: { ...state.agents, [agentId]: initialState },
    }));
  },

  abortAgent: (agentId) => {
    window.embedder.abortAgent(agentId);
  },

  intervene: (agentId, message) => {
    window.embedder.intervene(agentId, message);
  },

  selectAgent: (agentId) => {
    set({ selectedAgentId: agentId });
  },

  setView: (view) => {
    set({ view });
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
      // Attach the completed tool call to the last assistant message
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
        status: 'completed',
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
