import { useAgentStore } from '../store/agent-store';
import type { AgentStatus } from '../../shared/types';

function StatusDot({ status }: { status: AgentStatus }) {
  const isActive = status === 'thinking' || status === 'tool_running' || status === 'streaming';
  if (isActive) {
    return (
      <span className="relative flex h-1.5 w-1.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-75" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-current" />
      </span>
    );
  }
  if (status === 'error') return <span className="inline-flex h-1.5 w-1.5 rounded-full bg-[#cc6699]" />;
  if (status === 'aborted') return <span className="inline-flex h-1.5 w-1.5 rounded-full bg-[#404059]" />;
  return <span className="inline-flex h-1.5 w-1.5 rounded-full bg-current" />;
}

export default function AgentStrip() {
  const agents = useAgentStore((s) => s.agents);
  const focusedAgentIds = useAgentStore((s) => s.focusedAgentIds);
  const focusAgent = useAgentStore((s) => s.focusAgent);
  const agentList = Object.values(agents);
  const focusedSet = new Set(focusedAgentIds);
  if (agentList.length === 0) return null;

  return (
    <div
      className="flex items-end gap-0.5 overflow-x-auto shrink-0"
      style={{ scrollbarWidth: 'none', WebkitAppRegion: 'no-drag' } as React.CSSProperties}
    >
      {agentList.map((agent) => {
        const isFocused = focusedSet.has(agent.config.id);
        const isActive = agent.status === 'thinking' || agent.status === 'tool_running' || agent.status === 'streaming';
        const name = agent.config.prompt
          ? agent.config.prompt.slice(0, 60).replace(/\s+/g, ' ').trim() + (agent.config.prompt.length > 60 ? '…' : '')
          : agent.config.name || 'New agent';
        return (
          <button
            key={agent.config.id}
            onClick={() => focusAgent(agent.config.id)}
            className={[
              'flex items-center gap-1.5 px-3 py-1 text-[11px] rounded-t-md transition-colors shrink-0 border-x border-t',
              isFocused
                ? 'bg-[#161320] text-[#f1eff5] border-[#404059] translate-y-[1px]'
                : 'bg-transparent text-[#8b80b3] border-transparent hover:text-[#c5bfd9] hover:bg-[#161320]/50',
            ].join(' ')}
          >
            <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: agent.config.color }} />
            <span className="max-w-[240px] truncate">{name}</span>
            <span className={isActive ? 'text-[#00ffff]' : 'text-[#404059]'}>
              <StatusDot status={agent.status} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
