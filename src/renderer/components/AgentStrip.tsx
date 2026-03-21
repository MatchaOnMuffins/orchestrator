import { useAgentStore } from '../store/agent-store';
import type { AgentStatus } from '../../shared/types';

function StatusIndicator({ status }: { status: AgentStatus }) {
  const isActive = status === 'thinking' || status === 'tool_running' || status === 'streaming';

  if (isActive) {
    return (
      <span className="relative flex h-1.5 w-1.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-75" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-current" />
      </span>
    );
  }

  if (status === 'error') return <span className="text-[9px] leading-none">✗</span>;
  if (status === 'aborted') return <span className="text-[9px] leading-none">○</span>;
  return <span className="inline-flex h-1.5 w-1.5 rounded-full bg-current" />;
}

export default function AgentStrip() {
  const agents = useAgentStore((s) => s.agents);
  const focusedAgentIds = useAgentStore((s) => s.focusedAgentIds);
  const focusAgent = useAgentStore((s) => s.focusAgent);

  const agentList = Object.values(agents);

  if (agentList.length === 0) {
    return (
      <span className="text-[11px] text-gray-600">No agents yet</span>
    );
  }

  const focusedSet = new Set(focusedAgentIds);

  return (
    <div
      className="flex items-center gap-1.5 overflow-x-auto"
      style={{ scrollbarWidth: 'none' }}
    >
      {agentList.map((agent) => {
        const isFocused = focusedSet.has(agent.config.id);
        const isActive =
          agent.status === 'thinking' ||
          agent.status === 'tool_running' ||
          agent.status === 'streaming';

        return (
          <button
            key={agent.config.id}
            onClick={() => focusAgent(agent.config.id)}
            className={[
              'flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] transition-colors',
              'hover:bg-gray-700',
              isFocused
                ? 'border-blue-500/70 bg-blue-500/15 text-white'
                : 'border-gray-700 bg-gray-800/80 text-gray-400',
              isActive ? 'text-white' : '',
            ].join(' ')}
          >
            <span
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: agent.config.color }}
            />
            <span className="max-w-[180px] truncate">{agent.config.name}</span>
            <span
              className={
                agent.status === 'error'
                  ? 'text-red-400'
                  : isActive
                    ? 'text-blue-400'
                    : 'text-gray-500'
              }
            >
              <StatusIndicator status={agent.status} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
