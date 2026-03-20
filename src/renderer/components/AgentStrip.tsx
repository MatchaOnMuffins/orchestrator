import { useAgentStore } from '../store/agent-store';
import type { AgentStatus } from '../../shared/types';

function StatusIndicator({ status }: { status: AgentStatus }) {
  const isActive = status === 'thinking' || status === 'tool_running' || status === 'streaming';

  if (isActive) {
    return (
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-current" />
      </span>
    );
  }

  const map: Record<string, string> = {
    idle: '\u25CF',       // ●
    completed: '\u2713',  // ✓
    error: '\u2717',      // ✗
    aborted: '\u25CB',    // ○
  };

  return (
    <span className="text-[10px] leading-none">
      {map[status] ?? '\u25CF'}
    </span>
  );
}

export default function AgentStrip() {
  const agents = useAgentStore((s) => s.agents);
  const focusedAgentIds = useAgentStore((s) => s.focusedAgentIds);
  const focusAgent = useAgentStore((s) => s.focusAgent);

  const agentList = Object.values(agents);

  if (agentList.length === 0) {
    return (
      <div className="flex h-11 shrink-0 items-center px-4 pl-20 text-sm text-gray-500 border-b border-white/5">
        No agents yet &mdash; launch one above
      </div>
    );
  }

  const focusedSet = new Set(focusedAgentIds);

  return (
    <div
      className="flex h-11 shrink-0 items-center gap-2 overflow-x-auto px-4 pl-20 border-b border-white/5"
      style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
    >
      {/* Hide Webkit scrollbar via inline style sheet alternative —
          Tailwind's scrollbar-hide plugin may not be present, so we use
          the scrollbarWidth CSS property above plus a global style. */}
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
              'flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors',
              'bg-gray-800 hover:bg-gray-700',
              isFocused
                ? 'border-blue-500 ring-2 ring-blue-500/60'
                : 'border-gray-600',
              isActive ? 'text-white' : 'text-gray-300',
            ].join(' ')}
          >
            {/* Color dot */}
            <span
              className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: agent.config.color }}
            />

            {/* Name (truncated) */}
            <span className="max-w-[120px] truncate">{agent.config.name}</span>

            {/* Status indicator */}
            <span
              className={
                agent.status === 'error'
                  ? 'text-red-400'
                  : agent.status === 'completed'
                    ? 'text-green-400'
                    : agent.status === 'aborted'
                      ? 'text-gray-500'
                      : 'text-gray-400'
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
