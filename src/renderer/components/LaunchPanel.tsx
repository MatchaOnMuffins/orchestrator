import React, { useState, useEffect } from "react";
import { Rocket, X, FolderOpen, GitBranch } from "lucide-react";
import { AGENT_COLORS } from "../../shared/types";
import { useAgentStore } from "../store/agent-store";

interface LaunchPanelProps {
  onClose: () => void;
}

export const LaunchPanel: React.FC<LaunchPanelProps> = ({ onClose }) => {
  const spawnAgent = useAgentStore((s) => s.spawnAgent);

  const [name, setName] = useState("");
  const [prompt, setPrompt] = useState("");
  const [repoPath, setRepoPath] = useState("");
  const [repoRoot, setRepoRoot] = useState<string | null>(null);
  const [repoError, setRepoError] = useState<string | null>(null);
  const [color, setColor] = useState<string>(AGENT_COLORS[0]);
  const [submitting, setSubmitting] = useState(false);

  // Resolve repo root when repoPath changes
  useEffect(() => {
    if (!repoPath.trim()) {
      setRepoRoot(null);
      setRepoError(null);
      return;
    }

    const timeout = setTimeout(async () => {
      try {
        const root = await window.embedder.getRepoRoot(repoPath.trim());
        setRepoRoot(root);
        setRepoError(null);
      } catch {
        setRepoRoot(null);
        setRepoError("Not a git repository");
      }
    }, 300);

    return () => clearTimeout(timeout);
  }, [repoPath]);

  const slugPreview = name.trim()
    ? name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")
    : "agent";

  const canSubmit = name.trim() && prompt.trim() && repoRoot && !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !repoRoot) return;

    setSubmitting(true);
    try {
      await spawnAgent(name.trim(), prompt.trim(), color, repoRoot);
      onClose();
    } catch {
      setSubmitting(false);
    }
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={handleBackdropClick}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-gray-900 border border-gray-700 rounded-xl w-full max-w-lg mx-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <Rocket size={18} />
            Launch New Agent
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-500 hover:text-gray-300 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          {/* Name */}
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-1">
              Agent Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Auth Refactor"
              className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700
                         text-white placeholder-gray-500 text-sm
                         focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500
                         transition-colors"
              autoFocus
            />
          </div>

          {/* Prompt */}
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-1">
              Prompt
            </label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="What should this agent work on?"
              rows={5}
              className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700
                         text-white placeholder-gray-500 text-sm resize-y
                         focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500
                         transition-colors"
            />
          </div>

          {/* Repository path */}
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-1">
              Repository Path
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">
                <FolderOpen size={14} />
              </span>
              <input
                type="text"
                value={repoPath}
                onChange={(e) => setRepoPath(e.target.value)}
                placeholder="/path/to/git/repo"
                className={`w-full pl-8 pr-3 py-2 rounded-lg bg-gray-800 border text-sm font-mono
                           text-white placeholder-gray-500
                           focus:outline-none focus:ring-1 transition-colors
                           ${repoError
                             ? "border-red-600 focus:border-red-500 focus:ring-red-500"
                             : repoRoot
                               ? "border-green-700 focus:border-green-500 focus:ring-green-500"
                               : "border-gray-700 focus:border-blue-500 focus:ring-blue-500"
                           }`}
              />
            </div>
            {repoError && (
              <p className="text-xs text-red-400 mt-1">{repoError}</p>
            )}
            {repoRoot && (
              <p className="text-xs text-green-400 mt-1">
                Repo root: {repoRoot}
              </p>
            )}
          </div>

          {/* Worktree preview */}
          {repoRoot && name.trim() && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-800/60 border border-gray-700/50">
              <GitBranch size={14} className="text-purple-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs text-gray-400">Will create worktree on branch:</p>
                <p className="text-sm text-purple-300 font-mono truncate">
                  embedder/{slugPreview}-xxxxxxxx
                </p>
              </div>
            </div>
          )}

          {/* Color picker */}
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-2">
              Color
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              {AGENT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className="w-7 h-7 rounded-full transition-transform hover:scale-110 focus:outline-none"
                  style={{
                    backgroundColor: c,
                    boxShadow: color === c ? `0 0 0 2px #0f0f0f, 0 0 0 4px ${c}` : "none",
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-gray-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-lg text-gray-400 hover:text-white
                       bg-gray-800 hover:bg-gray-700 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="px-4 py-2 text-sm rounded-lg font-medium text-white
                       bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed
                       transition-colors"
          >
            {submitting ? "Launching..." : "Launch Agent"}
          </button>
        </div>
      </form>
    </div>
  );
};
