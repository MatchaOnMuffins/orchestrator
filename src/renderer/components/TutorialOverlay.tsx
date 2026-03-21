import { useEffect, useState, useRef } from 'react';
import ReactDOM from 'react-dom';
import { Plus, Send, Sparkles } from 'lucide-react';
import { useAgentStore, type TutorialStep } from '../store/agent-store';

interface TooltipConfig {
  targetSelector: string;
  position: 'bottom' | 'top' | 'left' | 'right';
  title: string;
  description: string;
  icon?: React.ReactNode;
}

const STEP_CONFIG: Partial<Record<TutorialStep, TooltipConfig>> = {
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
  'watch-work': {
    targetSelector: '[data-tutorial="agent-pane"]',
    position: 'top',
    title: 'Your agent is working!',
    description: 'Watch its progress here. You can create more agents to work in parallel — try the + New button again!',
    icon: <Sparkles size={14} />,
  },
};

function Tooltip({ config, targetRect }: { config: TooltipConfig; targetRect: DOMRect }) {
  const { position, title, description, icon } = config;

  let style: React.CSSProperties = {};
  let arrowStyle: React.CSSProperties = {};
  let arrowClass = '';

  const gap = 12;
  const margin = 16;

  switch (position) {
    case 'bottom': {
      const centerX = targetRect.left + targetRect.width / 2;
      const wouldOverflowRight = centerX + 160 > window.innerWidth - margin;
      const wouldOverflowLeft = centerX - 160 < margin;

      if (wouldOverflowRight) {
        // Right-align: anchor to the right edge of the target
        style = {
          top: targetRect.bottom + gap,
          right: window.innerWidth - targetRect.right - 8,
        };
        const arrowRight = Math.max(12, targetRect.width / 2);
        arrowStyle = { top: -6, right: arrowRight, transform: 'rotate(45deg)' };
      } else if (wouldOverflowLeft) {
        style = {
          top: targetRect.bottom + gap,
          left: targetRect.left - 8,
        };
        const arrowLeft = Math.max(12, targetRect.width / 2);
        arrowStyle = { top: -6, left: arrowLeft, transform: 'rotate(45deg)' };
      } else {
        style = {
          top: targetRect.bottom + gap,
          left: centerX,
          transform: 'translateX(-50%)',
        };
        arrowStyle = { top: -6, left: '50%', transform: 'translateX(-50%) rotate(45deg)' };
      }
      arrowClass = 'border-l border-t';
      break;
    }
    case 'top': {
      const centerX = targetRect.left + targetRect.width / 2;
      const wouldOverflowRight = centerX + 160 > window.innerWidth - margin;
      const wouldOverflowLeft = centerX - 160 < margin;

      if (wouldOverflowRight) {
        style = {
          bottom: window.innerHeight - targetRect.top + gap,
          right: window.innerWidth - targetRect.right - 8,
        };
        const arrowRight = Math.max(12, targetRect.width / 2);
        arrowStyle = { bottom: -6, right: arrowRight, transform: 'rotate(45deg)' };
      } else if (wouldOverflowLeft) {
        style = {
          bottom: window.innerHeight - targetRect.top + gap,
          left: targetRect.left - 8,
        };
        const arrowLeft = Math.max(12, targetRect.width / 2);
        arrowStyle = { bottom: -6, left: arrowLeft, transform: 'rotate(45deg)' };
      } else {
        style = {
          bottom: window.innerHeight - targetRect.top + gap,
          left: centerX,
          transform: 'translateX(-50%)',
        };
        arrowStyle = { bottom: -6, left: '50%', transform: 'translateX(-50%) rotate(45deg)' };
      }
      arrowClass = 'border-r border-b';
      break;
    }
    case 'left':
      style = {
        top: targetRect.top + targetRect.height / 2,
        right: window.innerWidth - targetRect.left + gap,
        transform: 'translateY(-50%)',
      };
      arrowStyle = { top: '50%', right: -6, transform: 'translateY(-50%) rotate(45deg)' };
      arrowClass = 'border-r border-t';
      break;
    case 'right':
      style = {
        top: targetRect.top + targetRect.height / 2,
        left: targetRect.right + gap,
        transform: 'translateY(-50%)',
      };
      arrowStyle = { top: '50%', left: -6, transform: 'translateY(-50%) rotate(45deg)' };
      arrowClass = 'border-l border-b';
      break;
  }

  return (
    <div
      className="fixed z-[10001] w-72 animate-in fade-in slide-in-from-bottom-2 duration-300"
      style={style}
    >
      <div className="relative bg-[#1a1630] border border-[#00cccc]/40 rounded-lg px-4 py-3 shadow-[0_0_20px_rgba(0,204,204,0.15)]">
        <div
          className={`absolute w-3 h-3 bg-[#1a1630] border-[#00cccc]/40 ${arrowClass}`}
          style={arrowStyle}
        />
        <div className="flex items-start gap-2.5">
          {icon && (
            <span className="mt-0.5 text-[#00cccc] shrink-0">{icon}</span>
          )}
          <div>
            <p className="text-sm font-semibold text-[#f1eff5] mb-0.5">{title}</p>
            <p className="text-xs text-[#8b80b3] leading-relaxed">{description}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function SpotlightOverlay({ targetRect, onClick }: { targetRect: DOMRect; onClick: () => void }) {
  const padding = 6;
  const radius = 8;

  const x = targetRect.left - padding;
  const y = targetRect.top - padding;
  const w = targetRect.width + padding * 2;
  const h = targetRect.height + padding * 2;

  return (
    <svg
      className="fixed inset-0 z-[10000] w-full h-full pointer-events-auto cursor-default"
      onClick={onClick}
    >
      <defs>
        <mask id="tutorial-spotlight">
          <rect width="100%" height="100%" fill="white" />
          <rect x={x} y={y} width={w} height={h} rx={radius} fill="black" />
        </mask>
      </defs>
      <rect
        width="100%" height="100%"
        fill="rgba(15, 13, 22, 0.65)"
        mask="url(#tutorial-spotlight)"
      />
      {/* Glow ring around cutout */}
      <rect
        x={x - 1} y={y - 1}
        width={w + 2} height={h + 2}
        rx={radius + 1}
        fill="none"
        stroke="rgba(0, 204, 204, 0.3)"
        strokeWidth="2"
      />
    </svg>
  );
}

export default function TutorialOverlay() {
  const step = useAgentStore((s) => s.tutorialStep);
  const dismissed = useAgentStore((s) => s.tutorialDismissed);
  const dismissTutorial = useAgentStore((s) => s.dismissTutorial);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval>>(undefined);

  const config = STEP_CONFIG[step];

  // Poll for the target element
  useEffect(() => {
    if (!config) {
      setTargetRect(null);
      return;
    }

    const findTarget = () => {
      const el = document.querySelector(config.targetSelector);
      if (el) {
        setTargetRect(el.getBoundingClientRect());
      } else {
        setTargetRect(null);
      }
    };

    findTarget();
    pollRef.current = setInterval(findTarget, 200);
    window.addEventListener('resize', findTarget);

    return () => {
      clearInterval(pollRef.current);
      window.removeEventListener('resize', findTarget);
    };
  }, [config]);

  if (dismissed || step === 'welcome' || step === 'done' || !config || !targetRect) {
    return null;
  }

  return ReactDOM.createPortal(
    <>
      <SpotlightOverlay targetRect={targetRect} onClick={dismissTutorial} />
      <Tooltip config={config} targetRect={targetRect} />
      <button
        className="fixed bottom-4 right-4 z-[10002] px-3 py-1.5 text-xs text-[#6f609f] hover:text-[#c5bfd9] bg-[#1a1630] border border-[#2c2640] rounded-md hover:bg-[#2c2640] transition-colors"
        onClick={dismissTutorial}
      >
        Skip tutorial
      </button>
    </>,
    document.body
  );
}
