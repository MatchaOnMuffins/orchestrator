import React, { useMemo, useState } from 'react';
import { FolderOpen, Plus } from 'lucide-react';
import { useAgentStore } from './store/agent-store';
import { useAgentEvents } from './hooks/use-agent-events';
import AgentStrip from './components/AgentStrip';
import PaneGrid from './components/PaneGrid';

// ---------------------------------------------------------------------------
// Project picker
// ---------------------------------------------------------------------------

function ProjectPicker() {
  const setRepoRoot = useAgentStore((s) => s.setRepoRoot);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const handlePick = async () => {
    setError(null);
    const folder = await window.embedder.pickFolder();
    if (!folder) return;

    setChecking(true);
    try {
      const root = await window.embedder.getRepoRoot(folder);
      setRepoRoot(root);
    } catch {
      setError('Selected folder is not a git repository');
      setChecking(false);
    }
  };

  return (
    <div className="h-screen bg-[#0f0f0f] flex items-center justify-center" style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}>
      <div className="w-full max-w-sm mx-4 text-center" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
        <h1 className="text-2xl font-bold text-white mb-1">Embedder</h1>
        <p className="text-sm text-gray-500 mb-8">
          Multi-agent Claude Code orchestrator
        </p>

        <button
          onClick={handlePick}
          disabled={checking}
          className="w-full flex items-center justify-center gap-2 py-3 text-sm font-medium rounded-lg
                     bg-white/10 hover:bg-white/15 text-gray-200 border border-gray-700
                     disabled:opacity-50 transition-colors"
        >
          <FolderOpen size={16} />
          {checking ? 'Checking...' : 'Open Git Repository'}
        </button>

        {error && (
          <p className="text-xs text-red-400 mt-3">{error}</p>
        )}

        <p className="text-[11px] text-gray-600 mt-6">
          Each agent gets its own worktree branch
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main app
// ---------------------------------------------------------------------------

export default function App() {
  useAgentEvents();
  const repoRoot = useAgentStore((s) => s.repoRoot);
  const agents = useAgentStore((s) => s.agents);
  const createAgent = useAgentStore((s) => s.createAgent);

  const totalCost = useMemo(
    () => Object.values(agents).reduce((sum, a) => sum + a.costUsd, 0),
    [agents],
  );

  if (!repoRoot) {
    return <ProjectPicker />;
  }

  const projectName = repoRoot.split('/').pop() ?? repoRoot;

  return (
    <div className="h-screen bg-[#0f0f0f] text-gray-100 flex flex-col">
      {/* Title bar — fully draggable */}
      <div
        className="flex items-end shrink-0 bg-[#0f0f0f] pl-20 pr-3 pt-1 pb-0 border-b border-white/10"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      >
        <span className="text-[11px] font-semibold text-gray-500 shrink-0 select-none mb-1.5 mr-3">
          {projectName}
        </span>

        {/* Tabs sit at bottom of the bar */}
        <AgentStrip />

        {/* Spacer — stays draggable */}
        <div className="flex-1 min-w-[60px]" />

        {/* Right controls */}
        <div
          className="flex items-center gap-2 shrink-0 mb-1.5"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          {totalCost > 0 && (
            <span className="text-[11px] text-gray-500">
              ${totalCost.toFixed(2)}
            </span>
          )}
          <button
            onClick={createAgent}
            className="flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded bg-white/10 hover:bg-white/15 text-gray-300 transition-colors"
          >
            <Plus size={11} />
            New
          </button>
        </div>
      </div>

      <PaneGrid />
    </div>
  );
}
