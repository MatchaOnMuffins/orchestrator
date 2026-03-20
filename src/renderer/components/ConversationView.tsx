import React, { useEffect, useRef } from "react";
import {
  ChevronDown,
  ChevronRight,
  Loader,
} from "lucide-react";
import type { ConversationMessage, ToolCall, AgentStatus } from "../../shared/types";

interface ConversationViewProps {
  messages: ConversationMessage[];
  status: AgentStatus;
  currentToolCall: ToolCall | null;
}

function InlineToolCall({ toolCall }: { toolCall: ToolCall }) {
  const [expanded, setExpanded] = React.useState(false);

  return (
    <div className="my-2 border border-gray-700 rounded-md overflow-hidden bg-gray-800/40">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-2 w-full px-3 py-1.5 text-xs text-gray-400
                   hover:text-gray-200 hover:bg-gray-800/60 transition-colors"
      >
        {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <span className="font-semibold text-blue-400">{toolCall.name}</span>
        {toolCall.isError && (
          <span className="text-red-400 text-[10px] font-medium uppercase tracking-wide">
            error
          </span>
        )}
      </button>
      {expanded && (
        <div className="px-3 pb-2 space-y-2">
          <pre className="text-xs font-mono text-gray-400 whitespace-pre-wrap break-all max-h-48 overflow-auto">
            {JSON.stringify(toolCall.input, null, 2)}
          </pre>
          {toolCall.output !== undefined && (
            <pre
              className={`text-xs font-mono whitespace-pre-wrap break-all max-h-48 overflow-auto ${
                toolCall.isError ? "text-red-300" : "text-green-300"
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

function MessageBubble({ message }: { message: ConversationMessage }) {
  const isUser = message.role === "user";

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"} mb-3`}>
      <div
        className={`max-w-[85%] rounded-xl px-4 py-3 ${
          isUser
            ? "bg-blue-600/80 text-white"
            : "bg-gray-800 text-gray-100"
        }`}
      >
        <pre className="text-sm font-mono whitespace-pre-wrap break-words leading-relaxed">
          {message.content}
        </pre>
        {message.toolCalls && message.toolCalls.length > 0 && (
          <div className="mt-2">
            {message.toolCalls.map((tc) => (
              <InlineToolCall key={tc.id} toolCall={tc} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex justify-start mb-3">
      <div className="bg-gray-800 rounded-xl px-4 py-3 flex items-center gap-2">
        <Loader size={14} className="text-blue-400 animate-spin" />
        <span className="text-sm text-gray-400">Thinking...</span>
      </div>
    </div>
  );
}

function CurrentToolCallIndicator({ toolCall }: { toolCall: ToolCall }) {
  return (
    <div className="flex justify-start mb-3">
      <div className="bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 flex items-center gap-2.5">
        <Loader size={14} className="text-amber-400 animate-spin" />
        <span className="text-sm text-gray-300">
          Running{" "}
          <span className="font-bold text-amber-400">{toolCall.name}</span>
          ...
        </span>
      </div>
    </div>
  );
}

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
      className="flex-1 overflow-y-auto px-4 py-4"
    >
      {messages.length === 0 && !showTyping && (
        <div className="flex items-center justify-center h-full text-gray-500 text-sm">
          No messages yet
        </div>
      )}

      {messages.map((msg) => (
        <MessageBubble key={msg.id} message={msg} />
      ))}

      {showTyping && !currentToolCall && <TypingIndicator />}

      {currentToolCall && (
        <CurrentToolCallIndicator toolCall={currentToolCall} />
      )}
    </div>
  );
}
