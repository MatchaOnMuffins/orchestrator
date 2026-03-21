import React, { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { X, Send, Square, GitBranch, GitCommitHorizontal, GitPullRequest, Trash2, Hand, Archive, ArchiveRestore, ExternalLink, Terminal, Copy, Code2, AlertTriangle } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useAgentStore } from "../store/agent-store";
import ConversationView from "./ConversationView";
import CommitBox from "./CommitBox";
import DeleteModal from "./DeleteModal";
import type { AgentStatus, ImageAttachment } from "../../shared/types";
import { normalizeWorktreePath } from "../../shared/types";

const STATUS_TEXT: Record<AgentStatus, string> = {
  idle: "Idle", thinking: "Thinking...", streaming: "Streaming...",
  tool_running: "Running tool...", completed: "Completed", error: "Error", aborted: "Aborted",
};
const DISABLED_STATUSES: AgentStatus[] = ["error", "aborted"];

function formatCost(usd: number): string { return usd < 0.01 ? `$${usd.toFixed(4)}` : `$${usd.toFixed(2)}`; }
function formatTokens(n: number): string { return n < 1000 ? String(n) : n < 1e6 ? `${(n/1000).toFixed(1)}k` : `${(n/1e6).toFixed(2)}M`; }

function ImagePreview({ images, onRemove }: { images: ImageAttachment[]; onRemove: (i: number) => void }) {
  return (
    <div className="flex gap-1.5 mb-1.5 flex-wrap">
      {images.map((img, i) => (
        <div key={i} className="relative group">
          <img src={`data:${img.mediaType};base64,${img.base64}`} alt="" className="h-16 rounded border border-[#404059] object-cover" />
          <button onClick={() => onRemove(i)}
            className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#4d1933] text-[#ff6699] text-[10px] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <X size={10} />
          </button>
        </div>
      ))}
    </div>
  );
}

