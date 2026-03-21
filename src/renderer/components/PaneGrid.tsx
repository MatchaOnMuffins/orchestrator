import React, { useCallback, useRef } from 'react';
import { useAgentStore } from '../store/agent-store';
import AgentPane from './AgentPane';
import type { PaneNode } from '../../shared/types';

/** Draggable divider between two split children. */
function Divider({ direction, onDrag }: { direction: 'h' | 'v'; onDrag: (ratio: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const divider = ref.current;
    if (!divider) return;
    const parent = divider.parentElement;
    if (!parent) return;

    const rect = parent.getBoundingClientRect();
    const isHorizontal = direction === 'h';

    const onMove = (ev: MouseEvent) => {
      const pos = isHorizontal ? ev.clientX - rect.left : ev.clientY - rect.top;
      const total = isHorizontal ? rect.width : rect.height;
      const ratio = Math.max(0.1, Math.min(0.9, pos / total));
      onDrag(ratio);
    };

    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.body.style.cursor = isHorizontal ? 'col-resize' : 'row-resize';
    document.body.style.userSelect = 'none';
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }, [direction, onDrag]);

  return (
    <div
      ref={ref}
      onMouseDown={handleMouseDown}
      className={
        direction === 'h'
          ? 'w-[5px] shrink-0 cursor-col-resize bg-[#2c2640] hover:bg-[#009999] active:bg-[#00cccc] transition-colors'
          : 'h-[5px] shrink-0 cursor-row-resize bg-[#2c2640] hover:bg-[#009999] active:bg-[#00cccc] transition-colors'
      }
    />
  );
}

/** Recursively render the pane tree. path tracks position for ratio updates. */
function PaneTreeNode({ node, path }: { node: PaneNode; path: number[] }) {
  const updatePaneRatio = useAgentStore((s) => s.updatePaneRatio);

  const firstPath = [...path, 0];
  const secondPath = [...path, 1];

  const onDrag = useCallback((ratio: number) => {
    updatePaneRatio(path, ratio);
  }, [path, updatePaneRatio]);

  if (node.type === 'leaf') {
    return (
      <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
        <AgentPane agentId={node.agentId} />
      </div>
    );
  }

  const { direction, ratio, children } = node;
  const isH = direction === 'h';

  return (
    <div className={`flex min-h-0 min-w-0 flex-1 ${isH ? 'flex-row' : 'flex-col'}`}>
      <div style={{ [isH ? 'width' : 'height']: `calc(${ratio * 100}% - 2.5px)` }} className="min-h-0 min-w-0 flex overflow-hidden">
        <PaneTreeNode node={children[0]} path={firstPath} />
      </div>
      <Divider direction={direction} onDrag={onDrag} />
      <div style={{ [isH ? 'width' : 'height']: `calc(${(1 - ratio) * 100}% - 2.5px)` }} className="min-h-0 min-w-0 flex overflow-hidden">
        <PaneTreeNode node={children[1]} path={secondPath} />
      </div>
    </div>
  );
}

export default function PaneGrid() {
  const paneLayout = useAgentStore((s) => s.paneLayout);
  const tutorialStep = useAgentStore((s) => s.tutorialStep);
  const tutorialDismissed = useAgentStore((s) => s.tutorialDismissed);
  const advanceTutorial = useAgentStore((s) => s.advanceTutorial);
  const dismissTutorial = useAgentStore((s) => s.dismissTutorial);

  if (!paneLayout) {
    return (
      <div className="flex flex-1 min-w-0 items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <p className="text-sm text-[#404059]">Click + New to create an agent</p>
          {!tutorialDismissed && tutorialStep === 'welcome' && (
            <div className="flex items-center gap-3 px-4 py-2.5 rounded-lg border border-[#2c2640] bg-[#161320]">
              <span className="text-xs text-[#6f609f]">First time?</span>
              <button
                onClick={() => advanceTutorial('create-agent')}
                className="text-xs text-[#00cccc] hover:text-[#00ffff] transition-colors"
              >
                Take a quick tour
              </button>
              <span className="text-[#2c2640]">|</span>
              <button
                onClick={dismissTutorial}
                className="text-xs text-[#404059] hover:text-[#6f609f] transition-colors"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
      <PaneTreeNode node={paneLayout} path={[]} />
    </div>
  );
}
