import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Square,
  Cpu,
  DollarSign,
  FileCode,
  Terminal,
  GitBranch,
} from "lucide-react";
import type { AgentState, AgentStatus, ToolCall } from "../../shared/types";
import ConversationView from "./ConversationView";
import ToolCallViewer from "./ToolCallViewer";
import InterventionPanel from "./InterventionPanel";

interface AgentDetailProps {
  agent: AgentState;
  onBack: () => void;
  onAbort: (agentId: string) => void;
  onIntervene: (agentId: string, message: string) => void;
}

type SidebarTab = "tools" | "files";

const STATUS_CONFIG: Record<AgentStatus, { label: string; className: string }> = {
  idle: { label: "Idle", className: "bg-gray-600 text-gray-200" },
  thinking: { label: "Thinking", className: "bg-blue-600 text-blue-100 animate-pulse" },
  streaming: { label: "Streaming", className: "bg-blue-600 text-blue-100 animate-pulse" },
  tool_running: { label: "Tool Running", className: "bg-amber-600 text-amber-100 animate-pulse" },
  completed: { label: "Completed", className: "bg-green-700 text-green-100" },
  error: { label: "Error", className: "bg-red-700 text-red-100" },
  aborted: { label: "Aborted", className: "bg-gray-600 text-gray-300" },
};

function formatCost(usd: number): string {
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(2)}`;
}

function formatTokens(count: number): string {
  if (count < 1000) return String(count);
  if (count < 1_000_000) return `${(count / 1000).toFixed(1)}k`;
  return `${(count / 1_000_000).toFixed(2)}M`;
}

export default function AgentDetail({
  agent,
  onBack,
  onAbort,
  onIntervene,
}: AgentDetailProps) {
  const [activeTab, setActiveTab] = useState<SidebarTab>("tools");

  const allToolCalls = useMemo<ToolCall[]>(
    () =>
      agent.conversation.flatMap((msg) => msg.toolCalls ?? []),
    [agent.conversation],
  );

  const statusCfg = STATUS_CONFIG[agent.status];
  const canAbort = !["completed", "error", "aborted", "idle"].includes(agent.status);
  const totalTokens = agent.tokensUsed.input + agent.tokensUsed.output;

  return (
    <div className="flex flex-col h-full bg-[#0f0f0f] text-white">
      {/* Top bar */}
      <div className="flex items-center gap-3 px-4 py-3 bg-gray-900 border-b border-gray-700 flex-shrink-0 titlebar-pad drag-region">
        <button
          onClick={onBack}
          className="p-1.5 rounded-md hover:bg-gray-800 transition-colors text-gray-400 hover:text-white"
          aria-label="Back to dashboard"
        >
          <ArrowLeft size={18} />
        </button>

        {/* Agent name + color dot */}
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-3 h-3 rounded-full flex-shrink-0"
            style={{ backgroundColor: agent.config.color }}
          />
          <h1 className="text-base font-semibold truncate">
            {agent.config.name}
          </h1>
        </div>

        {/* Branch */}
        <span className="flex items-center gap-1 text-xs text-purple-400 font-mono truncate max-w-[200px]">
          <GitBranch size={12} />
          {agent.config.branch}
        </span>

        {/* Status badge */}
        <span
          className={`text-xs font-medium px-2.5 py-0.5 rounded-full flex-shrink-0 ${statusCfg.className}`}
        >
          {statusCfg.label}
        </span>

        {/* Spacer */}
        <div className="flex-1" />

        {/* Cost / Tokens */}
        <div className="flex items-center gap-4 text-xs text-gray-400 flex-shrink-0">
          <span className="flex items-center gap-1">
            <DollarSign size={12} />
            {formatCost(agent.costUsd)}
          </span>
          <span className="flex items-center gap-1">
            <Cpu size={12} />
            {formatTokens(totalTokens)} tokens
          </span>
        </div>

        {/* Abort button */}
        <button
          onClick={() => onAbort(agent.config.id)}
          disabled={!canAbort}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md
                     bg-red-600/80 hover:bg-red-500 text-white
                     disabled:opacity-30 disabled:cursor-not-allowed
                     transition-colors flex-shrink-0"
        >
          <Square size={12} />
          Abort
        </button>
      </div>

      {/* Main content area */}
      <div className="flex flex-1 min-h-0">
        {/* Left panel: conversation */}
        <div className="flex-[65] flex flex-col min-w-0">
          <ConversationView
            messages={agent.conversation}
            status={agent.status}
            currentToolCall={agent.currentToolCall}
          />
        </div>

        {/* Right panel: sidebar */}
        <div className="flex-[35] flex flex-col border-l border-gray-700 bg-gray-900 min-w-0">
          {/* Tabs */}
          <div className="flex border-b border-gray-700 flex-shrink-0">
            <button
              onClick={() => setActiveTab("tools")}
              className={`flex items-center gap-1.5 flex-1 px-4 py-2.5 text-sm font-medium transition-colors
                         ${
                           activeTab === "tools"
                             ? "text-white border-b-2 border-blue-500 bg-gray-800/50"
                             : "text-gray-400 hover:text-gray-200 hover:bg-gray-800/30"
                         }`}
            >
              <Terminal size={14} />
              Tools
              {allToolCalls.length > 0 && (
                <span className="ml-auto text-xs text-gray-500 bg-gray-800 rounded-full px-1.5 py-0.5">
                  {allToolCalls.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab("files")}
              className={`flex items-center gap-1.5 flex-1 px-4 py-2.5 text-sm font-medium transition-colors
                         ${
                           activeTab === "files"
                             ? "text-white border-b-2 border-blue-500 bg-gray-800/50"
                             : "text-gray-400 hover:text-gray-200 hover:bg-gray-800/30"
                         }`}
            >
              <FileCode size={14} />
              Files
              {agent.filesModified.length > 0 && (
                <span className="ml-auto text-xs text-gray-500 bg-gray-800 rounded-full px-1.5 py-0.5">
                  {agent.filesModified.length}
                </span>
              )}
            </button>
          </div>

          {/* Tab content */}
          <div className="flex-1 overflow-y-auto">
            {activeTab === "tools" && (
              <ToolCallViewer toolCalls={allToolCalls} />
            )}
            {activeTab === "files" && (
              <FilesPanel files={agent.filesModified} />
            )}
          </div>
        </div>
      </div>

      {/* Bottom bar: intervention */}
      <InterventionPanel
        agentId={agent.config.id}
        status={agent.status}
        onIntervene={onIntervene}
      />
    </div>
  );
}

/* ---------- Files sidebar tab ---------- */

function FilesPanel({ files }: { files: string[] }) {
  if (files.length === 0) {
    return (
      <div className="flex items-center justify-center h-32 text-gray-500 text-sm">
        No files modified yet
      </div>
    );
  }

  return (
    <div className="p-3 space-y-1">
      {files.map((filePath) => {
        const fileName = filePath.split("/").pop() ?? filePath;
        const dir = filePath.substring(0, filePath.length - fileName.length);

        return (
          <div
            key={filePath}
            className="flex items-center gap-2 px-3 py-2 rounded-md
                       hover:bg-gray-800 transition-colors group"
          >
            <FileCode
              size={14}
              className="text-blue-400 flex-shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm text-gray-200 truncate font-medium">
                {fileName}
              </div>
              {dir && (
                <div className="text-xs text-gray-500 truncate">{dir}</div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
