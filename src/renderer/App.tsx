import { useAgentStore } from './store/agent-store';
import { useAgentEvents } from './hooks/use-agent-events';
import { Dashboard } from './components/Dashboard';
import AgentDetail from './components/AgentDetail';

export default function App() {
  useAgentEvents();
  const view = useAgentStore((s) => s.view);
  const selectedAgentId = useAgentStore((s) => s.selectedAgentId);
  const agents = useAgentStore((s) => s.agents);
  const setView = useAgentStore((s) => s.setView);
  const selectAgent = useAgentStore((s) => s.selectAgent);
  const abortAgent = useAgentStore((s) => s.abortAgent);
  const intervene = useAgentStore((s) => s.intervene);

  const selectedAgent = selectedAgentId ? agents[selectedAgentId] : null;

  return (
    <div className="h-screen bg-[#0f0f0f] text-gray-100 flex flex-col">
      {view === 'dashboard' || !selectedAgent ? (
        <Dashboard />
      ) : (
        <AgentDetail
          agent={selectedAgent}
          onBack={() => {
            selectAgent(null);
            setView('dashboard');
          }}
          onAbort={abortAgent}
          onIntervene={intervene}
        />
      )}
    </div>
  );
}
