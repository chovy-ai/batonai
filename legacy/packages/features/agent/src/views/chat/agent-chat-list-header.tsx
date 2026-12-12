import { useTranslator } from '@batonai/ui';
import {
  Button,
  ConversationSidebarHeader,
  ConversationSidebarSearch,
} from '@batonai/ui/components';
import { ArrowLeft, Plus } from '@batonai/ui/icons';
import { memo, type ReactNode } from 'react';
import { agentMessages } from '../i18n';

export const AgentChatListHeader = memo(function AgentChatListHeader({
  query,
  onQueryChange,
  onBack,
  onNew,
  archiveButton,
  cannotCreate,
}: {
  readonly query: string;
  readonly onQueryChange: (value: string) => void;
  readonly onBack?: () => void;
  readonly onNew?: () => void;
  readonly archiveButton: ReactNode;
  readonly cannotCreate: boolean;
}) {
  const t = useTranslator(agentMessages);
  return onBack ? (
    <>
      <ConversationSidebarHeader
        title={t('chatTitle')}
        leading={
          <Button variant="ghost" size="icon-xs" aria-label={t('chatBack')} onClick={onBack}>
            <ArrowLeft aria-hidden="true" />
          </Button>
        }
        actions={archiveButton}
      />
      <ConversationSidebarSearch
        value={query}
        onValueChange={onQueryChange}
        onCreate={onNew}
        createDisabled={cannotCreate}
      />
    </>
  ) : (
    <header className="flex items-center justify-between gap-2">
      <h2 className="text-task-body font-semibold">{t('chatTitle')}</h2>
      <div className="flex items-center gap-1">
        {archiveButton}
        {onNew && (
          <Button
            size="section-action-wide"
            variant="subtle"
            onClick={onNew}
            disabled={cannotCreate}
          >
            <Plus aria-hidden="true" />
            {t('chatNew')}
          </Button>
        )}
      </div>
    </header>
  );
});
