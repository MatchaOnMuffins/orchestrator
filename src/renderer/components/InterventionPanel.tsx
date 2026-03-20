import React, { useState, useCallback } from "react";
import { Send, AlertTriangle } from "lucide-react";
import type { AgentStatus } from "../../shared/types";

interface InterventionPanelProps {
  agentId: string;
  status: AgentStatus;
  onIntervene: (agentId: string, message: string) => void;
}

const DISABLED_STATUSES: AgentStatus[] = ["completed", "error", "aborted"];

export default function InterventionPanel({
  agentId,
  status,
  onIntervene,
}: InterventionPanelProps) {
  const [message, setMessage] = useState("");

  const isDisabled = DISABLED_STATUSES.includes(status);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = message.trim();
      if (!trimmed || isDisabled) return;
      onIntervene(agentId, trimmed);
      setMessage("");
    },
    [agentId, message, isDisabled, onIntervene],
  );

  return (
    <div className="border-t border-gray-700 bg-gray-900 px-4 py-3">
      <div className="flex items-center gap-2 mb-2">
        <AlertTriangle size={12} className="text-yellow-500 flex-shrink-0" />
        <span className="text-xs text-gray-500">
          This will restart the agent with your message
        </span>
      </div>
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={
            isDisabled
              ? `Agent is ${status}`
              : "Send a message to this agent..."
          }
          disabled={isDisabled}
          className="flex-1 bg-gray-800 text-white text-sm rounded-lg px-4 py-2.5
                     border border-gray-700 placeholder-gray-500
                     focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500
                     disabled:opacity-40 disabled:cursor-not-allowed"
        />
        <button
          type="submit"
          disabled={isDisabled || !message.trim()}
          className="flex items-center justify-center w-10 h-10 rounded-lg
                     bg-blue-600 hover:bg-blue-500 text-white
                     disabled:opacity-30 disabled:cursor-not-allowed
                     transition-colors"
        >
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}
