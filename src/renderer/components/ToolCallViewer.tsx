import React, { useState, useMemo } from "react";
import { ChevronDown, ChevronRight, Terminal, FileCode, BookOpen, AlertCircle } from "lucide-react";
import type { ToolCall } from "../../shared/types";

const TOOL_CATEGORIES: Record<string, { color: string; icon: React.ElementType }> = {
  Edit: { color: "text-[#00cccc]", icon: FileCode }, Write: { color: "text-[#00cccc]", icon: FileCode }, MultiEdit: { color: "text-[#00cccc]", icon: FileCode },
  Bash: { color: "text-[#5378ac]", icon: Terminal },
  Read: { color: "text-[#8b80b3]", icon: BookOpen }, Glob: { color: "text-[#8b80b3]", icon: BookOpen }, Grep: { color: "text-[#8b80b3]", icon: BookOpen },
};

function getToolMeta(name: string) { return TOOL_CATEGORIES[name] ?? { color: "text-[#6f609f]", icon: Terminal }; }
function formatRelativeTime(ts: number): string { const d = Math.floor((Date.now()-ts)/1000); return d<5?"just now":d<60?`${d}s ago`:d<3600?`${Math.floor(d/60)}m ago`:`${Math.floor(d/3600)}h ago`; }

function JsonHighlight({ value }: { value: string }) {
  const h = value
    .replace(/("(?:[^"\\]|\\.)*")\s*:/g, '<span class="text-[#7593bd]">$1</span>:')
    .replace(/:\s*("(?:[^"\\]|\\.)*")/g, ': <span class="text-[#8b80b3]">$1</span>')
    .replace(/:\s*(true|false|null)\b/g, ': <span class="text-[#cc6699]">$1</span>')
    .replace(/:\s*(-?\d+\.?\d*)/g, ': <span class="text-[#5378ac]">$1</span>');
  return <pre className="text-xs font-mono text-[#8989a9] whitespace-pre-wrap break-all leading-relaxed" dangerouslySetInnerHTML={{ __html: h }} />;
}

function ToolCallItem({ toolCall }: { toolCall: ToolCall }) {
  const [ie, setIe] = useState(false);
  const [oe, setOe] = useState(false);
  const meta = getToolMeta(toolCall.name);
  const Icon = meta.icon;
  const ij = useMemo(() => JSON.stringify(toolCall.input, null, 2), [toolCall.input]);

  return (
    <div className="border border-[#2c2640] rounded-lg overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2 bg-[#2c2640]/50">
        <Icon size={14} className={meta.color} />
        <span className={`text-sm font-bold ${meta.color}`}>{toolCall.name}</span>
        {toolCall.isError && <AlertCircle size={13} className="text-[#cc6699]" />}
        <span className="ml-auto text-xs text-[#6f609f]">{formatRelativeTime(toolCall.timestamp)}</span>
      </div>
      <button onClick={() => setIe(!ie)} className="flex items-center gap-1.5 w-full px-3 py-1.5 text-xs text-[#8b80b3] hover:text-[#c5bfd9] hover:bg-[#2c2640]/30 transition-colors">
        {ie ? <ChevronDown size={12} /> : <ChevronRight size={12} />} Input
      </button>
      {ie && <div className="px-3 pb-2 max-h-60 overflow-auto"><JsonHighlight value={ij} /></div>}
      {toolCall.output !== undefined && (
        <>
          <button onClick={() => setOe(!oe)}
            className={`flex items-center gap-1.5 w-full px-3 py-1.5 text-xs hover:bg-[#2c2640]/30 transition-colors ${toolCall.isError ? "text-[#cc6699]" : "text-[#8b80b3] hover:text-[#c5bfd9]"}`}>
            {oe ? <ChevronDown size={12} /> : <ChevronRight size={12} />} {toolCall.isError ? "Error Output" : "Output"}
          </button>
          {oe && <div className="px-3 pb-2 max-h-60 overflow-auto"><pre className={`text-xs font-mono whitespace-pre-wrap break-all leading-relaxed ${toolCall.isError ? "text-[#cc6699]" : "text-[#8989a9]"}`}>{toolCall.output}</pre></div>}
        </>
      )}
    </div>
  );
}

export default function ToolCallViewer({ toolCalls }: { toolCalls: ToolCall[] }) {
  if (toolCalls.length === 0) return <div className="flex items-center justify-center h-32 text-[#404059] text-sm">No tool calls yet</div>;
  return <div className="flex flex-col gap-2 p-3 overflow-y-auto">{toolCalls.map((tc) => <ToolCallItem key={tc.id} toolCall={tc} />)}</div>;
}
