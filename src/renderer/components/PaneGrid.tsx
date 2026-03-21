import { useAgentStore } from '../store/agent-store';
import AgentPane from './AgentPane';

function getGrid(count: number) {
  if (count <= 1) return { cols: 1, rows: 1 };
  if (count <= 2) return { cols: 2, rows: 1 };
  if (count <= 4) return { cols: 2, rows: 2 };
  if (count <= 6) return { cols: 3, rows: 2 };
  return { cols: 3, rows: 3 };
}

export default function PaneGrid() {
  const focusedAgentIds = useAgentStore((s) => s.focusedAgentIds);
  const count = focusedAgentIds.length;

  if (count === 0) {
    return <div className="flex flex-1 items-center justify-center text-sm text-[#404059]">Click an agent above to open a pane</div>;
  }

  const { cols, rows } = getGrid(count);

  return (
    <div
      className="grid min-h-0 flex-1"
      style={{
        gridTemplateColumns: `repeat(${cols}, 1fr)`,
        gridTemplateRows: `repeat(${rows}, 1fr)`,
      }}
    >
      {focusedAgentIds.map((id, index) => {
        const col = index % cols;
        const isLastRow = index >= Math.floor((count - 1) / cols) * cols;
        const isLastInRow = col === cols - 1 || index === count - 1;

        return (
          <div
            key={id}
            className={[
              'min-h-0 min-w-0 overflow-hidden border-[#2c2640]',
              !isLastInRow ? 'border-r' : '',
              !isLastRow ? 'border-b' : '',
            ].filter(Boolean).join(' ')}
          >
            <AgentPane agentId={id} />
          </div>
        );
      })}
    </div>
  );
}
