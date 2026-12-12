import { useTranslator } from '@batonai/ui';
import type { ComposerAction, ConversationComposerProps } from '@batonai/ui/components';
import { useMemo } from 'react';
import type { SessionComposerAvailability } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';

interface ActionState {
  readonly availability: SessionComposerAvailability;
  readonly readOnly: boolean;
  readonly creating: boolean;
  readonly editing: boolean;
  readonly saving: boolean;
  readonly preferQueue: boolean;
  readonly disabledReason?: string;
  readonly send: () => void;
  readonly steer: () => void;
  readonly stop: () => void;
}

function actionStatus(pending: boolean, ready: boolean): ComposerAction['status'] {
  if (pending) {
    return 'pending';
  }
  return ready ? 'ready' : 'disabled';
}

export function useSessionComposerActions({
  availability,
  readOnly,
  creating,
  editing,
  saving,
  preferQueue,
  disabledReason,
  send,
  steer,
  stop,
}: ActionState): Pick<
  ConversationComposerProps,
  'submitAction' | 'secondaryAction' | 'stopAction'
> {
  const t = useTranslator(conversationMessages);
  const { turnId, stopping, sending, canSend, canSteer, canStop, canSave } = availability;
  const stopAction = useMemo<ConversationComposerProps['stopAction']>(
    () =>
      canStop && !readOnly
        ? {
            label: t('composerStop'),
            intent: 'stop',
            status: stopping ? 'pending' : 'ready',
            onActivate: stop,
          }
        : undefined,
    [canStop, readOnly, stop, stopping, t],
  );
  const sendStatus = actionStatus(creating || sending, !readOnly && canSend);
  const saveStatus = actionStatus(saving, !readOnly && canSave);
  const label = t(editing ? 'composerSave' : turnId ? 'composerQueue' : 'composerSend');
  const sendAction = useMemo<ComposerAction>(
    () => ({
      label,
      intent: editing ? 'save' : 'send',
      status: editing ? saveStatus : sendStatus,
      disabledReason,
      onActivate: send,
    }),
    [disabledReason, editing, label, saveStatus, send, sendStatus],
  );
  const steerAction = useMemo<ConversationComposerProps['secondaryAction']>(
    () =>
      canSteer && !readOnly
        ? { label: t('composerSteer'), intent: 'send', status: 'ready', onActivate: steer }
        : undefined,
    [canSteer, readOnly, steer, t],
  );
  if (editing) {
    return { submitAction: sendAction, stopAction };
  }
  if (steerAction) {
    const queueAction = sendStatus === 'ready' ? sendAction : undefined;
    return preferQueue && queueAction
      ? { submitAction: queueAction, secondaryAction: steerAction, stopAction }
      : { submitAction: steerAction, secondaryAction: queueAction, stopAction };
  }
  return sendStatus !== 'ready' && stopAction
    ? { submitAction: stopAction }
    : { submitAction: sendAction, stopAction };
}
