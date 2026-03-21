import React, { useEffect } from "react";
import { Trash2 } from "lucide-react";

interface Props {
  agentName: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function DeleteModal({ agentName, onConfirm, onCancel }: Props) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={onCancel}>
      <div className="absolute inset-0 bg-black/60" />
      <div
        className="relative bg-[#1a1726] border border-[#2c2640] rounded-lg shadow-2xl p-5 w-80"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 mb-3">
          <div className="w-8 h-8 rounded-full bg-[#4d1933] flex items-center justify-center">
            <Trash2 size={16} className="text-[#ff6699]" />
          </div>
          <h2 className="text-sm font-semibold text-[#f1eff5]">Delete Agent</h2>
        </div>
        <p className="text-[13px] text-[#8b80b3] mb-4">
          Delete <span className="font-semibold text-[#c5bfd9]">{agentName}</span>? This will kill the process, remove the worktree and branch, and clear all state.
        </p>
        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#2c2640] text-[#c5bfd9] hover:bg-[#404059] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            autoFocus
            className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#4d1933] text-[#ff6699] hover:bg-[#662244] transition-colors"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
