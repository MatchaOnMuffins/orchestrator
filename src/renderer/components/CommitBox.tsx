import React, { useState, useEffect, useCallback } from "react";
import { Check, RefreshCw, Plus, Minus, AlertCircle } from "lucide-react";
import type { GitFileStatus, GitStatusResult } from "../../shared/types";

const STATUS_LABELS: Record<GitFileStatus["status"], string> = {
  added: "A",
  modified: "M",
  deleted: "D",
  renamed: "R",
  untracked: "?",
};

const STATUS_COLORS: Record<GitFileStatus["status"], string> = {
  added: "#00ffff",
  modified: "#b38f00",
  deleted: "#cc6699",
  renamed: "#8b80b3",
  untracked: "#6f609f",
};

export default function CommitBox({ worktreePath }: { worktreePath: string }) {
  const [status, setStatus] = useState<GitStatusResult | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await window.orchestrator.gitStatus(worktreePath);
      setStatus(result);
    } catch (err: any) {
      setError(err.message ?? "Failed to get git status");
    } finally {
      setLoading(false);
    }
  }, [worktreePath]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const toggleStage = async (file: GitFileStatus) => {
    try {
      await window.orchestrator.gitStage(worktreePath, file.path, !file.staged);
      await refresh();
    } catch (err: any) {
      setError(err.message ?? "Failed to stage/unstage file");
    }
  };

  const handleCommit = async () => {
    if (!message.trim()) return;
    setCommitting(true);
    setError(null);
    try {
      await window.orchestrator.gitCommit(worktreePath, message.trim());
      setMessage("");
      await refresh();
    } catch (err: any) {
      setError(err.message ?? "Commit failed");
    } finally {
      setCommitting(false);
    }
  };

  const stagedFiles = status?.files.filter((f) => f.staged) ?? [];
  const unstagedFiles = status?.files.filter((f) => !f.staged) ?? [];

  return (
    <div className="flex flex-col h-full text-[12px]">
      {/* Header */}
      <div className="flex items-center justify-between px-2 py-1 border-b border-[#2c2640]">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#404059]">
          Commit
        </span>
        <button
          onClick={refresh}
          disabled={loading}
          className="p-0.5 rounded text-[#6f609f] hover:text-[#c5bfd9] hover:bg-[#2c2640] transition-colors disabled:opacity-30"
          title="Refresh"
        >
          <RefreshCw size={11} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="px-2 py-1 text-[11px] text-[#cc6699] bg-[#4d1933]/30 flex items-center gap-1">
          <AlertCircle size={10} />
          <span className="truncate">{error}</span>
        </div>
      )}

      {/* File lists */}
      <div className="flex-1 overflow-y-auto min-h-0">
        {status?.isClean && (
          <div className="px-2 py-4 text-center text-[#404059]">
            Working tree clean
          </div>
        )}

        {stagedFiles.length > 0 && (
          <div>
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#009999]">
              Staged ({stagedFiles.length})
            </div>
            {stagedFiles.map((f) => (
              <FileRow key={`s-${f.path}`} file={f} onToggle={toggleStage} />
            ))}
          </div>
        )}

        {unstagedFiles.length > 0 && (
          <div>
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#6f609f]">
              Changes ({unstagedFiles.length})
            </div>
            {unstagedFiles.map((f) => (
              <FileRow key={`u-${f.path}`} file={f} onToggle={toggleStage} />
            ))}
          </div>
        )}
      </div>

      {/* Commit input */}
      <div className="flex-shrink-0 border-t border-[#2c2640] p-2 space-y-1.5">
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Commit message..."
          rows={2}
          className="w-full bg-[#2c2640] text-[#f1eff5] text-[12px] rounded px-2 py-1 border border-[#404059] placeholder-[#6f609f] focus:outline-none focus:ring-1 focus:ring-[#00cccc] focus:border-[#00cccc] resize-none"
        />
        <button
          onClick={handleCommit}
          disabled={committing || !message.trim() || stagedFiles.length === 0}
          className="w-full flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium rounded bg-[#009999] hover:bg-[#00cccc] text-[#0f0d16] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          <Check size={11} />
          {committing ? "Committing..." : "Commit"}
        </button>
      </div>
    </div>
  );
}

function FileRow({
  file,
  onToggle,
}: {
  file: GitFileStatus;
  onToggle: (f: GitFileStatus) => void;
}) {
  const filename = file.path.split("/").pop() ?? file.path;
  const dir = file.path.includes("/")
    ? file.path.slice(0, file.path.lastIndexOf("/") + 1)
    : "";

  return (
    <div
      className="flex items-center gap-1 px-2 py-0.5 hover:bg-[#2c2640]/50 group cursor-default"
    >
      <button
        onClick={() => onToggle(file)}
        className="p-0.5 rounded text-[#6f609f] hover:text-[#c5bfd9] hover:bg-[#2c2640] transition-colors flex-shrink-0"
        title={file.staged ? "Unstage" : "Stage"}
      >
        {file.staged ? <Minus size={10} /> : <Plus size={10} />}
      </button>
      <span
        className="w-3 text-center font-mono flex-shrink-0"
        style={{ color: STATUS_COLORS[file.status] }}
      >
        {STATUS_LABELS[file.status]}
      </span>
      <span className="truncate text-[#6f609f]">
        {dir}
        <span className="text-[#c5bfd9]">{filename}</span>
      </span>
    </div>
  );
}
