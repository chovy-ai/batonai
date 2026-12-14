import { useService } from '@batonai/bedrock/di/react';
import { detectShortcutPlatform, useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  CodeReviewAnnotationContainer,
  type CodeReviewLineSide,
  DiffCommentAnnotation,
  DiffWithheldNotice,
  InlineReviewThreadCard,
  InlineReviewThreads,
  PendingReviewCommentCard,
  type PullRequestReviewThreadView,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IPullRequestService } from '../pull-request/contract/pull-request.interface';
import {
  buildInlineThreadLabels,
  type CodeLineAnchor,
  type CodeLineAnnotationPayload,
  draftCommentTexts,
} from './pull-request-code-logic';
import { pullRequestMessages } from './pull-request-i18n';

export interface PullRequestCodeAnnotationProps {
  readonly path: string;
  readonly lineNumber: number;
  readonly side: CodeReviewLineSide;
  readonly payload: CodeLineAnnotationPayload;
  readonly draftAnchor?: CodeLineAnchor;
  readonly onSubmitDraft: (
    path: string,
    lineNumber: number,
    side: CodeReviewLineSide,
    body: string,
  ) => void;
  readonly onCancelDraft: () => void;
}

export const PullRequestCodeAnnotation = observer(function PullRequestCodeAnnotation({
  path,
  lineNumber,
  side,
  payload,
  draftAnchor,
  onSubmitDraft,
  onCancelDraft,
}: PullRequestCodeAnnotationProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const locale = useLocale();
  const detail = service.model.activeDetail;
  const busy = Boolean(detail?.busyAction);
  const scopeKey = detail?.prKey ?? 'default';

  const [draftText, setDraftText] = useState(() =>
    draftAnchor ? (draftCommentTexts.get(draftAnchor) ?? '') : '',
  );

  const threadLabels = useMemo(() => buildInlineThreadLabels(t), [t]);
  const shortcutHint = useMemo(() => {
    const shortcut = `${detectShortcutPlatform() === 'mac' ? '⌘' : 'Ctrl'} + Enter`;
    return t('codeShortcutHint', { shortcut });
  }, [t]);

  const handleDraftChange = usePersistCallback((next: string) => {
    setDraftText(next);
    if (draftAnchor) {
      draftCommentTexts.set(draftAnchor, next);
    }
  });
  const handleReply = usePersistCallback((nativeRef: string, body: string) =>
    service.replyToReviewThread(nativeRef, body),
  );
  const handleToggleResolved = usePersistCallback((nativeRef: string, resolved: boolean) =>
    service.setReviewThreadResolved(nativeRef, resolved),
  );
  const handleUpdatePending = usePersistCallback((id: string, body: string) => {
    service.updatePendingComment(id, body);
  });
  const handleRemovePending = usePersistCallback((id: string) => {
    service.removePendingComment(id);
  });
  const resolvedLabel = usePersistCallback((count: number) =>
    t('codeResolvedConversations', { count }),
  );
  const renderThread = usePersistCallback(
    (reviewThread: PullRequestReviewThreadView, hidden: boolean) => (
      <InlineReviewThreadCard
        key={`${scopeKey}:${reviewThread.nativeRef}`}
        scopeKey={scopeKey}
        reviewThread={reviewThread}
        busy={busy}
        hidden={hidden}
        locale={locale}
        labels={threadLabels}
        onReply={handleReply}
        onToggleResolved={handleToggleResolved}
      />
    ),
  );

  return (
    <CodeReviewAnnotationContainer>
      {payload.withheld ? <DiffWithheldNotice message={t('codeNoPatchDescription')} /> : null}
      <InlineReviewThreads
        threads={payload.reviewThreads}
        resolvedLabel={resolvedLabel}
        renderThread={renderThread}
      />
      {payload.pendingComments.map((comment) => (
        <PendingReviewCommentCard
          key={comment.id}
          id={comment.id}
          body={comment.body}
          pendingBadgeLabel={t('codePendingHint')}
          editLabel={t('edit')}
          deleteLabel={t('delete')}
          saveLabel={t('save')}
          cancelLabel={t('cancel')}
          onUpdate={handleUpdatePending}
          onRemove={handleRemovePending}
        />
      ))}
      {payload.composing ? (
        <DiffCommentAnnotation
          path={path}
          lineNumber={lineNumber}
          side={side}
          text={draftText}
          onTextChange={handleDraftChange}
          placeholder={t('codeAddComment')}
          submitLabel={t('codeAddPending')}
          cancelLabel={t('cancel')}
          shortcutHint={shortcutHint}
          onSubmit={onSubmitDraft}
          onCancel={onCancelDraft}
        />
      ) : null}
    </CodeReviewAnnotationContainer>
  );
});
