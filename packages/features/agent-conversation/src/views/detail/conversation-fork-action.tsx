import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Spinner, Tooltip } from '@batonai/ui/components';
import { GitFork } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useRef, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

interface ConversationForkActionProps {
  readonly conversationId: string;
  readonly turnId?: string;
  readonly onOpen: (conversationId: string) => void;
}

export const ConversationForkAction = observer(function ConversationForkAction({
  conversationId,
  turnId,
  onOpen,
}: ConversationForkActionProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const operation = useRef<symbol | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(
    () => () => {
      operation.current = undefined;
    },
    [],
  );
  const fork = usePersistCallback(async () => {
    if (operation.current) {
      return;
    }
    const started = Symbol();
    operation.current = started;
    setBusy(true);
    setError(undefined);
    const result = await service.forkConversation(conversationId, turnId);
    if (operation.current !== started) {
      return;
    }
    operation.current = undefined;
    setBusy(false);
    if ('error' in result) {
      setError(result.error.message);
    } else {
      onOpen(result.id);
    }
  });
  const label = turnId ? t('forkFromTurn') : t('forkWholeConversation');
  return (
    <>
      <Tooltip content={label}>
        <Button
          variant="ghost"
          size={turnId ? 'xs' : 'icon-xs'}
          aria-label={label}
          aria-busy={busy}
          disabled={busy}
          onClick={fork}
        >
          {busy ? <Spinner size="sm" /> : <GitFork aria-hidden="true" />}
          {turnId && label}
        </Button>
      </Tooltip>
      {error && (
        <span role="alert" className="text-caption text-destructive">
          {error}
        </span>
      )}
    </>
  );
});
