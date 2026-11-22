import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, FlowShell, Spinner } from '@batonai/ui/components';
import { ChevronRight, CircleCheck, Star } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { AgentAvatar } from '../shared/agent-avatar';
import { providers, reportedFailure } from '../shared/agent-presentation';
import { AgentConfigurationStep } from './agent-configuration-step';
import { AgentProviderStep } from './agent-provider-step';

const steps = ['选择 Provider', '配置', '完成'];

interface AgentCreatePageProps {
  draftKey: string;
  onStep: (step: 1 | 2 | 3) => void;
  onCancel: () => void;
  onOpenAgent: (agentId: string) => void;
  onOpenList: () => void;
}

export const AgentCreatePage = observer(function AgentCreatePage({
  draftKey,
  onStep,
  onCancel,
  onOpenAgent,
  onOpenList,
}: AgentCreatePageProps) {
  const service = useService(IAgentService);
  const model = service.draft(draftKey);
  const step = model?.step ?? 1;
  const created = model?.createdAgentId;
  const locked = model?.creating || model?.uploadingAvatar;
  const back = usePersistCallback(() => onStep(1));
  const advance = usePersistCallback(() => {
    if (service.advanceDraft(draftKey)) {
      onStep(2);
    }
  });
  const submit = usePersistCallback(() => {
    if (!locked) {
      void service
        .submitDraft(draftKey)
        .then(() => onStep(3))
        .catch(reportedFailure);
    }
  });
  const keyboard = usePersistCallback((event: KeyboardEvent) => {
    if (
      step === 2 &&
      (event.metaKey || event.ctrlKey) &&
      event.key === 'Enter' &&
      !event.isComposing
    ) {
      event.preventDefault();
      submit();
    }
  });
  useEffect(() => {
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  }, []);
  const open = usePersistCallback(() => {
    if (created) {
      onOpenAgent(created);
    }
  });

  return (
    <div className="h-full min-h-0">
      <FlowShell
        title="创建智能体"
        steps={steps}
        current={step - 1}
        onClose={locked ? undefined : step === 3 ? onOpenList : onCancel}
        actions={
          step === 3 ? (
            <>
              <Button variant="ghost" onClick={onOpenList}>
                返回智能体列表
              </Button>
              <Button onClick={open}>打开智能体</Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={onCancel} disabled={locked}>
                取消
              </Button>
              {step === 1 ? (
                <Button onClick={advance}>
                  下一步
                  <ChevronRight />
                </Button>
              ) : (
                <Button onClick={submit} disabled={locked} aria-busy={model?.creating}>
                  {model?.creating && <Spinner size="sm" />}
                  {model?.creating ? '创建中…' : '创建智能体'}
                </Button>
              )}
            </>
          )
        }
      >
        {step === 1 && <AgentProviderStep draftKey={draftKey} />}
        {step === 2 && <AgentConfigurationStep draftKey={draftKey} onChangeProvider={back} />}
        {step === 3 && (
          <div className="mx-auto grid max-w-xl justify-items-center gap-5">
            <div className="flex h-36 w-full items-center justify-center gap-4 rounded-xl bg-primary text-primary-foreground">
              <Star size={24} className="opacity-40 motion-safe:animate-pulse" />
              <Star size={28} className="opacity-70 motion-safe:animate-pulse" />
              <Star size={32} />
            </div>
            <div className="relative">
              <AgentAvatar agentId={created} size="profile" />
              <CircleCheck
                size={18}
                className="absolute right-0 bottom-0 rounded-full bg-card text-success-foreground"
              />
            </div>
            <div className="text-center">
              <h2 className="text-title font-semibold">{`${created ? service.agent(created)?.name : ''} 已就绪`}</h2>
              {model?.draft.provider && (
                <p className="text-label text-muted-foreground">{`使用 ${providers[model.draft.provider].label}`}</p>
              )}
            </div>
          </div>
        )}
        {(model?.skillError || model?.error) && (
          <p role="alert" className="mt-4 text-label text-destructive">
            {(model.skillError ?? model.error)?.message}
          </p>
        )}
      </FlowShell>
    </div>
  );
});
