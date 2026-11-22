import { IAgentService } from '@batonai/feature-agent';
import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { toast } from '@batonai/ui/components';

export class AgentFeedbackJob extends LifecycleJob {
  static readonly deps = [IAgentService] as const;
  protected readonly _name = 'agent-feedback';

  constructor(private readonly agents: IAgentService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      this._register(
        this.agents.onError(({ agentId, draftKey, error }) => {
          if (!draftKey && agentId) {
            toast.error(error.message, { id: `agent-${agentId}-${error.code ?? error.message}` });
          }
        }),
      );
      this._register(
        this.agents.onDidAutosave((agentId) => {
          toast.success('已更新智能体', { id: `agent-${agentId}-updated` });
        }),
      );
    }
  }
}
