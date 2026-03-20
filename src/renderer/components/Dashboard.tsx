import React, { useState, useMemo } from "react";
import { Plus, Bot, DollarSign } from "lucide-react";
import { useAgentStore } from "../store/agent-store";
import { AgentCard } from "./AgentCard";
import { LaunchPanel } from "./LaunchPanel";

export const Dashboard: React.FC = () => {
  const agents = useAgentStore((s) => s.agents);
  const [showLaunch, setShowLaunch] = useState(false);

  const agentList = useMemo(
    () => Object.values(agents).sort((a, b) => b.lastActivity - a.lastActivity),
    [agents],
  );

  const totalCost = useMemo(
    () => agentList.reduce((sum, a) => sum + a.costUsd, 0),
    [agentList],
  );

  const agentCount = agentList.length;

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <header className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-gray-800 titlebar-pad drag-region">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-bold text-white tracking-tight">Embedder</h1>
          <div className="flex items-center gap-3 text-sm text-gray-500">
            <span className="flex items-center gap-1">
              <Bot size={14} />
              {agentCount} agent{agentCount !== 1 ? "s" : ""}
            </span>
            {totalCost > 0 && (
              <span className="flex items-center gap-1">
                <DollarSign size={14} />
                {totalCost < 0.01 ? totalCost.toFixed(4) : totalCost.toFixed(2)}
              </span>
            )}
          </div>
        </div>
        <button
          onClick={() => setShowLaunch(true)}
          className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg
                     bg-blue-600 hover:bg-blue-500 text-white transition-colors"
        >
          <Plus size={16} />
          New Agent
        </button>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-y-auto p-6">
        {agentCount === 0 ? (
          /* Empty state */
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="w-16 h-16 rounded-2xl bg-gray-800 flex items-center justify-center mb-4">
              <Bot size={32} className="text-gray-600" />
            </div>
            <h2 className="text-lg font-semibold text-gray-300 mb-1">No agents running</h2>
            <p className="text-sm text-gray-500 mb-6 max-w-xs">
              Launch your first agent to start orchestrating tasks in parallel.
            </p>
            <button
              onClick={() => setShowLaunch(true)}
              className="flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium rounded-lg
                         bg-blue-600 hover:bg-blue-500 text-white transition-colors"
            >
              <Plus size={16} />
              Create First Agent
            </button>
          </div>
        ) : (
          /* Agent grid */
          <div
            className="grid gap-4"
            style={{
              gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
            }}
          >
            {agentList.map((agent) => (
              <AgentCard key={agent.config.id} agent={agent} />
            ))}
          </div>
        )}
      </main>

      {/* Launch modal */}
      {showLaunch && <LaunchPanel onClose={() => setShowLaunch(false)} />}
    </div>
  );
};
