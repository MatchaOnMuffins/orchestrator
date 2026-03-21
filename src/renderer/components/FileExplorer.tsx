import React, { useState, useEffect, useCallback } from 'react';
import { ChevronRight, ChevronDown, File, Folder, FolderOpen } from 'lucide-react';
import type { DirEntry } from '../../shared/types';
import { useAgentStore } from '../store/agent-store';

function useModifiedFiles(): Set<string> {
  const agents = useAgentStore((s) => s.agents);
  const [files, setFiles] = useState<Set<string>>(new Set());
  useEffect(() => {
    const all = new Set<string>();
    for (const agent of Object.values(agents)) for (const f of agent.filesModified) all.add(f);
    setFiles(all);
  }, [agents]);
  return files;
}

function extColor(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'ts': case 'tsx': return 'text-[#5378ac]';
    case 'js': case 'jsx': return 'text-[#7593bd]';
    case 'py': return 'text-[#8b80b3]';
    case 'rs': return 'text-[#cc6699]';
    case 'json': return 'text-[#6b6b94]';
    case 'md': return 'text-[#8989a9]';
    case 'css': case 'scss': return 'text-[#a89fc6]';
    case 'html': return 'text-[#7593bd]';
    default: return 'text-[#6f609f]';
  }
}

function TreeNode({ entry, depth, modifiedFiles }: { entry: DirEntry; depth: number; modifiedFiles: Set<string> }) {
  const [expanded, setExpanded] = useState(false);
  const [children, setChildren] = useState<DirEntry[] | null>(null);
  const isModified = modifiedFiles.has(entry.path);
  const hasModifiedChild = entry.isDirectory && Array.from(modifiedFiles).some((f) => f.startsWith(entry.path + '/'));

  const toggle = useCallback(async () => {
    if (!entry.isDirectory) return;
    if (expanded) { setExpanded(false); return; }
    if (children === null) { try { setChildren(await window.orchestrator.readDir(entry.path)); } catch { setChildren([]); } }
    setExpanded(true);
  }, [entry, expanded, children]);

  const paddingLeft = 8 + depth * 16;
  return (
    <>
      <button onClick={toggle}
        className={`flex items-center gap-1 w-full text-left py-[3px] pr-2 hover:bg-[#2c2640]/50 transition-colors text-[12px] ${isModified ? 'text-[#00ffff] font-medium' : 'text-[#8b80b3]'}`}
        style={{ paddingLeft }}>
        {entry.isDirectory ? (
          <>
            {expanded ? <ChevronDown size={12} className="shrink-0 text-[#404059]" /> : <ChevronRight size={12} className="shrink-0 text-[#404059]" />}
            {expanded
              ? <FolderOpen size={13} className={`shrink-0 ${hasModifiedChild ? 'text-[#00cccc]' : 'text-[#6f609f]'}`} />
              : <Folder size={13} className={`shrink-0 ${hasModifiedChild ? 'text-[#00cccc]' : 'text-[#6f609f]'}`} />}
          </>
        ) : (
          <><span className="w-3 shrink-0" /><File size={13} className={`shrink-0 ${isModified ? 'text-[#00ffff]' : extColor(entry.name)}`} /></>
        )}
        <span className="truncate">{entry.name}</span>
        {isModified && <span className="ml-auto shrink-0 w-1.5 h-1.5 rounded-full bg-[#00ffff]" />}
      </button>
      {expanded && children && (
        children.length === 0
          ? <div className="text-[11px] text-[#404059] py-0.5" style={{ paddingLeft: paddingLeft + 16 }}>Empty</div>
          : children.map((child) => <TreeNode key={child.path} entry={child} depth={depth + 1} modifiedFiles={modifiedFiles} />)
      )}
    </>
  );
}

export default function FileExplorer({ repoRoot }: { repoRoot: string }) {
  const [entries, setEntries] = useState<DirEntry[] | null>(null);
  const modifiedFiles = useModifiedFiles();
  useEffect(() => { window.orchestrator.readDir(repoRoot).then(setEntries).catch(() => setEntries([])); }, [repoRoot]);
  if (entries === null) return <div className="p-3 text-[11px] text-[#404059]">Loading...</div>;
  return (
    <div className="h-full overflow-y-auto py-1 scrollbar-thin">
      {entries.map((entry) => <TreeNode key={entry.path} entry={entry} depth={0} modifiedFiles={modifiedFiles} />)}
    </div>
  );
}
