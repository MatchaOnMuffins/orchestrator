import React, { useMemo, useState } from 'react';
import { AlertTriangle, ChevronRight, ChevronDown, File, Folder, FolderOpen, X } from 'lucide-react';
import { normalizeWorktreePath } from '../../shared/types';
import { useAgentStore } from '../store/agent-store';

/** A node in the file tree — either a directory or a file with agent info. */
interface TreeNode {
  name: string;
  /** Agent IDs that modified this file (empty for directories) */
  agentIds: string[];
  /** Whether 2+ agents modified this file */
  isOverlap: boolean;
  /** Whether this subtree contains any overlaps */
  hasOverlapDescendant: boolean;
  children: Map<string, TreeNode>;
}

function buildTree(
  fileMap: Map<string, Set<string>>,
): { root: TreeNode; overlapCount: number } {
  const root: TreeNode = { name: '', agentIds: [], isOverlap: false, hasOverlapDescendant: false, children: new Map() };
  let overlapCount = 0;

  for (const [path, agentIds] of fileMap) {
    const parts = path.split('/');
    let current = root;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!current.children.has(part)) {
        current.children.set(part, {
          name: part,
          agentIds: [],
          isOverlap: false,
          hasOverlapDescendant: false,
          children: new Map(),
        });
      }
      current = current.children.get(part)!;

      // Last segment = file leaf
      if (i === parts.length - 1) {
        current.agentIds = Array.from(agentIds);
        current.isOverlap = agentIds.size > 1;
        if (current.isOverlap) overlapCount++;
      }
    }
  }

  // Propagate hasOverlapDescendant up the tree
  function markOverlaps(node: TreeNode): boolean {
    let has = node.isOverlap;
    for (const child of node.children.values()) {
      if (markOverlaps(child)) has = true;
    }
    node.hasOverlapDescendant = has;
    return has;
  }
  markOverlaps(root);

  return { root, overlapCount };
}

