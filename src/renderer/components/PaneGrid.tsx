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
  const tutorialStep = useAgentStore((s) => s.tutorialStep);
  const tutorialDismissed = useAgentStore((s) => s.tutorialDismissed);
  const advanceTutorial = useAgentStore((s) => s.advanceTutorial);
  const dismissTutorial = useAgentStore((s) => s.dismissTutorial);
  const count = focusedAgentIds.length;

  if (count === 0) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <p className="text-sm text-[#404059]">Click + New to create an agent</p>
          {!tutorialDismissed && tutorialStep === 'welcome' && (
            <div className="flex items-center gap-3 px-4 py-2.5 rounded-lg border border-[#2c2640] bg-[#161320]">
              <span className="text-xs text-[#6f609f]">First time?</span>
              <button
                onClick={() => advanceTutorial('create-agent')}
                className="text-xs text-[#00cccc] hover:text-[#00ffff] transition-colors"
              >
                Take a quick tour
              </button>
              <span className="text-[#2c2640]">|</span>
              <button
                onClick={dismissTutorial}
                className="text-xs text-[#404059] hover:text-[#6f609f] transition-colors"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
      </div>
    );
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
