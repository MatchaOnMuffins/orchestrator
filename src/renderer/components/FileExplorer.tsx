import React, { useState, useEffect, useCallback } from 'react';
import {
  ChevronRight,
  ChevronDown,
  File,
  Folder,
  FolderOpen,
} from 'lucide-react';
import type { DirEntry } from '../../shared/types';
import { useAgentStore } from '../store/agent-store';

// ---------------------------------------------------------------------------
// Collect all modified files across all agents
// ---------------------------------------------------------------------------

function useModifiedFiles(): Set<string> {
  const agents = useAgentStore((s) => s.agents);
  const [files, setFiles] = useState<Set<string>>(new Set());

  useEffect(() => {
    const all = new Set<string>();
    for (const agent of Object.values(agents)) {
      for (const f of agent.filesModified) {
        all.add(f);
      }
    }
    setFiles(all);
  }, [agents]);

  return files;
}

// ---------------------------------------------------------------------------
// File icon color by extension
// ---------------------------------------------------------------------------

function extColor(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'ts':
    case 'tsx':
      return 'text-blue-400';
    case 'js':
    case 'jsx':
      return 'text-yellow-400';
    case 'py':
      return 'text-green-400';
    case 'rs':
      return 'text-orange-400';
    case 'json':
      return 'text-yellow-300';
    case 'md':
      return 'text-gray-400';
    case 'css':
    case 'scss':
      return 'text-pink-400';
    case 'html':
      return 'text-orange-300';
    default:
      return 'text-gray-500';
  }
}

// ---------------------------------------------------------------------------
// Tree node
// ---------------------------------------------------------------------------

function TreeNode({
  entry,
  depth,
  modifiedFiles,
}: {
  entry: DirEntry;
  depth: number;
  modifiedFiles: Set<string>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [children, setChildren] = useState<DirEntry[] | null>(null);
  const [loading, setLoading] = useState(false);

  const isModified = modifiedFiles.has(entry.path);
  // Check if any modified file starts with this directory path
  const hasModifiedChild =
    entry.isDirectory &&
    Array.from(modifiedFiles).some((f) => f.startsWith(entry.path + '/'));

  const toggle = useCallback(async () => {
    if (!entry.isDirectory) return;

    if (expanded) {
      setExpanded(false);
      return;
    }

    if (children === null) {
      setLoading(true);
      try {
        const entries = await window.embedder.readDir(entry.path);
        setChildren(entries);
      } catch {
        setChildren([]);
      }
      setLoading(false);
    }
    setExpanded(true);
  }, [entry, expanded, children]);

  const paddingLeft = 8 + depth * 16;

  return (
    <>
      <button
        onClick={toggle}
        className={`flex items-center gap-1 w-full text-left py-[3px] pr-2 hover:bg-white/5 transition-colors text-[12px] ${
          isModified ? 'text-amber-300' : 'text-gray-400'
        }`}
        style={{ paddingLeft }}
      >
        {entry.isDirectory ? (
          <>
            {expanded ? (
              <ChevronDown size={12} className="shrink-0 text-gray-500" />
            ) : (
              <ChevronRight size={12} className="shrink-0 text-gray-500" />
            )}
            {expanded ? (
              <FolderOpen size={13} className={`shrink-0 ${hasModifiedChild ? 'text-amber-400' : 'text-gray-500'}`} />
            ) : (
              <Folder size={13} className={`shrink-0 ${hasModifiedChild ? 'text-amber-400' : 'text-gray-500'}`} />
            )}
          </>
        ) : (
          <>
            <span className="w-3 shrink-0" />
            <File size={13} className={`shrink-0 ${isModified ? 'text-amber-400' : extColor(entry.name)}`} />
          </>
        )}
        <span className="truncate">{entry.name}</span>
        {isModified && (
          <span className="ml-auto shrink-0 w-1.5 h-1.5 rounded-full bg-amber-400" />
        )}
      </button>

      {expanded && children && (
        <>
          {children.length === 0 ? (
            <div
              className="text-[11px] text-gray-600 py-0.5"
              style={{ paddingLeft: paddingLeft + 16 }}
            >
              Empty
            </div>
          ) : (
            children.map((child) => (
              <TreeNode
                key={child.path}
                entry={child}
                depth={depth + 1}
                modifiedFiles={modifiedFiles}
              />
            ))
          )}
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// File explorer
// ---------------------------------------------------------------------------

export default function FileExplorer({ repoRoot }: { repoRoot: string }) {
  const [entries, setEntries] = useState<DirEntry[] | null>(null);
  const modifiedFiles = useModifiedFiles();

  useEffect(() => {
    window.embedder.readDir(repoRoot).then(setEntries).catch(() => setEntries([]));
  }, [repoRoot]);

  if (entries === null) {
    return (
      <div className="p-3 text-[11px] text-gray-600">Loading...</div>
    );
  }

  return (
    <div className="h-full overflow-y-auto py-1 scrollbar-thin">
      {entries.map((entry) => (
        <TreeNode
          key={entry.path}
          entry={entry}
          depth={0}
          modifiedFiles={modifiedFiles}
        />
      ))}
    </div>
  );
}
