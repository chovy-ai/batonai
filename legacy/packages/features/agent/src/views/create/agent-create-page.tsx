import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, FlowShell, Spinner } from '@batonai/ui/components';
import { ChevronRight, CircleCheck, Star } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { AgentAvatar } from '../shared/agent-avatar';
import { providers, reportedFailure } from '../shared/agent-presentation';
import { AgentConfigurationStep } from './agent-configuration-step';
import { AgentProviderStep } from './agent-provider-step';

interface AgentCreatePageProps {
  draftKey: string;
  onStep: (step: 1 | 2 | 3) => void;
  onCancel: () => void;
  onOpenAgent: (agentId: string) => void;
  onOpenList: () => void;
}

function renderReadyStep(
  created: string | undefined,
  agentName: string,
  providerLabel: string | undefined,
  t: typeof agentMessages.t,
) {
  return (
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
        <h2 className="text-title font-semibold">{t('agentReadyTitle', { name: agentName })}</h2>
        {providerLabel && (
          <p className="text-label text-muted-foreground">
            {t('usingProvider', { provider: providerLabel })}
          </p>
        )}
      </div>
    </div>
  );
}

function renderStepActions(params: {
  step: 1 | 2 | 3;
  locked: boolean;
  creating: boolean;
  onCancel: () => void;
  onAdvance: () => void;
  onSubmit: () => void;
  onOpenList: () => void;
  onOpen: () => void;
  t: typeof agentMessages.t;
}) {
  const { step, locked, creating, onCancel, onAdvance, onSubmit, onOpenList, onOpen, t } = params;
  if (step === 3) {
    return (
      <>
        <Button variant="ghost" onClick={onOpenList}>
          {t('backToAgentList')}
        </Button>
        <Button onClick={onOpen}>{t('openAgent')}</Button>
      </>
    );
  }
  return (
    <>
      <Button variant="ghost" onClick={onCancel} disabled={locked}>
        {t('cancel')}
      </Button>
      {step === 1 ? (
        <Button onClick={onAdvance}>
          {t('next')}
          <ChevronRight />
        </Button>
      ) : (
        <Button onClick={onSubmit} disabled={locked} aria-busy={creating}>
          {creating && <Spinner size="sm" />}
          {creating ? t('creating') : t('createAgent')}
        </Button>
      )}
    </>
  );
}

export const AgentCreatePage = observer(function AgentCreatePage({
  draftKey,
  onStep,
  onCancel,
  onOpenAgent,
  onOpenList,
}: AgentCreatePageProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const steps = useMemo(() => [t('stepSelectProvider'), t('stepConfigure'), t('stepFinish')], [t]);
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
        title={t('createAgent')}
        steps={steps}
        current={step - 1}
        onClose={locked ? undefined : step === 3 ? onOpenList : onCancel}
        actions={renderStepActions({
          step,
          locked: Boolean(locked),
          creating: Boolean(model?.creating),
          onCancel,
          onAdvance: advance,
          onSubmit: submit,
          onOpenList,
          onOpen: open,
          t,
        })}
      >
        {step === 1 && <AgentProviderStep draftKey={draftKey} />}
        {step === 2 && <AgentConfigurationStep draftKey={draftKey} onChangeProvider={back} />}
        {step === 3 &&
          renderReadyStep(
            created,
            created ? (service.agent(created)?.name ?? '') : '',
            model?.draft.provider ? providers[model.draft.provider].label : undefined,
            t,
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
