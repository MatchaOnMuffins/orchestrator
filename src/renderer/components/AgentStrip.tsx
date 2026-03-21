import { useState, useRef, useEffect } from 'react';
import ReactDOM from 'react-dom';
import { Archive, GitPullRequest } from 'lucide-react';
import { useAgentStore } from '../store/agent-store';
import type { AgentStatus } from '../../shared/types';

function TabTooltip({ text, anchorRef }: { text: string; anchorRef: React.RefObject<HTMLElement | null> }) {
  const [visible, setVisible] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const el = anchorRef.current;
    if (!el) return;
    const show = () => {
      timerRef.current = setTimeout(() => {
        const rect = el.getBoundingClientRect();
        setPos({ x: rect.left, y: rect.bottom + 4 });
        setVisible(true);
      }, 400);
    };
    const hide = () => { clearTimeout(timerRef.current); setVisible(false); };
    el.addEventListener('mouseenter', show);
    el.addEventListener('mouseleave', hide);
    return () => { el.removeEventListener('mouseenter', show); el.removeEventListener('mouseleave', hide); clearTimeout(timerRef.current); };
  }, [anchorRef]);

  if (!visible || !pos) return null;

  return ReactDOM.createPortal(
    <div
      className="fixed z-[9999] max-w-[420px] min-w-[200px] max-h-[300px] overflow-y-auto rounded-lg border border-[#404059] bg-[#1a1630] shadow-2xl px-3.5 py-2.5 pointer-events-none animate-in fade-in duration-150"
      style={{ left: pos.x, top: pos.y }}
    >
      <p className="text-[11px] text-[#c5bfd9] leading-relaxed whitespace-pre-wrap break-words">{text}</p>
    </div>,
    document.body
  );
}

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

const STATUS_LABEL: Record<AgentStatus, string> = {
  idle: 'Idle', thinking: 'Thinking...', streaming: 'Streaming...',
  tool_running: 'Running tool...', completed: 'Completed', error: 'Error', aborted: 'Aborted',
};

function AgentTab({ agent, isFocused, onFocus }: { agent: ReturnType<typeof useAgentStore.getState>['agents'][string]; isFocused: boolean; onFocus: (id: string) => void }) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const isActive = agent.status === 'thinking' || agent.status === 'tool_running' || agent.status === 'streaming';
  const prompt = agent.config.prompt || '';
  const name = prompt
    ? prompt.slice(0, 60).replace(/\s+/g, ' ').trim() + (prompt.length > 60 ? '…' : '')
    : agent.config.name || 'New agent';
  return (
    <div className="relative shrink-0">
      <button
        ref={btnRef}
        onClick={() => onFocus(agent.config.id)}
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
      {prompt && <TabTooltip text={prompt} anchorRef={btnRef} />}
    </div>
  );
}

export default function AgentStrip() {
  const agents = useAgentStore((s) => s.agents);
  const focusedAgentIds = useAgentStore((s) => s.focusedAgentIds);
  const focusAgent = useAgentStore((s) => s.focusAgent);
  const unarchiveAgent = useAgentStore((s) => s.unarchiveAgent);
  const deleteAgent = useAgentStore((s) => s.deleteAgent);
  const unfocusAgent = useAgentStore((s) => s.unfocusAgent);

  const [archiveOpen, setArchiveOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const agentList = Object.values(agents);
  const activeAgents = agentList.filter((a) => !a.archived);
  const archivedAgents = agentList.filter((a) => a.archived);
  const focusedSet = new Set(focusedAgentIds);

  // Close dropdown on outside click
  useEffect(() => {
    if (!archiveOpen) return;
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setArchiveOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [archiveOpen]);

  if (agentList.length === 0) return null;

  return (
    <div
      className="flex items-end gap-0.5 min-w-0"
      style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
    >
      {/* Archive dropdown — left side */}
      {archivedAgents.length > 0 && (
        <div className="relative shrink-0" ref={dropdownRef}>
          <button
            onClick={() => setArchiveOpen((v) => !v)}
            className={[
              'flex items-center gap-1 px-2 py-1 text-[11px] rounded-t-md transition-colors border-x border-t',
              archiveOpen
                ? 'bg-[#161320] text-[#c5bfd9] border-[#404059] translate-y-[1px]'
                : 'bg-transparent text-[#6f609f] border-transparent hover:text-[#8b80b3] hover:bg-[#161320]/50',
            ].join(' ')}
          >
            <Archive size={11} />
            <span>{archivedAgents.length}</span>
          </button>

          {archiveOpen && (
            <div className="absolute top-full left-0 mt-[1px] z-50 w-56 rounded-md border border-[#404059] bg-[#161320] shadow-xl overflow-hidden">
              <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#404059] border-b border-[#2c2640]">
                Archived
              </div>
              {archivedAgents.map((agent) => {
                const isActive = agent.status === 'thinking' || agent.status === 'tool_running' || agent.status === 'streaming';
                return (
                  <div
                    key={agent.config.id}
                    className="flex items-center gap-2 px-2.5 py-1.5 hover:bg-[#2c2640] transition-colors group cursor-pointer"
                    onClick={() => {
                      const isFocused = focusedAgentIds.includes(agent.config.id);
                      if (isFocused) { unfocusAgent(agent.config.id); } else { focusAgent(agent.config.id); }
                      setArchiveOpen(false);
                    }}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: agent.config.color }}
                    />
                    <span className="text-[11px] text-[#c5bfd9] truncate flex-1">
                      {agent.config.name || 'New agent'}
                    </span>
                    {agent.prUrl && (
                      <button
                        onClick={(e) => { e.stopPropagation(); if (agent.prUrl) window.orchestrator.openExternal(agent.prUrl); }}
                        className="text-[10px] px-1 py-0.5 rounded bg-[#1a2636] text-[#5378ac] hover:bg-[#263a50] hover:text-[#7593bd] transition-colors shrink-0"
                        title={agent.prUrl}
                      >
                        <GitPullRequest size={10} />
                      </button>
                    )}
                    <span className={`text-[10px] shrink-0 ${isActive ? 'text-[#00ffff]' : 'text-[#6f609f]'}`}>
                      {STATUS_LABEL[agent.status]}
                    </span>
                    <button
                      onClick={(e) => { e.stopPropagation(); unarchiveAgent(agent.config.id); setArchiveOpen(false); }}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-[#2c2640] text-[#8b80b3] hover:bg-[#423960] hover:text-[#c5bfd9] transition-colors opacity-0 group-hover:opacity-100 shrink-0"
                    >
                      Restore
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Active agent tabs */}
      <div
        className="flex items-end gap-0.5 overflow-x-auto min-w-0"
        style={{ scrollbarWidth: 'none' } as React.CSSProperties}
      >
      {activeAgents.map((agent) => (
        <AgentTab
          key={agent.config.id}
          agent={agent}
          isFocused={focusedSet.has(agent.config.id)}
          onFocus={focusAgent}
        />
      ))}
      </div>
    </div>
  );
}
