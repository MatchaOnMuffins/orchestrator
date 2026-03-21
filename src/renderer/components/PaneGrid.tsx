import { GitBranch, Layers, Zap } from 'lucide-react';
import { useAgentStore } from '../store/agent-store';
import AgentPane from './AgentPane';

function getGrid(count: number) {
  if (count <= 1) return { cols: 1, rows: 1 };
  if (count <= 2) return { cols: 2, rows: 1 };
  if (count <= 4) return { cols: 2, rows: 2 };
  if (count <= 6) return { cols: 3, rows: 2 };
  return { cols: 3, rows: 3 };
}

function WelcomeScreen() {
  const advanceTutorial = useAgentStore((s) => s.advanceTutorial);
  const dismissTutorial = useAgentStore((s) => s.dismissTutorial);

  return (
    <div className="flex flex-1 items-center justify-center">
      <div className="max-w-md text-center px-6">
        <h2 className="text-xl font-bold text-[#f1eff5] mb-2">Welcome to Orchestrator</h2>
        <p className="text-sm text-[#8b80b3] mb-6">
          Run multiple Claude agents in parallel, each on its own git branch.
        </p>

        <div className="flex flex-col gap-3 mb-8 text-left">
          <div className="flex items-start gap-3 px-4 py-3 rounded-lg bg-[#161320] border border-[#2c2640]">
            <GitBranch size={16} className="text-[#00cccc] mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-medium text-[#c5bfd9]">Isolated branches</p>
              <p className="text-[11px] text-[#6f609f] mt-0.5">Each agent works in its own worktree — no merge conflicts</p>
            </div>
          </div>
          <div className="flex items-start gap-3 px-4 py-3 rounded-lg bg-[#161320] border border-[#2c2640]">
            <Layers size={16} className="text-[#00cccc] mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-medium text-[#c5bfd9]">Parallel work</p>
              <p className="text-[11px] text-[#6f609f] mt-0.5">Run multiple agents at once for different tasks</p>
            </div>
          </div>
          <div className="flex items-start gap-3 px-4 py-3 rounded-lg bg-[#161320] border border-[#2c2640]">
            <Zap size={16} className="text-[#00cccc] mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-medium text-[#c5bfd9]">Full observability</p>
              <p className="text-[11px] text-[#6f609f] mt-0.5">Watch every tool call, file change, and token in real-time</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            onClick={() => advanceTutorial('create-agent')}
            className="px-5 py-2 text-sm font-medium rounded-lg bg-[#009999] hover:bg-[#00cccc] text-[#0f0d16] transition-colors"
          >
            Quick tour
          </button>
          <button
            onClick={dismissTutorial}
            className="px-4 py-2 text-sm text-[#6f609f] hover:text-[#c5bfd9] transition-colors"
          >
            Skip
          </button>
        </div>
      </div>
    </div>
  );
}

export default function PaneGrid() {
  const focusedAgentIds = useAgentStore((s) => s.focusedAgentIds);
  const tutorialStep = useAgentStore((s) => s.tutorialStep);
  const tutorialDismissed = useAgentStore((s) => s.tutorialDismissed);
  const count = focusedAgentIds.length;

  if (count === 0) {
    // Show welcome tutorial if not dismissed and no agents exist
    if (!tutorialDismissed && tutorialStep === 'welcome') {
      return <WelcomeScreen />;
    }
    return <div className="flex flex-1 items-center justify-center text-sm text-[#404059]">Click an agent above or press + New to create one</div>;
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
