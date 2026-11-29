import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import type { ConversationComposerProps } from '@batonai/ui/components';
import { useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

export function useConversationUsage(id: string): ConversationComposerProps['usage'] {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const draft = service.draft(id);
  const conversation = service.conversation(id);
  const summary = service.list.summaries.get(id) ?? conversation?.summary;
  const provider = draft?.provider ?? summary?.provider;
  const scope = draft ? '' : id;
  const state = provider ? service.usage(provider, scope) : undefined;
  const compactDisabled = Boolean(
    !service.session(id)?.turnIds.length || summary?.archived || summary?.status === 'running',
  );
  const load = usePersistCallback((force: boolean) => {
    if (provider) {
      service.loadUsage(provider, scope, force);
    }
  });
  const open = usePersistCallback((shown: boolean) => {
    if (shown) {
      load(false);
    }
  });
  const refresh = usePersistCallback(() => load(true));
  const compact = usePersistCallback(() => void service.compact(id));

  return useMemo(
    () =>
      provider
        ? {
            context: state?.data?.context,
            windows: state?.data?.windows ?? [],
            stale: state?.data?.stale,
            accountUnavailable: state?.data?.accountUnavailable,
            loading: state?.loading,
            error: state?.error ? t('usageLoadError') : undefined,
            onOpenChange: open,
            onRefresh: refresh,
            compact: { disabled: compactDisabled, onActivate: compact },
          }
        : undefined,
    [compactDisabled, provider, state, t],
  );
}
