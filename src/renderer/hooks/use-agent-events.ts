import { useEffect } from 'react';
import { useAgentStore } from '../store/agent-store';
import type { AgentUIEvent } from '../store/agent-store';

export function useAgentEvents(): void {
  const handleAgentEvent = useAgentStore((s) => s.handleAgentEvent);

  useEffect(() => {
    const cleanup = window.embedder.onAgentEvent((payload) => {
      handleAgentEvent(payload.agentId, payload.event as unknown as AgentUIEvent);
    });
    return cleanup;
  }, [handleAgentEvent]);
}
