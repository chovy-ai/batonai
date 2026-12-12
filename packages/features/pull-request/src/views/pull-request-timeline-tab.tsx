import { useService } from '@batonai/bedrock/di/react';
import { useLocale, useTranslator } from '@batonai/ui';
import { PullRequestTimelineList } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IPullRequestService } from '../pull-request/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';
import { mapTimelineRowItems } from './pull-request-view-labels';

export interface PullRequestTimelineTabProps {
  readonly onOpenExternalUrl?: (url: string) => void;
}

export const PullRequestTimelineTab = observer(function PullRequestTimelineTab({
  onOpenExternalUrl,
}: PullRequestTimelineTabProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const locale = useLocale();
  const detail = service.model.activeDetail;

  if (!detail) {
    return null;
  }

  const items = mapTimelineRowItems(detail, t);

  return (
    <PullRequestTimelineList
      items={items}
      emptyLabel={t('noTimelineEvents')}
      locale={locale}
      copyLabel={t('copyCommitSha')}
      copiedLabel={t('copied')}
      openExternalLabel={t('openCommit')}
      onOpenExternal={onOpenExternalUrl}
    />
  );
});
