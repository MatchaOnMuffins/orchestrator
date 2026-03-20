import { useMemo } from 'react';
import { useAgentStore } from './store/agent-store';
import { useAgentEvents } from './hooks/use-agent-events';
import AgentStrip from './components/AgentStrip';
import PaneGrid from './components/PaneGrid';
import { LaunchPanel } from './components/LaunchPanel';

function Header() {
  const agents = useAgentStore((s) => s.agents);
  const setShowLaunchPanel = useAgentStore((s) => s.setShowLaunchPanel);

  const { count, totalCost } = useMemo(() => {
    const entries = Object.values(agents);
    return {
      count: entries.length,
      totalCost: entries.reduce((sum, a) => sum + a.costUsd, 0),
    };
  }, [agents]);

  return (
    <header className="flex items-center justify-between pl-20 pr-4 py-2 border-b border-white/10 bg-[#0f0f0f] shrink-0" style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}>
      <h1 className="text-sm font-semibold tracking-wide text-gray-300">
        Embedder
      </h1>
      <div className="flex items-center gap-4 text-xs text-gray-500" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
        <span>
          {count} agent{count !== 1 ? 's' : ''}
          {totalCost > 0 && (
            <span className="ml-2 text-gray-400">
              ${totalCost.toFixed(2)}
            </span>
          )}
        </span>
        <button
          onClick={() => setShowLaunchPanel(true)}
          className="px-3 py-1 text-xs font-medium rounded bg-white/10 hover:bg-white/15 text-gray-200 transition-colors"
        >
          + New Agent
        </button>
      </div>
    </header>
  );
}

export default function App() {
  useAgentEvents();
  const showLaunchPanel = useAgentStore((s) => s.showLaunchPanel);
  const setShowLaunchPanel = useAgentStore((s) => s.setShowLaunchPanel);

  return (
    <div className="h-screen bg-[#0f0f0f] text-gray-100 flex flex-col">
      <Header />
      <AgentStrip />
      <PaneGrid />
      {showLaunchPanel && <LaunchPanel onClose={() => setShowLaunchPanel(false)} />}
    </div>
  );
}
