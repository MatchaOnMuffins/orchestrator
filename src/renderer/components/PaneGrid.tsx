import { useAgentStore } from '../store/agent-store';
import AgentPane from './AgentPane';

const gridClasses: Record<number, string> = {
  1: 'grid-cols-1 grid-rows-1',
  2: 'grid-cols-2 grid-rows-1',
  3: 'grid-cols-2 grid-rows-2',
  4: 'grid-cols-2 grid-rows-2',
};

export default function PaneGrid() {
  const focusedAgentIds = useAgentStore((s) => s.focusedAgentIds);
  const count = focusedAgentIds.length;

  if (count === 0) {
    return <div className="flex flex-1 items-center justify-center text-sm text-[#404059]">Click an agent above to open a pane</div>;
  }

  return (
    <div className={`grid min-h-0 flex-1 ${gridClasses[count] ?? 'grid-cols-2 grid-rows-2'}`}>
      {focusedAgentIds.map((id, index) => (
        <div key={id} className={[
          'min-h-0 min-w-0 overflow-hidden border-[#2c2640]',
          count === 3 && index === 0 ? 'col-span-2' : '',
          count >= 2 && index % 2 === 0 && index !== focusedAgentIds.length - 1 && !(count === 3 && index === 0) ? 'border-r' : '',
          count >= 3 && index < (count === 3 ? 1 : 2) ? 'border-b' : '',
          count === 3 && index === 0 ? 'border-b' : '',
          count === 3 && index === 1 ? 'border-r' : '',
        ].filter(Boolean).join(' ')}>
          <AgentPane agentId={id} />
        </div>
      ))}
    </div>
  );
}
