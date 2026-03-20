import React from "react";
import { Eye, Square, FileText, Zap, GitBranch } from "lucide-react";
import type { AgentState, AgentStatus } from "../../shared/types";
import { useAgentStore } from "../store/agent-store";

interface AgentCardProps {
  agent: AgentState;
}

const STATUS_DOT: Record<AgentStatus, string> = {
  idle: "bg-gray-500",
  thinking: "bg-blue-500 animate-pulse",
  tool_running: "bg-amber-500 animate-pulse",
  streaming: "bg-green-500 animate-pulse",
  completed: "bg-green-500",
  error: "bg-red-500",
  aborted: "bg-gray-500",
};

const STATUS_LABEL: Record<AgentStatus, string> = {
  idle: "Idle",
  thinking: "Thinking",
  tool_running: "Running Tool",
  streaming: "Streaming",
  completed: "Completed",
  error: "Error",
  aborted: "Aborted",
};

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function formatCost(cost: number): string {
  if (cost < 0.01) return `$${cost.toFixed(4)}`;
  return `$${cost.toFixed(2)}`;
}

function getActivityText(agent: AgentState): string | null {
  if (agent.status === "tool_running" && agent.currentToolCall) {
    return `Running: ${agent.currentToolCall.name}`;
  }
  if (agent.status === "thinking") return "Thinking...";
  if (agent.status === "streaming") return "Writing...";
  return null;
}

function getLastLines(agent: AgentState, count: number): string[] {
  const lines: string[] = [];
  for (let i = agent.conversation.length - 1; i >= 0 && lines.length < count; i--) {
    const msg = agent.conversation[i];
    if (msg.role === "assistant" && msg.content) {
      const msgLines = msg.content.split("\n").filter((l) => l.trim());
      for (let j = msgLines.length - 1; j >= 0 && lines.length < count; j--) {
        lines.unshift(msgLines[j]);
      }
    }
  }
  return lines;
}

const isRunning = (status: AgentStatus) =>
  status === "thinking" || status === "tool_running" || status === "streaming";

export const AgentCard: React.FC<AgentCardProps> = ({ agent }) => {
  const selectAgent = useAgentStore((s) => s.selectAgent);
  const setView = useAgentStore((s) => s.setView);
  const abortAgent = useAgentStore((s) => s.abortAgent);

  const activity = getActivityText(agent);
  const lastLines = getLastLines(agent, 3);
  const running = isRunning(agent.status);
  const totalTokens = agent.tokensUsed.input + agent.tokensUsed.output;

  const handleCardClick = () => {
    selectAgent(agent.config.id);
    setView("detail");
  };

  const handleAbort = (e: React.MouseEvent) => {
    e.stopPropagation();
    abortAgent(agent.config.id);
  };

  const handleView = (e: React.MouseEvent) => {
    e.stopPropagation();
    selectAgent(agent.config.id);
    setView("detail");
  };

  return (
    <div
      onClick={handleCardClick}
      className="relative bg-gray-900 rounded-lg overflow-hidden cursor-pointer
                 hover:bg-gray-800/80 transition-colors border border-gray-800 hover:border-gray-700
                 flex flex-col"
      style={{ borderLeftWidth: 4, borderLeftColor: agent.config.color }}
    >
      {/* Header */}
      <div className="px-4 pt-3 pb-2 flex items-center justify-between">
        <h3 className="font-bold text-white text-sm truncate mr-2">
          {agent.config.name}
        </h3>
        <span className="flex items-center gap-1.5 shrink-0">
          <span className={`w-2 h-2 rounded-full ${STATUS_DOT[agent.status]}`} />
          <span className="text-xs text-gray-400">{STATUS_LABEL[agent.status]}</span>
        </span>
      </div>

      {/* Branch */}
      <div className="px-4 pb-1">
        <span className="text-xs text-purple-400 flex items-center gap-1 truncate">
          <GitBranch size={11} />
          {agent.config.branch}
        </span>
      </div>

      {/* Activity */}
      {activity && (
        <div className="px-4 pb-1">
          <span className="text-xs text-amber-400 flex items-center gap-1">
            <Zap size={12} />
            {activity}
          </span>
        </div>
      )}

      {/* Last output lines */}
      <div className="px-4 py-2 flex-1 min-h-[3.5rem]">
        {lastLines.length > 0 ? (
          <div className="space-y-0.5">
            {lastLines.map((line, i) => (
              <p
                key={i}
                className="text-xs font-mono text-gray-500 truncate leading-tight"
              >
                {line}
              </p>
            ))}
          </div>
        ) : (
          <p className="text-xs text-gray-600 italic">No output yet</p>
        )}
      </div>

      {/* Stats row */}
      <div className="px-4 py-2 flex items-center gap-3 text-xs text-gray-500 border-t border-gray-800/60">
        {agent.filesModified.length > 0 && (
          <span className="flex items-center gap-1">
            <FileText size={12} />
            {agent.filesModified.length} file{agent.filesModified.length !== 1 ? "s" : ""}
          </span>
        )}
        {totalTokens > 0 && (
          <span>
            {formatTokens(agent.tokensUsed.input)}in / {formatTokens(agent.tokensUsed.output)}out
          </span>
        )}
        {agent.costUsd > 0 && (
          <span className="ml-auto font-medium text-gray-400">
            {formatCost(agent.costUsd)}
          </span>
        )}
      </div>

      {/* Actions */}
      <div className="px-4 py-2 flex items-center gap-2 border-t border-gray-800/60">
        <button
          onClick={handleView}
          className="flex items-center gap-1 px-3 py-1 text-xs rounded bg-gray-800 text-gray-300
                     hover:bg-gray-700 transition-colors"
        >
          <Eye size={12} />
          View
        </button>
        {running && (
          <button
            onClick={handleAbort}
            className="flex items-center gap-1 px-3 py-1 text-xs rounded bg-red-900/40 text-red-400
                       hover:bg-red-900/70 transition-colors ml-auto"
          >
            <Square size={12} />
            Abort
          </button>
        )}
      </div>
    </div>
  );
};
