import { useTranslator } from '@batonai/ui';
import { Button, Empty } from '@batonai/ui/components';
import { memo } from 'react';
import { conversationMessages } from '../i18n';

interface ConversationSidePullRequestsProps {
  readonly onOpenChanges: () => void;
}

export const ConversationSidePullRequests = memo(function ConversationSidePullRequests({
  onOpenChanges,
}: ConversationSidePullRequestsProps) {
  const t = useTranslator(conversationMessages);
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-4">
      <Empty
        title={t('prEmptyTitle')}
        description={t('prEmptyDesc')}
        density="compact"
        action={
          <Button size="xs" variant="outline" onClick={onOpenChanges}>
            {t('viewChanges')}
          </Button>
        }
      />
    </div>
  );
});
