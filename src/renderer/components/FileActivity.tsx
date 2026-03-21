import React, { useMemo } from 'react';
import { AlertTriangle, FileText, X } from 'lucide-react';
import { normalizeWorktreePath } from '../../shared/types';
import { useAgentStore } from '../store/agent-store';

interface FileEntry {
  /** Relative file path */
  path: string;
  /** Agent IDs that modified this file */
  agentIds: string[];
  /** Whether 2+ agents modified this file (conflict risk) */
  isOverlap: boolean;
}

export default function FileActivity({ onClose }: { onClose: () => void }) {
  const agents = useAgentStore((s) => s.agents);
  const repoRoot = useAgentStore((s) => s.repoRoot);

  const { files, overlapCount } = useMemo(() => {
    const fileMap = new Map<string, Set<string>>();

    for (const agent of Object.values(agents)) {
      if (agent.archived) continue;
      for (const filePath of agent.filesModified) {
        const relative = normalizeWorktreePath(filePath, repoRoot ?? undefined);
        if (!relative) continue;
        if (!fileMap.has(relative)) fileMap.set(relative, new Set());
        fileMap.get(relative)!.add(agent.config.id);
      }
    }

    const files: FileEntry[] = [];
    let overlapCount = 0;

    for (const [path, agentIds] of fileMap) {
      const isOverlap = agentIds.size > 1;
      if (isOverlap) overlapCount++;
      files.push({ path, agentIds: Array.from(agentIds), isOverlap });
    }

    // Sort: overlaps first, then alphabetical
    files.sort((a, b) => {
      if (a.isOverlap !== b.isOverlap) return a.isOverlap ? -1 : 1;
      return a.path.localeCompare(b.path);
    });

    return { files, overlapCount };
  }, [agents, repoRoot]);

  const agentColorMap = useMemo(() => {
    const map = new Map<string, { color: string; name: string }>();
    for (const agent of Object.values(agents)) {
      map.set(agent.config.id, { color: agent.config.color, name: agent.config.name });
    }
    return map;
  }, [agents]);

  return (
    <div className="w-64 shrink-0 border-l border-[#2c2640] bg-[#0f0d16] flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#2c2640] shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#404059]">
            File Activity
          </span>
          {overlapCount > 0 && (
            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#4d3300] text-[#ffaa00]">
              <AlertTriangle size={9} />
              {overlapCount} overlap{overlapCount > 1 ? 's' : ''}
            </span>
          )}
        </div>
        <button
          onClick={onClose}
          className="p-0.5 rounded hover:bg-[#2c2640] text-[#6f609f] hover:text-[#c5bfd9] transition-colors"
        >
          <X size={12} />
        </button>
      </div>

      {/* File list */}
      <div className="flex-1 overflow-y-auto min-h-0 py-1 scrollbar-thin">
        {files.length === 0 ? (
          <div className="px-3 py-4 text-center text-[11px] text-[#404059]">
            No files modified yet
          </div>
        ) : (
          files.map((file) => {
            const filename = file.path.split('/').pop() ?? file.path;
            const dir = file.path.includes('/')
              ? file.path.slice(0, file.path.lastIndexOf('/') + 1)
              : '';

            return (
              <div
                key={file.path}
                className={`px-3 py-1 ${file.isOverlap ? 'bg-[#4d3300]/10' : ''}`}
              >
                <div className="flex items-center gap-1.5">
                  {file.isOverlap ? (
                    <AlertTriangle size={11} className="shrink-0 text-[#ffaa00]" />
                  ) : (
                    <FileText size={11} className="shrink-0 text-[#6f609f]" />
                  )}
                  <span className="text-[11px] truncate text-[#6f609f]">
                    {dir}
                    <span className={file.isOverlap ? 'text-[#ffaa00] font-medium' : 'text-[#c5bfd9]'}>
                      {filename}
                    </span>
                  </span>
                </div>
                {/* Agent dots */}
                <div className="flex items-center gap-1 mt-0.5 ml-[18px]">
                  {file.agentIds.map((id) => {
                    const info = agentColorMap.get(id);
                    if (!info) return null;
                    return (
                      <span
                        key={id}
                        className="flex items-center gap-1"
                        title={info.name}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: info.color }}
                        />
                        <span className="text-[10px] text-[#6f609f]">{info.name}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer summary */}
      <div className="shrink-0 border-t border-[#2c2640] px-3 py-1.5">
        <span className="text-[10px] text-[#404059]">
          {files.length} file{files.length !== 1 ? 's' : ''} across {Object.values(agents).filter(a => !a.archived && a.filesModified.length > 0).length} agent{Object.values(agents).filter(a => !a.archived && a.filesModified.length > 0).length !== 1 ? 's' : ''}
        </span>
      </div>
    </div>
  );
}
