import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2, RotateCcw } from 'lucide-react';
import type { AppSettings } from '../../shared/types';
import { DEFAULT_SETTINGS } from '../../shared/types';
import { useAgentStore } from '../store/agent-store';

interface Props {
  onClose: () => void;
}

export default function SettingsModal({ onClose }: Props) {
  const settings = useAgentStore((s) => s.settings);
  const saveSettings = useAgentStore((s) => s.saveSettings);
  const startTutorial = useAgentStore((s) => s.startTutorial);

  const [draft, setDraft] = useState<AppSettings>({ ...settings });
  const [envEntries, setEnvEntries] = useState<[string, string][]>(
    Object.entries(settings.envVars).length > 0
      ? Object.entries(settings.envVars)
      : [],
  );

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const handleSave = () => {
    const envVars: Record<string, string> = {};
    for (const [k, v] of envEntries) {
      const key = k.trim();
      if (key) envVars[key] = v;
    }
    saveSettings({ ...draft, envVars });
    onClose();
  };

  const handleReset = () => {
    setDraft({ ...DEFAULT_SETTINGS });
    setEnvEntries([]);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.6)' }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className="w-full max-w-md rounded-lg border shadow-2xl"
        style={{ backgroundColor: '#161320', borderColor: '#2c2640' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b" style={{ borderColor: '#2c2640' }}>
          <h2 className="text-sm font-semibold" style={{ color: '#f1eff5' }}>Settings</h2>
          <button onClick={onClose} className="p-1 rounded hover:bg-[#2c2640] transition-colors">
            <X size={14} style={{ color: '#8b80b3' }} />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-5 max-h-[70vh] overflow-y-auto">

          {/* Environment Variables */}
          <section>
            <label className="block text-xs font-medium mb-2" style={{ color: '#c5bfd9' }}>
              Environment Variables
            </label>
            <p className="text-[11px] mb-2" style={{ color: '#6f609f' }}>
              Injected into agent processes alongside your shell environment.
            </p>
            <div className="space-y-1.5">
              {envEntries.map(([key, value], i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <input
                    className="flex-1 px-2 py-1 text-xs rounded border bg-[#2c2640] border-[#404059] text-[#e2dfec] placeholder-[#6f609f]
                               focus:outline-none focus:ring-1 focus:ring-[#00cccc] focus:border-[#00cccc]"
                    placeholder="KEY"
                    value={key}
                    onChange={(e) => {
                      const updated = [...envEntries];
                      updated[i] = [e.target.value, value];
                      setEnvEntries(updated);
                    }}
                  />
                  <span className="text-[10px]" style={{ color: '#6f609f' }}>=</span>
                  <input
                    className="flex-[2] px-2 py-1 text-xs rounded border bg-[#2c2640] border-[#404059] text-[#e2dfec] placeholder-[#6f609f]
                               focus:outline-none focus:ring-1 focus:ring-[#00cccc] focus:border-[#00cccc]"
                    placeholder="value"
                    value={value}
                    onChange={(e) => {
                      const updated = [...envEntries];
                      updated[i] = [key, e.target.value];
                      setEnvEntries(updated);
                    }}
                  />
                  <button
                    onClick={() => setEnvEntries(envEntries.filter((_, j) => j !== i))}
                    className="p-1 rounded hover:bg-[#2c2640] transition-colors"
                  >
                    <Trash2 size={12} style={{ color: '#cc6699' }} />
                  </button>
                </div>
              ))}
            </div>
            <button
              onClick={() => setEnvEntries([...envEntries, ['', '']])}
              className="flex items-center gap-1 mt-2 px-2 py-1 text-[11px] rounded border border-[#404059]
                         text-[#8b80b3] hover:bg-[#2c2640] hover:text-[#c5bfd9] transition-colors"
            >
              <Plus size={11} />
              Add variable
            </button>
          </section>

          {/* Max Panes */}
          <section>
            <label className="block text-xs font-medium mb-1" style={{ color: '#c5bfd9' }}>
              Max Panes
            </label>
            <p className="text-[11px] mb-2" style={{ color: '#6f609f' }}>
              Maximum number of agent panes visible at once.
            </p>
            <input
              type="number"
              min={1}
              max={9}
              className="w-20 px-2 py-1 text-xs rounded border bg-[#2c2640] border-[#404059] text-[#e2dfec]
                         focus:outline-none focus:ring-1 focus:ring-[#00cccc] focus:border-[#00cccc]"
              value={draft.maxPanes}
              onChange={(e) => setDraft({ ...draft, maxPanes: Math.max(1, Math.min(9, parseInt(e.target.value) || 1)) })}
            />
          </section>

          {/* Model Override */}
          <section>
            <label className="block text-xs font-medium mb-1" style={{ color: '#c5bfd9' }}>
              Model Override
            </label>
            <p className="text-[11px] mb-2" style={{ color: '#6f609f' }}>
              Pass <code className="text-[#00cccc]">--model</code> to agents. Leave blank for default.
            </p>
            <input
              className="w-full px-2 py-1 text-xs rounded border bg-[#2c2640] border-[#404059] text-[#e2dfec] placeholder-[#6f609f]
                         focus:outline-none focus:ring-1 focus:ring-[#00cccc] focus:border-[#00cccc]"
              placeholder="e.g. claude-sonnet-4-20250514"
              value={draft.modelOverride}
              onChange={(e) => setDraft({ ...draft, modelOverride: e.target.value })}
            />
          </section>

          {/* Replay Tutorial */}
          <section>
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-xs font-medium" style={{ color: '#c5bfd9' }}>
                  Tutorial
                </label>
                <p className="text-[11px] mt-0.5" style={{ color: '#6f609f' }}>
                  Replay the onboarding walkthrough.
                </p>
              </div>
              <button
                onClick={() => { startTutorial(); onClose(); }}
                className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] rounded border border-[#404059]
                           text-[#8b80b3] hover:bg-[#2c2640] hover:text-[#c5bfd9] transition-colors"
              >
                <RotateCcw size={11} />
                Replay
              </button>
            </div>
          </section>

          {/* Auto-Resume */}
          <section>
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-xs font-medium" style={{ color: '#c5bfd9' }}>
                  Auto-resume agents
                </label>
                <p className="text-[11px] mt-0.5" style={{ color: '#6f609f' }}>
                  Automatically reconnect agents when reopening a project.
                </p>
              </div>
              <button
                onClick={() => setDraft({ ...draft, autoResume: !draft.autoResume })}
                className="relative w-9 h-5 rounded-full transition-colors"
                style={{ backgroundColor: draft.autoResume ? '#009999' : '#404059' }}
              >
                <span
                  className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all"
                  style={{ left: draft.autoResume ? '18px' : '2px' }}
                />
              </button>
            </div>
          </section>

          {/* Show Commit Box */}
          <section>
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-xs font-medium" style={{ color: '#c5bfd9' }}>
                  Show commit panel
                </label>
                <p className="text-[11px] mt-0.5" style={{ color: '#6f609f' }}>
                  Enable per-agent git commit panel. Agents already commit as they work.
                </p>
              </div>
              <button
                onClick={() => setDraft({ ...draft, showCommitBox: !draft.showCommitBox })}
                className="relative w-9 h-5 rounded-full transition-colors"
                style={{ backgroundColor: draft.showCommitBox ? '#009999' : '#404059' }}
              >
                <span
                  className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all"
                  style={{ left: draft.showCommitBox ? '18px' : '2px' }}
                />
              </button>
            </div>
          </section>

          {/* Default Editor */}
          <section>
            <label className="block text-xs font-medium mb-1" style={{ color: '#c5bfd9' }}>
              Default Editor
            </label>
            <p className="text-[11px] mb-2" style={{ color: '#6f609f' }}>
              Editor to open when handing off a worktree.
            </p>
            <select
              className="w-full px-2 py-1 text-xs rounded border bg-[#2c2640] border-[#404059] text-[#e2dfec]
                         focus:outline-none focus:ring-1 focus:ring-[#00cccc] focus:border-[#00cccc]"
              value={draft.defaultEditor}
              onChange={(e) => setDraft({ ...draft, defaultEditor: e.target.value as AppSettings['defaultEditor'] })}
            >
              <option value="system">System default</option>
              <option value="code">VS Code</option>
              <option value="zed">Zed</option>
              <option value="cursor">Cursor</option>
            </select>
          </section>

          {/* Default Terminal */}
          <section>
            <label className="block text-xs font-medium mb-1" style={{ color: '#c5bfd9' }}>
              Default Terminal
            </label>
            <p className="text-[11px] mb-2" style={{ color: '#6f609f' }}>
              Terminal to open when handing off a worktree.
            </p>
            <select
              className="w-full px-2 py-1 text-xs rounded border bg-[#2c2640] border-[#404059] text-[#e2dfec]
                         focus:outline-none focus:ring-1 focus:ring-[#00cccc] focus:border-[#00cccc]"
              value={draft.defaultTerminal}
              onChange={(e) => setDraft({ ...draft, defaultTerminal: e.target.value as AppSettings['defaultTerminal'] })}
            >
              <option value="system">System default</option>
              <option value="iterm">iTerm2</option>
              <option value="warp">Warp</option>
              <option value="alacritty">Alacritty</option>
              <option value="kitty">Kitty</option>
              <option value="terminal">Terminal.app</option>
            </select>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t" style={{ borderColor: '#2c2640' }}>
          <button
            onClick={handleReset}
            className="px-3 py-1 text-[11px] rounded border border-[#404059] text-[#8b80b3]
                       hover:bg-[#2c2640] hover:text-[#c5bfd9] transition-colors"
          >
            Reset defaults
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3 py-1 text-[11px] rounded border border-[#404059] text-[#8b80b3]
                         hover:bg-[#2c2640] hover:text-[#c5bfd9] transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-3 py-1 text-[11px] font-medium rounded
                         bg-[#009999] hover:bg-[#00cccc] text-[#0f0d16] transition-colors"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
