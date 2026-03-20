import React, { useState, useCallback } from "react";
import { X, Send, Square, GitBranch } from "lucide-react";
import { useAgentStore } from "../store/agent-store";
import ConversationView from "./ConversationView";
import type { AgentStatus } from "../../shared/types";

interface AgentPaneProps {
  agentId: string;
}

const STATUS_TEXT: Record<AgentStatus, string> = {
  idle: "Idle",
  thinking: "Thinking...",
  streaming: "Streaming...",
  tool_running: "Running tool...",
  completed: "Completed",
  error: "Error",
  aborted: "Aborted",
};

const DISABLED_STATUSES: AgentStatus[] = ["error", "aborted"];

function formatCost(usd: number): string {
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(2)}`;
}

function formatTokens(count: number): string {
  if (count < 1000) return String(count);
  if (count < 1_000_000) return `${(count / 1000).toFixed(1)}k`;
  return `${(count / 1_000_000).toFixed(2)}M`;
}

export default function AgentPane({ agentId }: AgentPaneProps) {
  const agent = useAgentStore((s) => s.agents[agentId]);
  const sendMessage = useAgentStore((s) => s.sendMessage);
  const abortAgent = useAgentStore((s) => s.abortAgent);
  const unfocusAgent = useAgentStore((s) => s.unfocusAgent);

  const [input, setInput] = useState("");

  const isDisabled = !agent || DISABLED_STATUSES.includes(agent.status);
  const canAbort =
    !!agent &&
    !["completed", "error", "aborted", "idle"].includes(agent.status);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = input.trim();
      if (!trimmed || isDisabled) return;
      sendMessage(agentId, trimmed);
      setInput("");
    },
    [agentId, input, isDisabled, sendMessage],
  );

  if (!agent) {
    return (
      <div className="h-full w-full bg-gray-900 flex items-center justify-center text-gray-500 text-sm">
        Agent not found
      </div>
    );
  }

  const totalTokens = agent.tokensUsed.input + agent.tokensUsed.output;
  const statusText = STATUS_TEXT[agent.status];
  const isActive =
    agent.status === "thinking" ||
    agent.status === "streaming" ||
    agent.status === "tool_running";

  return (
    <div className="h-full w-full flex flex-col bg-gray-900 text-white min-h-0 min-w-0">
      {/* ---- Pane Header ---- */}
      <div className="flex-shrink-0 border-b border-gray-700 px-3 py-1.5">
        {/* Row 1: name, branch, close */}
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full flex-shrink-0"
            style={{ backgroundColor: agent.config.color }}
          />
          <span className="text-sm font-semibold truncate">
            {agent.config.name}
          </span>
          <span className="flex items-center gap-1 text-[11px] text-gray-500 font-mono truncate min-w-0">
            <GitBranch size={10} className="flex-shrink-0" />
            <span className="truncate">{agent.config.branch}</span>
          </span>
          <div className="flex-1" />
          <button
            onClick={() => unfocusAgent(agentId)}
            className="p-1 rounded hover:bg-gray-700 text-gray-500 hover:text-gray-200 transition-colors flex-shrink-0"
            aria-label="Close pane"
          >
            <X size={14} />
          </button>
        </div>

        {/* Row 2: status, cost, tokens, abort */}
        <div className="flex items-center gap-2 mt-0.5 min-w-0">
          <span
            className={`text-[11px] truncate ${
              isActive ? "text-blue-400" : "text-gray-500"
            }`}
          >
            {statusText}
          </span>
          <div className="flex-1" />
          <span className="text-[11px] text-gray-500 flex-shrink-0">
            {formatCost(agent.costUsd)}
          </span>
          <span className="text-[11px] text-gray-600 flex-shrink-0">|</span>
          <span className="text-[11px] text-gray-500 flex-shrink-0">
            {formatTokens(totalTokens)} tok
          </span>
          {canAbort && (
            <button
              onClick={() => abortAgent(agentId)}
              className="flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded
                         bg-red-600/70 hover:bg-red-500 text-white transition-colors flex-shrink-0"
            >
              <Square size={10} />
              Abort
            </button>
          )}
        </div>
      </div>

      {/* ---- Conversation area ---- */}
      <div className="flex-1 min-h-0 flex flex-col">
        <ConversationView
          messages={agent.conversation}
          status={agent.status}
          currentToolCall={agent.currentToolCall}
        />
      </div>

      {/* ---- Message input bar ---- */}
      <div className="flex-shrink-0 border-t border-gray-700 px-3 py-2">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isDisabled
                ? `Agent is ${agent.status}`
                : "Send a message..."
            }
            disabled={isDisabled}
            className="flex-1 min-w-0 bg-gray-800 text-white text-sm rounded-md px-3 py-1.5
                       border border-gray-700 placeholder-gray-500
                       focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500
                       disabled:opacity-40 disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={isDisabled || !input.trim()}
            className="flex items-center justify-center w-8 h-8 rounded-md
                       bg-blue-600 hover:bg-blue-500 text-white
                       disabled:opacity-30 disabled:cursor-not-allowed
                       transition-colors flex-shrink-0"
          >
            <Send size={14} />
          </button>
        </form>
      </div>
    </div>
  );
}