function TreeNodeRow({
  node,
  depth,
  isDir,
  agentColorMap,
}: {
  node: TreeNode;
  depth: number;
  isDir: boolean;
  agentColorMap: Map<string, { color: string; name: string; branch: string }>;
}) {
  // Auto-expand directories that contain overlaps, collapse others
  const [expanded, setExpanded] = useState(node.hasOverlapDescendant);
  const paddingLeft = 8 + depth * 14;

  // Sort children: directories first, then files. Overlaps first within each group.
  const sortedChildren = useMemo(() => {
    const entries = Array.from(node.children.values());
    return entries.sort((a, b) => {
      const aIsDir = a.children.size > 0;
      const bIsDir = b.children.size > 0;
      if (aIsDir !== bIsDir) return aIsDir ? -1 : 1;
      const aOverlap = a.isOverlap || a.hasOverlapDescendant;
      const bOverlap = b.isOverlap || b.hasOverlapDescendant;
      if (aOverlap !== bOverlap) return aOverlap ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [node.children]);

  if (!isDir) {
    // File leaf
    return (
      <div
        className={`flex items-center gap-1 py-[2px] pr-2 text-[11px] ${node.isOverlap ? 'bg-[#4d3300]/10' : ''}`}
        style={{ paddingLeft }}
      >
        <span className="w-3 shrink-0" />
        {node.isOverlap ? (
          <AlertTriangle size={11} className="shrink-0 text-[#ffaa00]" />
        ) : (
          <File size={11} className="shrink-0 text-[#6f609f]" />
        )}
        <span className={`truncate ${node.isOverlap ? 'text-[#ffaa00] font-medium' : 'text-[#c5bfd9]'}`}>
          {node.name}
        </span>
        {/* Agent color dots */}
        <div className="flex items-center gap-0.5 ml-auto shrink-0">
          {node.agentIds.map((id) => {
            const info = agentColorMap.get(id);
            if (!info) return null;
            return (
              <span
                key={id}
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: info.color }}
                title={`${info.name} (${info.branch})`}
              />
            );
          })}
        </div>
      </div>
    );
  }

  // Directory
  return (
    <>
      <button
        onClick={() => setExpanded((v) => !v)}
        className="flex items-center gap-1 w-full text-left py-[2px] pr-2 hover:bg-[#2c2640]/50 transition-colors text-[11px] text-[#8b80b3]"
        style={{ paddingLeft }}
      >
        {expanded ? (
          <ChevronDown size={11} className="shrink-0 text-[#404059]" />
        ) : (
          <ChevronRight size={11} className="shrink-0 text-[#404059]" />
        )}
        {expanded ? (
          <FolderOpen size={11} className={`shrink-0 ${node.hasOverlapDescendant ? 'text-[#ffaa00]' : 'text-[#6f609f]'}`} />
        ) : (
          <Folder size={11} className={`shrink-0 ${node.hasOverlapDescendant ? 'text-[#ffaa00]' : 'text-[#6f609f]'}`} />
        )}
        <span className="truncate">{node.name}</span>
        {node.hasOverlapDescendant && !expanded && (
          <AlertTriangle size={8} className="shrink-0 text-[#ffaa00] ml-auto" />
        )}
      </button>
      {expanded &&
        sortedChildren.map((child) => (
          <TreeNodeRow
            key={child.name}
            node={child}
            depth={depth + 1}
            isDir={child.children.size > 0}
            agentColorMap={agentColorMap}
          />
        ))}
    </>
  );
}

export default function FileActivity({ onClose }: { onClose: () => void }) {
  const agents = useAgentStore((s) => s.agents);

  const repoRoot = useAgentStore((s) => s.repoRoot);

  const { root, overlapCount, fileCount, agentCount } = useMemo(() => {
    const fileMap = new Map<string, Set<string>>();

    let agentsTouching = 0;
    for (const agent of Object.values(agents)) {
      if (agent.archived || agent.filesModified.length === 0) continue;
      agentsTouching++;
      for (const filePath of agent.filesModified) {
        const relative = normalizeWorktreePath(filePath, repoRoot ?? undefined);
        if (!fileMap.has(relative)) fileMap.set(relative, new Set());
        fileMap.get(relative)!.add(agent.config.id);
      }
    }

    const { root, overlapCount } = buildTree(fileMap);
    return { root, overlapCount, fileCount: fileMap.size, agentCount: agentsTouching };
  }, [agents, repoRoot]);

  const agentColorMap = useMemo(() => {
    const map = new Map<string, { color: string; name: string; branch: string }>();
    for (const agent of Object.values(agents)) {
      map.set(agent.config.id, { color: agent.config.color, name: agent.config.name, branch: agent.config.branch });
    }
    return map;
  }, [agents]);

  // Sort top-level children
  const sortedTopLevel = useMemo(() => {
    const entries = Array.from(root.children.values());
    return entries.sort((a, b) => {
      const aIsDir = a.children.size > 0;
      const bIsDir = b.children.size > 0;
      if (aIsDir !== bIsDir) return aIsDir ? -1 : 1;
      const aOverlap = a.isOverlap || a.hasOverlapDescendant;
      const bOverlap = b.isOverlap || b.hasOverlapDescendant;
      if (aOverlap !== bOverlap) return aOverlap ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [root]);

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
              {overlapCount}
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

      {/* Tree */}
      <div className="flex-1 overflow-y-auto min-h-0 py-1 scrollbar-thin">
        {fileCount === 0 ? (
          <div className="px-3 py-4 text-center text-[11px] text-[#404059]">
            No files modified yet
          </div>
        ) : (
          sortedTopLevel.map((child) => (
            <TreeNodeRow
              key={child.name}
              node={child}
              depth={0}
              isDir={child.children.size > 0}
              agentColorMap={agentColorMap}
            />
          ))
        )}
      </div>

      {/* Agent legend */}
      {agentCount > 0 && (
        <div className="shrink-0 border-t border-[#2c2640] px-3 py-1.5 flex flex-col gap-1">
          <span className="text-[9px] font-semibold uppercase tracking-wider text-[#404059]">Agents</span>
          {Object.values(agents)
            .filter((a) => !a.archived && a.filesModified.length > 0)
            .map((a) => (
              <div key={a.config.id} className="flex items-center gap-1.5 text-[10px] text-[#8b80b3] min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: a.config.color }}
                />
                <span className="truncate font-medium text-[#c5bfd9]">{a.config.name}</span>
                <span className="truncate text-[#404059] ml-auto" title={a.config.branch}>
                  {a.config.branch}
                </span>
              </div>
            ))}
        </div>
      )}

      {/* Footer */}
      <div className="shrink-0 border-t border-[#2c2640] px-3 py-1.5">
        <span className="text-[10px] text-[#404059]">
          {fileCount} file{fileCount !== 1 ? 's' : ''} across {agentCount} agent{agentCount !== 1 ? 's' : ''}
        </span>
      </div>
    </div>
  );
}
