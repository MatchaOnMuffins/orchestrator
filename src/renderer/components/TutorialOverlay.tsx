import { useEffect, useState, useRef } from 'react';
import ReactDOM from 'react-dom';
import { Plus, Send, Archive, GitPullRequest } from 'lucide-react';
import { useAgentStore, type TutorialStep } from '../store/agent-store';

interface TooltipConfig {
  targetSelector: string;
  position: 'bottom' | 'top' | 'left' | 'right';
  title: string;
  description: string;
  icon?: React.ReactNode;
}

const SINGLE_STEP_CONFIG: Partial<Record<TutorialStep, TooltipConfig>> = {
  'create-agent': {
    targetSelector: '[data-tutorial="new-agent-btn"]',
    position: 'bottom',
    title: 'Create an agent',
    description: 'Each agent gets its own git branch, so they can work in parallel without conflicts.',
    icon: <Plus size={14} />,
  },
  'give-task': {
    targetSelector: '[data-tutorial="agent-input"]',
    position: 'top',
    title: 'Give it a task',
    description: 'Describe what you want done. The agent will work autonomously on its own branch.',
    icon: <Send size={14} />,
  },
};

const MULTI_TOOLTIP_STEPS: Partial<Record<TutorialStep, TooltipConfig[]>> = {
  'watch-work': [
    {
      targetSelector: '[data-tutorial="archive-btn"]',
      position: 'bottom',
      title: 'Archive',
      description: 'Park agents you\'re done with. Keeps the branch, frees up a pane.',
      icon: <Archive size={14} />,
    },
    {
      targetSelector: '[data-tutorial="pr-btn"]',
      position: 'top',
      title: 'PR shortcut',
      description: 'Asks the agent to commit, push, and open a pull request.',
      icon: <GitPullRequest size={14} />,
    },
  ],
};

function computePosition(
  position: TooltipConfig['position'],
  targetRect: DOMRect,
): { style: React.CSSProperties; arrowStyle: React.CSSProperties; arrowClass: string } {
  let style: React.CSSProperties = {};
  let arrowStyle: React.CSSProperties = {};
  let arrowClass = '';
  const gap = 12;
  const margin = 16;

  switch (position) {
    case 'bottom': {
      const centerX = targetRect.left + targetRect.width / 2;
      const wouldOverflowRight = centerX + 144 > window.innerWidth - margin;
      const wouldOverflowLeft = centerX - 144 < margin;

      if (wouldOverflowRight) {
        style = { top: targetRect.bottom + gap, right: window.innerWidth - targetRect.right - 8 };
        arrowStyle = { top: -6, right: Math.max(12, targetRect.width / 2), transform: 'rotate(45deg)' };
      } else if (wouldOverflowLeft) {
        style = { top: targetRect.bottom + gap, left: targetRect.left - 8 };
        arrowStyle = { top: -6, left: Math.max(12, targetRect.width / 2), transform: 'rotate(45deg)' };
      } else {
        style = { top: targetRect.bottom + gap, left: centerX, transform: 'translateX(-50%)' };
        arrowStyle = { top: -6, left: '50%', transform: 'translateX(-50%) rotate(45deg)' };
      }
      arrowClass = 'border-l border-t';
      break;
    }
    case 'top': {
      const centerX = targetRect.left + targetRect.width / 2;
      const wouldOverflowRight = centerX + 144 > window.innerWidth - margin;
      const wouldOverflowLeft = centerX - 144 < margin;

      if (wouldOverflowRight) {
        style = { bottom: window.innerHeight - targetRect.top + gap, right: window.innerWidth - targetRect.right - 8 };
        arrowStyle = { bottom: -6, right: Math.max(12, targetRect.width / 2), transform: 'rotate(45deg)' };
      } else if (wouldOverflowLeft) {
        style = { bottom: window.innerHeight - targetRect.top + gap, left: targetRect.left - 8 };
        arrowStyle = { bottom: -6, left: Math.max(12, targetRect.width / 2), transform: 'rotate(45deg)' };
      } else {
        style = { bottom: window.innerHeight - targetRect.top + gap, left: centerX, transform: 'translateX(-50%)' };
        arrowStyle = { bottom: -6, left: '50%', transform: 'translateX(-50%) rotate(45deg)' };
      }
      arrowClass = 'border-r border-b';
      break;
    }
    case 'left':
      style = { top: targetRect.top + targetRect.height / 2, right: window.innerWidth - targetRect.left + gap, transform: 'translateY(-50%)' };
      arrowStyle = { top: '50%', right: -6, transform: 'translateY(-50%) rotate(45deg)' };
      arrowClass = 'border-r border-t';
      break;
    case 'right':
      style = { top: targetRect.top + targetRect.height / 2, left: targetRect.right + gap, transform: 'translateY(-50%)' };
      arrowStyle = { top: '50%', left: -6, transform: 'translateY(-50%) rotate(45deg)' };
      arrowClass = 'border-l border-b';
      break;
  }
  return { style, arrowStyle, arrowClass };
}

