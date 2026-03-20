import React, { useState, useMemo } from "react";
import {
  ChevronDown,
  ChevronRight,
  Terminal,
  FileCode,
  BookOpen,
  AlertCircle,
} from "lucide-react";
import type { ToolCall } from "../../shared/types";

interface ToolCallViewerProps {
  toolCalls: ToolCall[];
}

const TOOL_CATEGORIES: Record<string, { color: string; icon: React.ElementType }> = {
  // File operations - blue
  Edit: { color: "text-blue-400", icon: FileCode },
  Write: { color: "text-blue-400", icon: FileCode },
  MultiEdit: { color: "text-blue-400", icon: FileCode },
  // Bash - amber
  Bash: { color: "text-amber-400", icon: Terminal },
  // Read - green
  Read: { color: "text-green-400", icon: BookOpen },
  Glob: { color: "text-green-400", icon: BookOpen },
  Grep: { color: "text-green-400", icon: BookOpen },
};

function getToolMeta(name: string) {
  return TOOL_CATEGORIES[name] ?? { color: "text-gray-400", icon: Terminal };
}

function formatRelativeTime(timestamp: number): string {
  const diff = Math.floor((Date.now() - timestamp) / 1000);
  if (diff < 5) return "just now";
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

function JsonHighlight({ value }: { value: string }) {
  // Basic JSON syntax coloring via regex replacement
  const highlighted = value
    .replace(
      /("(?:[^"\\]|\\.)*")\s*:/g,
      '<span class="text-purple-400">$1</span>:',
    )
    .replace(
      /:\s*("(?:[^"\\]|\\.)*")/g,
      ': <span class="text-green-400">$1</span>',
    )
    .replace(
      /:\s*(true|false|null)\b/g,
      ': <span class="text-amber-400">$1</span>',
    )
    .replace(
      /:\s*(-?\d+\.?\d*)/g,
      ': <span class="text-blue-300">$1</span>',
    );

  return (
    <pre
      className="text-xs font-mono text-gray-300 whitespace-pre-wrap break-all leading-relaxed"
      dangerouslySetInnerHTML={{ __html: highlighted }}
    />
  );
}

function ToolCallItem({ toolCall }: { toolCall: ToolCall }) {
  const [inputExpanded, setInputExpanded] = useState(false);
  const [outputExpanded, setOutputExpanded] = useState(false);
  const meta = getToolMeta(toolCall.name);
  const Icon = meta.icon;

  const inputJson = useMemo(
    () => JSON.stringify(toolCall.input, null, 2),
    [toolCall.input],
  );

  return (
    <div className="border border-gray-700 rounded-lg overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 bg-gray-800/50">
        <Icon size={14} className={meta.color} />
        <span className={`text-sm font-bold ${meta.color}`}>
          {toolCall.name}
        </span>
        {toolCall.isError && (
          <AlertCircle size={13} className="text-red-400" />
        )}
        <span className="ml-auto text-xs text-gray-500">
          {formatRelativeTime(toolCall.timestamp)}
        </span>
      </div>

      {/* Input toggle */}
      <button
        onClick={() => setInputExpanded(!inputExpanded)}
        className="flex items-center gap-1.5 w-full px-3 py-1.5 text-xs text-gray-400
                   hover:text-gray-200 hover:bg-gray-800/30 transition-colors"
      >
        {inputExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        Input
      </button>
      {inputExpanded && (
        <div className="px-3 pb-2 max-h-60 overflow-auto">
          <JsonHighlight value={inputJson} />
        </div>
      )}

      {/* Output toggle */}
      {toolCall.output !== undefined && (
        <>
          <button
            onClick={() => setOutputExpanded(!outputExpanded)}
            className={`flex items-center gap-1.5 w-full px-3 py-1.5 text-xs
                       hover:bg-gray-800/30 transition-colors
                       ${toolCall.isError ? "text-red-400 hover:text-red-300" : "text-gray-400 hover:text-gray-200"}`}
          >
            {outputExpanded ? (
              <ChevronDown size={12} />
            ) : (
              <ChevronRight size={12} />
            )}
            {toolCall.isError ? "Error Output" : "Output"}
          </button>
          {outputExpanded && (
            <div className="px-3 pb-2 max-h-60 overflow-auto">
              <pre
                className={`text-xs font-mono whitespace-pre-wrap break-all leading-relaxed ${
                  toolCall.isError ? "text-red-300" : "text-gray-300"
                }`}
              >
                {toolCall.output}
              </pre>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function ToolCallViewer({ toolCalls }: ToolCallViewerProps) {
  if (toolCalls.length === 0) {
    return (
      <div className="flex items-center justify-center h-32 text-gray-500 text-sm">
        No tool calls yet
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 p-3 overflow-y-auto">
      {toolCalls.map((tc) => (
        <ToolCallItem key={tc.id} toolCall={tc} />
      ))}
    </div>
  );
}