export default function AgentPane({ agentId }: { agentId: string }) {
  const agent = useAgentStore((s) => s.agents[agentId]);
  const sendMessage = useAgentStore((s) => s.sendMessage);
  const interruptAgent = useAgentStore((s) => s.interruptAgent);
  const abortAgent = useAgentStore((s) => s.abortAgent);
  const deleteAgent = useAgentStore((s) => s.deleteAgent);
  const archiveAgent = useAgentStore((s) => s.archiveAgent);
  const unarchiveAgent = useAgentStore((s) => s.unarchiveAgent);
  const unfocusAgent = useAgentStore((s) => s.unfocusAgent);
  const [input, setInput] = useState("");
  const [images, setImages] = useState<ImageAttachment[]>([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showCommit, setShowCommit] = useState(false);
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const settings = useAgentStore((s) => s.settings);
  const repoRoot = useAgentStore((s) => s.repoRoot);

  // Collect other agents' filesModified (just the arrays, not full agent objects)
  const otherAgentsFiles = useAgentStore(useShallow(useCallback((s: { agents: Record<string, import("../../shared/types").AgentState> }) => {
    const result: string[][] = [];
    for (const [id, a] of Object.entries(s.agents)) {
      if (id === agentId || a.archived || a.filesModified.length === 0) continue;
      result.push(a.filesModified);
    }
    return result;
  }, [agentId])));

  // Count how many other agents share files with this one
  const hasOverlap = useMemo(() => {
    if (!agent || agent.filesModified.length === 0) return false;
    const myFiles = new Set(agent.filesModified.map(f => normalizeWorktreePath(f, repoRoot ?? undefined)));
    for (const otherFiles of otherAgentsFiles) {
      for (const f of otherFiles) {
        if (myFiles.has(normalizeWorktreePath(f, repoRoot ?? undefined))) return true;
      }
    }
    return false;
  }, [agent, repoRoot, otherAgentsFiles]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => () => clearTimeout(copiedTimerRef.current), []);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 150) + "px";
  }, [input]);

  const isUninitialized = !agent?.config.branch;
  const isDisabled = !agent || (!isUninitialized && DISABLED_STATUSES.includes(agent.status));
  const canAbort = !!agent && !isUninitialized && !["completed","error","aborted","idle"].includes(agent.status);

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    const items = e.clipboardData.items;
    let hasImage = false;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith("image/")) {
        hasImage = true;
        const file = item.getAsFile();
        if (!file) continue;
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = reader.result as string;
          const base64 = dataUrl.split(",")[1];
          const mediaType = item.type as ImageAttachment["mediaType"];
          setImages((prev) => [...prev, { mediaType, base64 }]);
        };
        reader.readAsDataURL(file);
      }
    }
    if (hasImage) e.preventDefault();
  }, []);

  const removeImage = useCallback((index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const doSend = useCallback(() => {
    const t = input.trim();
    if ((!t && images.length === 0) || isDisabled) return;
    sendMessage(agentId, t || "(see attached image)", images.length > 0 ? images : undefined);
    setInput("");
    setImages([]);
  }, [agentId, input, images, isDisabled, sendMessage]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      doSend();
    }
  }, [doSend]);

  const handleSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    doSend();
  }, [doSend]);

  if (!agent) return <div className="h-full w-full bg-[#161320] flex items-center justify-center text-[#6f609f] text-sm">Agent not found</div>;

  const { input: inputTokens, output: outputTokens } = agent.tokensUsed;
  const isActive = agent.status === "thinking" || agent.status === "streaming" || agent.status === "tool_running";
  const worktreePath = agent.config.branch ? `${agent.config.repoRoot}/.worktrees/${agent.config.branch}` : null;

  // Uninitialized
  if (isUninitialized) {
    return (
      <div className="h-full w-full flex flex-col bg-[#161320] text-[#f1eff5] min-h-0 min-w-0" data-tutorial="agent-pane">
        <div className="flex-shrink-0 border-b border-[#2c2640] px-3 py-1.5">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: agent.config.color }} />
            <span className="text-sm text-[#8b80b3]">New agent</span>
            <div className="flex-1" />
            <button onClick={() => deleteAgent(agentId)} className="p-1 rounded hover:bg-[#2c2640] text-[#6f609f] hover:text-[#c5bfd9] transition-colors" title="Close"><X size={14} /></button>
          </div>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <p className="text-sm text-[#404059]">Give this agent a task to get started</p>
        </div>
        <div className="flex-shrink-0 border-t border-[#2c2640] px-3 py-2">
          {images.length > 0 && <ImagePreview images={images} onRemove={removeImage} />}
          <form onSubmit={handleSubmit} className="flex items-end gap-2">
            <textarea ref={textareaRef} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={handleKeyDown} onPaste={handlePaste} placeholder="What should this agent do?" autoFocus rows={1}
              data-tutorial="agent-input"
              className="flex-1 min-w-0 bg-[#2c2640] text-[#f1eff5] text-sm rounded-md px-3 py-1.5 border border-[#404059] placeholder-[#6f609f] focus:outline-none focus:ring-1 focus:ring-[#00cccc] focus:border-[#00cccc] resize-none overflow-y-auto" />
            <button type="submit" disabled={!input.trim() && images.length === 0}
              className="flex items-center justify-center w-8 h-8 rounded-md bg-[#009999] hover:bg-[#00cccc] text-[#0f0d16] disabled:opacity-30 disabled:cursor-not-allowed transition-colors flex-shrink-0">
              <Send size={14} />
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Initialized
  return (
    <div data-tutorial="agent-pane" className={`h-full w-full flex flex-col bg-[#161320] text-[#f1eff5] min-h-0 min-w-0 ${agent.archived ? "opacity-80" : ""}`}>
      <div className={`flex-shrink-0 border-b px-3 py-1.5 ${agent.archived ? "border-[#404059] border-dashed" : "border-[#2c2640]"}`}>
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: agent.config.color }} />
          <span className="text-sm font-semibold truncate">{agent.config.name}</span>
          {agent.archived && <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#2c2640] text-[#6f609f] font-semibold shrink-0">Archived</span>}
          {hasOverlap && !agent.archived && (
            <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-semibold bg-[#4d3300] text-[#ffaa00] shrink-0" title="Files overlap with other agents">
              <AlertTriangle size={9} />overlap
            </span>
          )}
          <span className="flex items-center gap-1 text-[11px] text-[#6f609f] font-mono truncate min-w-0">
            <GitBranch size={10} className="flex-shrink-0" /><span className="truncate">{agent.config.branch}</span>
          </span>
          {agent.prUrl && (
            <button
              onClick={() => agent.prUrl && window.orchestrator.openExternal(agent.prUrl)}
              className="flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded bg-[#1a2636] text-[#5378ac] hover:bg-[#263a50] hover:text-[#7593bd] transition-colors flex-shrink-0"
              title={agent.prUrl}
            >
              <GitPullRequest size={10} />PR
              <ExternalLink size={8} />
            </button>
          )}
          <div className="flex-1" />
          {worktreePath && (
            <>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(worktreePath);
                  setCopied(true);
                  clearTimeout(copiedTimerRef.current);
                  copiedTimerRef.current = setTimeout(() => setCopied(false), 1500);
                }}
                className={`p-1 rounded transition-colors flex-shrink-0 ${copied ? "text-[#00ffff]" : "text-[#6f609f] hover:text-[#c5bfd9] hover:bg-[#2c2640]"}`}
                title={copied ? "Copied!" : "Copy worktree path"}>
                <Copy size={13} />
              </button>
              <button
                onClick={() => window.orchestrator.openInEditor(worktreePath, settings.defaultEditor)}
                className="p-1 rounded transition-colors flex-shrink-0 text-[#6f609f] hover:text-[#c5bfd9] hover:bg-[#2c2640]"
                title="Open in editor">
                <Code2 size={13} />
              </button>
              <button
                onClick={() => window.orchestrator.openInTerminal(worktreePath, settings.defaultTerminal)}
                className="p-1 rounded transition-colors flex-shrink-0 text-[#6f609f] hover:text-[#c5bfd9] hover:bg-[#2c2640]"
                title="Open in terminal">
                <Terminal size={13} />
              </button>
              {settings.showCommitBox && (
                <button onClick={() => setShowCommit(v => !v)}
                  className={`p-1 rounded transition-colors flex-shrink-0 ${showCommit ? "bg-[#006666] text-[#00ffff]" : "text-[#6f609f] hover:text-[#c5bfd9] hover:bg-[#2c2640]"}`}
                  title="Toggle commit panel"><GitCommitHorizontal size={13} /></button>
              )}
            </>
          )}
          {!agent.archived && (
            <button data-tutorial="archive-btn" onClick={() => archiveAgent(agentId)} className="p-1 rounded hover:bg-[#2c2640] text-[#6f609f] hover:text-[#c5bfd9] transition-colors flex-shrink-0" title="Archive"><Archive size={13} /></button>
          )}
          <button onClick={() => setShowDeleteModal(true)} className="p-1 rounded hover:bg-[#4d1933] text-[#6f609f] hover:text-[#cc6699] transition-colors flex-shrink-0" title="Delete"><Trash2 size={13} /></button>
          <button onClick={() => unfocusAgent(agentId)} className="p-1 rounded hover:bg-[#2c2640] text-[#6f609f] hover:text-[#c5bfd9] transition-colors flex-shrink-0"><X size={14} /></button>
        </div>
        <div className="flex items-center gap-2 mt-0.5 min-w-0">
          <span className={`text-[11px] truncate ${isActive ? "text-[#00ffff]" : "text-[#6f609f]"}`}>{STATUS_TEXT[agent.status]}</span>
          <div className="flex-1" />
          <span className="text-[11px] text-[#6f609f] flex-shrink-0">{formatCost(agent.costUsd)}</span>
          <span className="text-[11px] text-[#2c2640] flex-shrink-0">|</span>
          <span className="text-[11px] text-[#6f609f] flex-shrink-0">in:{formatTokens(inputTokens)} out:{formatTokens(outputTokens)}</span>
          {canAbort && (
            <>
              <button onClick={() => interruptAgent(agentId)}
                className="flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded bg-[#806600] hover:bg-[#b38f00] text-white transition-colors flex-shrink-0"
                title="Interrupt current turn (agent stays alive)">
                <Hand size={10} />Interrupt
              </button>
              <button onClick={() => abortAgent(agentId)}
                className="flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded bg-[#993366] hover:bg-[#cc6699] text-white transition-colors flex-shrink-0"
                title="Kill agent process entirely">
                <Square size={10} />Abort
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 flex flex-col">
          <ConversationView messages={agent.conversation} status={agent.status} currentToolCall={agent.currentToolCall} />
        </div>
        {showCommit && settings.showCommitBox && worktreePath && (
          <div className="w-56 shrink-0 border-l border-[#2c2640] bg-[#0f0d16] overflow-hidden flex flex-col">
            <CommitBox worktreePath={worktreePath} />
          </div>
        )}
      </div>

      {agent.archived ? (
        <div className="flex-shrink-0 border-t border-[#2c2640] px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[#6f609f] flex-1">Archived — read-only preview</span>
            <button
              onClick={() => unarchiveAgent(agentId)}
              className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium rounded-md bg-[#2c2640] text-[#c5bfd9] hover:bg-[#423960] transition-colors"
            >
              <ArchiveRestore size={12} />Restore
            </button>
            <button
              onClick={() => setShowDeleteModal(true)}
              className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium rounded-md bg-[#4d1933] text-[#ff6699] hover:bg-[#662244] transition-colors"
            >
              <Trash2 size={12} />Delete
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-shrink-0 border-t border-[#2c2640] px-3 py-2">
          {images.length > 0 && <ImagePreview images={images} onRemove={removeImage} />}
          <form onSubmit={handleSubmit} className="flex items-end gap-2">
            <textarea ref={textareaRef} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={handleKeyDown} onPaste={handlePaste}
              placeholder={isDisabled ? `Agent is ${agent.status}` : "Send a message..."} disabled={isDisabled} rows={1}
              className="flex-1 min-w-0 bg-[#2c2640] text-[#f1eff5] text-sm rounded-md px-3 py-1.5 border border-[#404059] placeholder-[#6f609f] focus:outline-none focus:ring-1 focus:ring-[#00cccc] focus:border-[#00cccc] disabled:opacity-40 disabled:cursor-not-allowed resize-none overflow-y-auto" />
            <button type="button" disabled={isDisabled} data-tutorial="pr-btn"
              onClick={() => { const msg = "Commit your current work, push to origin, and create a PR."; setInput(msg); setTimeout(() => textareaRef.current?.focus(), 0); }}
              className="flex items-center justify-center w-8 h-8 rounded-md bg-[#2c2640] hover:bg-[#404059] text-[#00cccc] disabled:opacity-30 disabled:cursor-not-allowed transition-colors flex-shrink-0"
              title="Insert commit & PR message">
              <GitPullRequest size={14} />
            </button>
            <button type="submit" disabled={isDisabled || (!input.trim() && images.length === 0)}
              className="flex items-center justify-center w-8 h-8 rounded-md bg-[#009999] hover:bg-[#00cccc] text-[#0f0d16] disabled:opacity-30 disabled:cursor-not-allowed transition-colors flex-shrink-0">
              <Send size={14} />
            </button>
          </form>
        </div>
      )}
      {showDeleteModal && (
        <DeleteModal
          agentName={agent.config.name}
          onConfirm={() => { setShowDeleteModal(false); deleteAgent(agentId); }}
          onCancel={() => setShowDeleteModal(false)}
        />
      )}
    </div>
  );
}
