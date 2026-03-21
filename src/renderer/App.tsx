import React, { useEffect, useMemo, useState } from 'react';
import { FolderOpen, Plus, CheckCircle, Settings, LayoutGrid, Activity, ArrowLeftRight } from 'lucide-react';
import { normalizeWorktreePath } from '../shared/types';
import { useAgentStore } from './store/agent-store';
import { useAgentEvents } from './hooks/use-agent-events';
import AgentStrip from './components/AgentStrip';
import PaneGrid from './components/PaneGrid';
import FileActivity from './components/FileActivity';
import SettingsModal from './components/SettingsModal';
import TutorialOverlay from './components/TutorialOverlay';

function fmtTok(n: number): string { return n < 1000 ? String(n) : n < 1e6 ? `${(n/1000).toFixed(1)}k` : `${(n/1e6).toFixed(2)}M`; }

function ProjectPicker() {
  const setRepoRoot = useAgentStore((s) => s.setRepoRoot);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [claudeVersion, setClaudeVersion] = useState<string | null>(null);

  useEffect(() => {
    window.orchestrator.getClaudeVersion().then(setClaudeVersion);
  }, []);

  const handlePick = async () => {
    setError(null);
    const folder = await window.orchestrator.pickFolder();
    if (!folder) return;
    setChecking(true);
    try {
      const root = await window.orchestrator.getRepoRoot(folder);
      setRepoRoot(root);
    } catch {
      setError('Selected folder is not a git repository');
      setChecking(false);
    }
  };

  return (
    <div className="h-screen bg-[#0f0d16] flex items-center justify-center" style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}>
      <div className="w-full max-w-sm mx-4 text-center" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
        <h1 className="text-2xl font-bold text-[#f1eff5] mb-1">Orchestrator</h1>
        <p className="text-sm text-[#8b80b3] mb-8">Multi-agent Claude Code orchestrator</p>

        <button
          onClick={handlePick}
          disabled={checking}
          className="w-full flex items-center justify-center gap-2 py-3 text-sm font-medium rounded-lg
                     bg-[#2c2640] hover:bg-[#423960] text-[#c5bfd9] border border-[#404059]
                     disabled:opacity-50 transition-colors"
        >
          <FolderOpen size={16} />
          {checking ? 'Checking...' : 'Open Git Repository'}
        </button>
        {error && <p className="text-xs text-[#cc6699] mt-3">{error}</p>}

        {claudeVersion && (
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#6f609f] mt-6">
            <CheckCircle size={12} className="text-[#009999]" />
            Claude Code {claudeVersion}
          </p>
        )}
      </div>
    </div>
  );
}

export default function App() {
  useAgentEvents();
  const repoRoot = useAgentStore((s) => s.repoRoot);
  const agents = useAgentStore((s) => s.agents);
  const createAgent = useAgentStore((s) => s.createAgent);
  const cycleLayout = useAgentStore((s) => s.cycleLayout);
  const currentPreset = useAgentStore((s) => s.currentPreset);
  const focusedCount = useAgentStore((s) => s.focusedAgentIds.length);
  const closeProject = useAgentStore((s) => s.closeProject);
  const loadSettings = useAgentStore((s) => s.loadSettings);
  const [showSettings, setShowSettings] = useState(false);
  const [showFileActivity, setShowFileActivity] = useState(false);

  // Check for file overlaps across agents for the badge
  const overlapCount = useMemo(() => {
    const fileMap = new Map<string, number>();
    for (const agent of Object.values(agents)) {
      if (agent.archived) continue;
      for (const filePath of agent.filesModified) {
        const relative = normalizeWorktreePath(filePath, repoRoot ?? undefined);
        fileMap.set(relative, (fileMap.get(relative) ?? 0) + 1);
      }
    }
    let count = 0;
    for (const v of fileMap.values()) if (v > 1) count++;
    return count;
  }, [agents, repoRoot]);

  useEffect(() => { loadSettings(); }, [loadSettings]);

  // On mount, try to reconnect to an existing main process session (handles Cmd+R refresh)
  const reconnectSession = useAgentStore((s) => s.reconnectSession);
  useEffect(() => {
    if (!repoRoot) {
      reconnectSession();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const { totalCost, totalInput, totalOutput } = useMemo(
    () => Object.values(agents).reduce(
      (acc, a) => ({
        totalCost: acc.totalCost + a.costUsd,
        totalInput: acc.totalInput + a.tokensUsed.input,
        totalOutput: acc.totalOutput + a.tokensUsed.output,
      }),
      { totalCost: 0, totalInput: 0, totalOutput: 0 },
    ),
    [agents],
  );

  if (!repoRoot) return <ProjectPicker />;

  const projectName = repoRoot.split('/').pop() ?? repoRoot;

  return (
    <div className="h-screen bg-[#0f0d16] text-[#e2dfec] flex flex-col">
      <div
        className="flex items-end shrink-0 bg-[#0f0d16] pl-20 pr-3 pt-1 pb-0 border-b border-[#2c2640] relative z-10"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      >
        <button
          onClick={closeProject}
          className="flex items-center gap-1 text-[11px] font-semibold text-[#6f609f] hover:text-[#8b80b3] shrink-0 select-none mb-1.5 mr-3 transition-colors"
          title="Switch repository"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          <ArrowLeftRight size={10} />
          {projectName}
        </button>

        <AgentStrip />

        <div className="flex-1 min-w-[60px]" />

        <div
          className="flex items-center gap-2 shrink-0 mb-1.5"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          {totalCost > 0 && (
            <span className="text-[11px] text-[#6f609f]">${totalCost.toFixed(2)} · in:{fmtTok(totalInput)} out:{fmtTok(totalOutput)}</span>
          )}
          {focusedCount >= 2 && (
            <button
              onClick={cycleLayout}
              className="p-1 rounded hover:bg-[#2c2640] transition-colors"
              title={`Layout: ${currentPreset}`}
            >
              <LayoutGrid size={13} style={{ color: '#8b80b3' }} />
            </button>
          )}
          <button
            onClick={() => setShowFileActivity(v => !v)}
            className={`p-1 rounded transition-colors relative ${showFileActivity ? 'bg-[#006666]' : 'hover:bg-[#2c2640]'}`}
            title="File activity"
          >
            <Activity size={13} style={{ color: showFileActivity ? '#00ffff' : '#8b80b3' }} />
            {overlapCount > 0 && !showFileActivity && (
              <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#ffaa00] text-[#0f0d16] text-[7px] font-bold flex items-center justify-center">
                {overlapCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setShowSettings(true)}
            className="p-1 rounded hover:bg-[#2c2640] transition-colors"
            title="Settings"
          >
            <Settings size={13} style={{ color: '#8b80b3' }} />
          </button>
          <button
            onClick={createAgent}
            data-tutorial="new-agent-btn"
            className="flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded
                       bg-[#009999] hover:bg-[#00cccc] text-[#0f0d16] transition-colors"
          >
            <Plus size={11} />
            New
          </button>
        </div>
      </div>

      <div className="flex flex-1 min-h-0 min-w-0 overflow-hidden">
        <PaneGrid />
        {showFileActivity && <FileActivity onClose={() => setShowFileActivity(false)} />}
      </div>

      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
      <TutorialOverlay />
    </div>
  );
}
