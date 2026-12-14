import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  PullRequestActivityUnavailable,
  PullRequestConversationGhost,
  PullRequestSection,
  toastManager,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type UIEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { IPullRequestService } from '../pull-request/contract/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';
import { PullRequestSummaryChecksSection } from './pull-request-summary-checks-section';
import { PullRequestSummaryCommentsActions } from './pull-request-summary-comments-actions';
import { PullRequestSummaryConversationList } from './pull-request-summary-conversation-list';
import {
  patchSummaryViewMemory,
  readSummaryViewMemory,
  SUMMARY_COMMENT_PAGE,
} from './pull-request-summary-memory';
import { PullRequestSummaryMeta } from './pull-request-summary-meta';
import {
  buildSummaryCommentLabels,
  buildSummaryThreadLabels,
  resolveEmptyCommentsCopy,
} from './pull-request-view-labels';

export interface PullRequestSummaryTabProps {
  readonly onOpenExternalUrl?: (url: string) => void;
}

export const PullRequestSummaryTab = observer(function PullRequestSummaryTab({
  onOpenExternalUrl,
}: PullRequestSummaryTabProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const locale = useLocale();
  const { activeDetail: detail, layout, activeAccountLogin } = service.model;
  const prKey = detail?.prKey ?? '';
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const [order, setOrder] = useState<'newest' | 'oldest'>(() => readSummaryViewMemory(prKey).order);
  const [shown, setShown] = useState<number>(() => readSummaryViewMemory(prKey).shown);
  const [scopedPrKey, setScopedPrKey] = useState(prKey);
  if (scopedPrKey !== prKey) {
    setScopedPrKey(prKey);
    const saved = readSummaryViewMemory(prKey);
    setOrder(saved.order);
    setShown(saved.shown);
  }

  useLayoutEffect(() => {
    const node = scrollRef.current;
    if (!node || !prKey) {
      return;
    }
    node.scrollTop = readSummaryViewMemory(prKey).scrollTop;
  }, [prKey]);

  const handleScroll = usePersistCallback((event: UIEvent<HTMLDivElement>) => {
    patchSummaryViewMemory(prKey, { scrollTop: event.currentTarget.scrollTop });
  });

  const { commentLabels, threadLabels } = useMemo(() => {
    const comment = buildSummaryCommentLabels(t);
    return { commentLabels: comment, threadLabels: buildSummaryThreadLabels(t, comment) };
  }, [t]);

  const handleShowBotsChange = usePersistCallback((showBots: boolean) => {
    service.setCommentFilter({ ...layout.commentFilter, showBots });
  });
  const handleShowResolvedChange = usePersistCallback((showResolved: boolean) => {
    service.setCommentFilter({ ...layout.commentFilter, showResolved });
  });
  const handleToggleOrder = usePersistCallback(() => {
    const next = order === 'newest' ? 'oldest' : 'newest';
    setOrder(next);
    patchSummaryViewMemory(prKey, { order: next });
  });
  const handleShowOlder = usePersistCallback(() => {
    const next = shown + SUMMARY_COMMENT_PAGE;
    setShown(next);
    patchSummaryViewMemory(prKey, { shown: next });
  });
  const handleShowRecent = usePersistCallback(() => {
    setShown(SUMMARY_COMMENT_PAGE);
    patchSummaryViewMemory(prKey, { shown: SUMMARY_COMMENT_PAGE });
  });
  const handleRefresh = usePersistCallback(() => void service.refreshDetail());
  const handleUpdateComment = usePersistCallback(async (id: number, body: string) => {
    const ok = await service.updateComment(id, body);
    if (!ok) {
      toastManager.add({ type: 'error', title: t('commentSaveFailed') });
    }
    return ok;
  });
  const handleDeleteComment = usePersistCallback((id: number) => service.deleteComment(id));
  const handleReplyThread = usePersistCallback((nativeRef: string, body: string) =>
    service.replyToReviewThread(nativeRef, body),
  );
  const handleToggleResolved = usePersistCallback((nativeRef: string, resolved: boolean) =>
    service.setReviewThreadResolved(nativeRef, resolved),
  );

  if (!detail) {
    return null;
  }

  const pr = detail.pullRequest;
  const repoBaseUrl =
    detail.repoInfo?.htmlUrl || (pr ? `https://${pr.host}/${pr.owner}/${pr.repo}` : undefined);
  const filteredItems = detail.conversationItems;
  const recentItems = filteredItems.slice(Math.max(0, filteredItems.length - shown));
  const hiddenCount = filteredItems.length - recentItems.length;
  const visibleItems = order === 'newest' ? recentItems.toReversed() : recentItems;
  const emptyCommentsCopy = resolveEmptyCommentsCopy(
    detail.allConversationItems.length,
    filteredItems.length,
    detail.filteredOutCommentCount,
    t,
  );
  const showConversation = !detail.activityLoading && !detail.activityError;

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      tabIndex={-1}
      data-pull-request-summary-scroll=""
      className="h-full overflow-y-auto pb-16 outline-none"
    >
      <PullRequestSummaryMeta />
      <PullRequestSummaryChecksSection onOpenExternalUrl={onOpenExternalUrl} />
      <PullRequestSection
        key={`comments:${detail.prKey}`}
        openKey={`${detail.prKey}:comments`}
        name="comments"
        title={t('commentsSectionTitle', { count: pr?.commentCount ?? detail.totalCommentCount })}
        actions={
          <PullRequestSummaryCommentsActions
            showBots={layout.commentFilter.showBots}
            showResolved={layout.commentFilter.showResolved}
            filteredOutCount={detail.filteredOutCommentCount}
            order={order}
            onShowBotsChange={handleShowBotsChange}
            onShowResolvedChange={handleShowResolvedChange}
            onToggleOrder={handleToggleOrder}
          />
        }
      >
        {detail.activityLoading ? (
          <PullRequestConversationGhost ariaLabel={t('activityLoadingConversation')} />
        ) : null}
        {!detail.activityLoading && detail.activityError ? (
          <PullRequestActivityUnavailable
            compact
            title={t('activityUnavailableTitle')}
            error={detail.activityError}
            retryLabel={t('retry')}
            onRetry={handleRefresh}
          />
        ) : null}
        {showConversation ? (
          <>
            {detail.commentsTruncated ? (
              <p className="mb-2 rounded-md border border-warning/30 bg-warning-surface px-2 py-1.5 text-xs">
                {t('commentsTruncatedWarning', { count: detail.totalCommentCount })}
              </p>
            ) : null}
            {emptyCommentsCopy ? (
              <p className="py-2 text-xs text-muted-foreground">{emptyCommentsCopy}</p>
            ) : (
              <PullRequestSummaryConversationList
                prKey={detail.prKey}
                repoBaseUrl={repoBaseUrl}
                activeAccountLogin={activeAccountLogin}
                items={visibleItems}
                order={order}
                hiddenCount={hiddenCount}
                shownCount={shown}
                pageSize={SUMMARY_COMMENT_PAGE}
                busy={Boolean(detail.busyAction)}
                locale={locale}
                commentLabels={commentLabels}
                threadLabels={threadLabels}
                onShowOlder={handleShowOlder}
                onShowRecent={handleShowRecent}
                onUpdateComment={handleUpdateComment}
                onDeleteComment={handleDeleteComment}
                onReplyThread={handleReplyThread}
                onToggleResolved={handleToggleResolved}
                onOpenExternalUrl={onOpenExternalUrl}
              />
            )}
          </>
        ) : null}
      </PullRequestSection>
    </div>
  );
});
