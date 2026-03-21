import React, { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Loader,
  Terminal,
  FileCode,
  BookOpen,
  Search,
} from "lucide-react";
import type { ConversationMessage, ToolCall, AgentStatus } from "../../shared/types";

interface ConversationViewProps {
  messages: ConversationMessage[];
  status: AgentStatus;
  currentToolCall: ToolCall | null;
}

// ---------------------------------------------------------------------------
// Tool call: compact inline row, expandable
// ---------------------------------------------------------------------------

const TOOL_ICONS: Record<string, React.ElementType> = {
  Bash: Terminal,
  Edit: FileCode,
  Write: FileCode,
  MultiEdit: FileCode,
  Read: BookOpen,
  Glob: Search,
  Grep: Search,
};

const TOOL_COLORS: Record<string, string> = {
  Bash: "text-amber-400",
  Edit: "text-blue-400",
  Write: "text-blue-400",
  MultiEdit: "text-blue-400",
  Read: "text-green-400",
  Glob: "text-green-400",
  Grep: "text-green-400",
};

function toolSummary(tc: ToolCall): string {
  const inp = tc.input;
  if (tc.name === "Bash" && typeof inp.command === "string") {
    return inp.command.length > 80 ? inp.command.slice(0, 80) + "…" : inp.command;
  }
  if ((tc.name === "Read" || tc.name === "Edit" || tc.name === "Write") && typeof inp.file_path === "string") {
    return inp.file_path.split("/").slice(-2).join("/");
  }
  if (tc.name === "Grep" && typeof inp.pattern === "string") {
    return `"${inp.pattern}"`;
  }
  if (tc.name === "Glob" && typeof inp.pattern === "string") {
    return inp.pattern;
  }
  return "";
}

function CompactToolCall({ toolCall }: { toolCall: ToolCall }) {
  const [expanded, setExpanded] = useState(false);
  const Icon = TOOL_ICONS[toolCall.name] ?? Terminal;
  const color = TOOL_COLORS[toolCall.name] ?? "text-gray-400";
  const summary = toolSummary(toolCall);

  return (
    <div className="my-0.5">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1.5 w-full text-left px-2 py-1 rounded hover:bg-white/5 transition-colors group"
      >
        {expanded ? <ChevronDown size={10} className="text-gray-500 shrink-0" /> : <ChevronRight size={10} className="text-gray-500 shrink-0" />}
        <Icon size={12} className={`${color} shrink-0`} />
        <span className={`text-xs font-semibold ${color}`}>{toolCall.name}</span>
        {summary && (
          <span className="text-xs text-gray-500 font-mono truncate">{summary}</span>
        )}
        {toolCall.isError && (
          <span className="text-[10px] text-red-400 font-medium ml-auto shrink-0">ERROR</span>
        )}
      </button>
      {expanded && (
        <div className="ml-5 pl-2 border-l border-gray-700/50 mt-0.5 mb-1 space-y-1">
          <pre className="text-[11px] font-mono text-gray-400 whitespace-pre-wrap break-all max-h-40 overflow-auto leading-tight">
            {JSON.stringify(toolCall.input, null, 2)}
          </pre>
          {toolCall.output !== undefined && (
            <pre
              className={`text-[11px] font-mono whitespace-pre-wrap break-all max-h-40 overflow-auto leading-tight ${
                toolCall.isError ? "text-red-300/80" : "text-gray-500"
              }`}
            >
              {toolCall.output}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Message rendering
// ---------------------------------------------------------------------------

function MessageBlock({ message }: { message: ConversationMessage }) {
  const isUser = message.role === "user";

  if (isUser) {
    return (
      <div className="px-3 py-2 mb-1 bg-blue-600/20 border-l-2 border-blue-500 rounded-r">
        <p className="text-sm text-blue-100 whitespace-pre-wrap break-words">{message.content}</p>
      </div>
    );
  }

  return (
    <div className="mb-1">
      {message.content && (
        <div className="px-3 py-1.5">
          <pre className="text-sm font-mono text-gray-200 whitespace-pre-wrap break-words leading-snug">
            {message.content}
          </pre>
        </div>
      )}
      {message.toolCalls && message.toolCalls.length > 0 && (
        <div className="px-1">
          {message.toolCalls.map((tc) => (
            <CompactToolCall key={tc.id} toolCall={tc} />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Status indicators
// ---------------------------------------------------------------------------

function TypingIndicator() {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5">
      <Loader size={12} className="text-blue-400 animate-spin" />
      <span className="text-xs text-gray-400">Thinking…</span>
    </div>
  );
}

function CurrentToolCallIndicator({ toolCall }: { toolCall: ToolCall }) {
  const Icon = TOOL_ICONS[toolCall.name] ?? Terminal;
  const color = TOOL_COLORS[toolCall.name] ?? "text-amber-400";

  return (
    <div className="flex items-center gap-1.5 px-3 py-1.5">
      <Loader size={12} className="text-amber-400 animate-spin" />
      <Icon size={12} className={color} />
      <span className="text-xs text-gray-300">
        <span className={`font-semibold ${color}`}>{toolCall.name}</span>
        {" "}
        <span className="text-gray-500 font-mono">{toolSummary(toolCall)}</span>
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function ConversationView({
  messages,
  status,
  currentToolCall,
}: ConversationViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, status, currentToolCall]);

  const showTyping = status === "thinking" || status === "streaming";

  return (
    <div
      ref={scrollRef}
      className="flex-1 overflow-y-auto py-2 scrollbar-thin"
    >
      {messages.length === 0 && !showTyping && (
        <div className="flex items-center justify-center h-full text-gray-600 text-xs">
          Waiting for output…
        </div>
      )}

      {messages.map((msg) => (
        <MessageBlock key={msg.id} message={msg} />
      ))}

      {showTyping && !currentToolCall && <TypingIndicator />}

      {currentToolCall && (
        <CurrentToolCallIndicator toolCall={currentToolCall} />
      )}
    </div>
  );
}