function Tooltip({ config, targetRect, onSkip }: { config: TooltipConfig; targetRect: DOMRect; onSkip?: () => void }) {
  const { position, title, description, icon } = config;
  const { style, arrowStyle, arrowClass } = computePosition(position, targetRect);

  return (
    <div className="fixed z-[10001] w-64" style={style}>
      <div className="relative bg-[#1a1630] border border-[#00cccc]/40 rounded-lg px-4 py-3 shadow-[0_0_20px_rgba(0,204,204,0.15)]">
        <div className={`absolute w-3 h-3 bg-[#1a1630] border-[#00cccc]/40 ${arrowClass}`} style={arrowStyle} />
        <div className="flex items-start gap-2.5">
          {icon && <span className="mt-0.5 text-[#00cccc] shrink-0">{icon}</span>}
          <div>
            <p className="text-sm font-semibold text-[#f1eff5] mb-0.5">{title}</p>
            <p className="text-xs text-[#8b80b3] leading-relaxed">{description}</p>
            {onSkip && (
              <button onClick={onSkip} className="text-[10px] text-[#404059] hover:text-[#6f609f] mt-1.5 transition-colors">
                Skip tutorial
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function SpotlightOverlay({ rects, onClickAway }: { rects: DOMRect[]; onClickAway?: () => void }) {
  const padding = 6;
  const radius = 8;
  const deadZone = 48; // px around cutouts where clicks pass through (don't dismiss)

  // Listen on window so clicks pass through to the actual UI elements,
  // but dismiss the tutorial when clicking far from any spotlight cutout
  useEffect(() => {
    if (!onClickAway) return;
    const handler = (e: MouseEvent) => {
      const { clientX, clientY } = e;
      const nearCutout = rects.some((r) =>
        clientX >= r.left - deadZone && clientX <= r.right + deadZone &&
        clientY >= r.top - deadZone && clientY <= r.bottom + deadZone
      );
      if (!nearCutout) onClickAway();
    };
    // Use timeout so the current click doesn't immediately dismiss
    const id = setTimeout(() => window.addEventListener('click', handler), 0);
    return () => { clearTimeout(id); window.removeEventListener('click', handler); };
  }, [rects, onClickAway]);

  return (
    <svg className="fixed inset-0 z-[10000] w-full h-full pointer-events-none">
      <defs>
        <mask id="tutorial-spotlight">
          <rect width="100%" height="100%" fill="white" />
          {rects.map((rect, i) => (
            <rect key={i} x={rect.left - padding} y={rect.top - padding} width={rect.width + padding * 2} height={rect.height + padding * 2} rx={radius} fill="black" />
          ))}
        </mask>
      </defs>
      <rect width="100%" height="100%" fill="rgba(15, 13, 22, 0.65)" mask="url(#tutorial-spotlight)" />
      {rects.map((rect, i) => (
        <rect key={i} x={rect.left - padding - 1} y={rect.top - padding - 1} width={rect.width + padding * 2 + 2} height={rect.height + padding * 2 + 2} rx={radius + 1} fill="none" stroke="rgba(0, 204, 204, 0.3)" strokeWidth="2" />
      ))}
    </svg>
  );
}

function useTargetRect(selector: string | null) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval>>(undefined);

  useEffect(() => {
    if (!selector) { setRect(null); return; }
    const find = () => {
      const el = document.querySelector(selector);
      setRect(el ? el.getBoundingClientRect() : null);
    };
    find();
    pollRef.current = setInterval(find, 200);
    window.addEventListener('resize', find);
    return () => { clearInterval(pollRef.current); window.removeEventListener('resize', find); };
  }, [selector]);

  return rect;
}

function useTargetRects(selectors: string[]) {
  const [rects, setRects] = useState<(DOMRect | null)[]>(selectors.map(() => null));
  const pollRef = useRef<ReturnType<typeof setInterval>>(undefined);
  const key = selectors.join(',');

  useEffect(() => {
    const find = () => {
      setRects(selectors.map((s) => {
        const el = document.querySelector(s);
        return el ? el.getBoundingClientRect() : null;
      }));
    };
    find();
    pollRef.current = setInterval(find, 200);
    window.addEventListener('resize', find);
    return () => { clearInterval(pollRef.current); window.removeEventListener('resize', find); };
  }, [key]);

  return rects;
}

function SingleTooltipStep({ config, onDismiss }: { config: TooltipConfig; onDismiss: () => void }) {
  const targetRect = useTargetRect(config.targetSelector);
  if (!targetRect) return null;

  return ReactDOM.createPortal(
    <>
      <SpotlightOverlay rects={[targetRect]} onClickAway={onDismiss} />
      <Tooltip config={config} targetRect={targetRect} onSkip={onDismiss} />
    </>,
    document.body,
  );
}

function MultiTooltipStep({ configs, onDismiss }: { configs: TooltipConfig[]; onDismiss: () => void }) {
  const rects = useTargetRects(configs.map((c) => c.targetSelector));
  const validPairs = configs.map((c, i) => ({ config: c, rect: rects[i] })).filter((p): p is { config: TooltipConfig; rect: DOMRect } => p.rect !== null);

  if (validPairs.length === 0) return null;

  return ReactDOM.createPortal(
    <>
      <SpotlightOverlay rects={validPairs.map((p) => p.rect)} onClickAway={onDismiss} />
      {validPairs.map((p, i) => (
        <Tooltip key={i} config={p.config} targetRect={p.rect} onSkip={i === 0 ? onDismiss : undefined} />
      ))}
    </>,
    document.body,
  );
}

export default function TutorialOverlay() {
  const step = useAgentStore((s) => s.tutorialStep);
  const dismissed = useAgentStore((s) => s.tutorialDismissed);
  const dismissTutorial = useAgentStore((s) => s.dismissTutorial);

  if (dismissed || step === 'welcome' || step === 'waiting-for-turn' || step === 'done') return null;

  const singleConfig = SINGLE_STEP_CONFIG[step];
  const multiConfigs = MULTI_TOOLTIP_STEPS[step];

  return (
    <>
      {singleConfig && <SingleTooltipStep config={singleConfig} onDismiss={dismissTutorial} />}
      {multiConfigs && <MultiTooltipStep configs={multiConfigs} onDismiss={dismissTutorial} />}
    </>
  );
}
