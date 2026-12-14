import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  PullRequestEditButton,
  PullRequestLabelChip,
  PullRequestLabelPicker,
  PullRequestMarkdown,
  PullRequestMarkdownEditor,
  PullRequestMetaRow,
  PullRequestReviewerList,
  PullRequestSection,
  toastManager,
} from '@batonai/ui/components';
import { Tag, Users } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IPullRequestService } from '../pull-request/contract/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';
import { buildReviewerItems, buildSummaryMetaLabels } from './pull-request-view-labels';

export const PullRequestSummaryMeta = observer(function PullRequestSummaryMeta() {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const detail = service.model.activeDetail;
  const pr = detail?.pullRequest;
  const [bodyScope, setBodyScope] = useState<{
    readonly prKey: string;
    readonly body: string;
  } | null>(null);

  const { editorLabels, labelPickerLabels } = useMemo(() => buildSummaryMetaLabels(t), [t]);

  const handleStartEdit = usePersistCallback(() => {
    if (!detail) {
      return;
    }
    setBodyScope({ prKey: detail.prKey, body: detail.descriptionBody });
  });

  const handleCancelEdit = usePersistCallback(() => {
    setBodyScope(null);
  });

  const handleDraftChange = usePersistCallback((next: string) => {
    setBodyScope((current) => (current ? { ...current, body: next } : current));
  });

  const handleSaveBody = usePersistCallback(async () => {
    if (!bodyScope || detail?.descriptionSaving) {
      return;
    }
    const ok = await service.updateBody(bodyScope.body);
    if (ok) {
      setBodyScope(null);
    } else {
      toastManager.add({ type: 'error', title: t('descriptionSaveFailed') });
    }
  });

  const handleToggleTask = usePersistCallback(async (taskIndex: number, checked: boolean) => {
    const ok = await service.toggleDescriptionTask(taskIndex, checked);
    if (!ok) {
      toastManager.add({ type: 'error', title: t('descriptionSaveFailed') });
    }
  });

  const handleApplyLabels = usePersistCallback((nextLabels: readonly string[]) => {
    void service.setLabels(nextLabels);
  });

  if (!detail || !pr) {
    return null;
  }

  const editingBody = bodyScope?.prKey === detail.prKey;
  const busy = Boolean(detail.busyAction);
  const reviewers = buildReviewerItems(detail, t);
  const selectedLabelNames = pr.labels.map((label) => label.name);
  const repoBaseUrl = detail.repoInfo?.htmlUrl || `https://${pr.host}/${pr.owner}/${pr.repo}`;
  const description = detail.descriptionBody;

  return (
    <>
      <section className="px-4 pt-2.5 pb-1">
        <div className="space-y-2">
          <PullRequestMetaRow
            icon={<Users aria-hidden className="size-3.5" />}
            label={t('reviewersHeading')}
          >
            <span className="flex min-w-0 flex-wrap items-center gap-1.5">
              <PullRequestReviewerList reviewers={reviewers} emptyLabel={t('noneValue')} />
            </span>
          </PullRequestMetaRow>
          {pr.labels.length > 0 || detail.repoLabels.length > 0 ? (
            <PullRequestMetaRow
              icon={<Tag aria-hidden className="size-3.5" />}
              label={t('labelsHeading')}
            >
              <span className="flex min-w-0 flex-wrap items-center gap-1">
                {pr.labels.length === 0 ? (
                  <span className="text-muted-foreground">{t('noneValue')}</span>
                ) : (
                  pr.labels.map((label) => (
                    <PullRequestLabelChip
                      key={label.name}
                      label={label}
                      size="default"
                      className="max-w-48"
                      focusable
                    />
                  ))
                )}
                {detail.repoLabels.length > 0 ? (
                  <PullRequestLabelPicker
                    availableLabels={detail.repoLabels}
                    selectedNames={selectedLabelNames}
                    allowed={detail.canEditLabels}
                    busy={busy}
                    labels={labelPickerLabels}
                    onApply={handleApplyLabels}
                  />
                ) : null}
              </span>
            </PullRequestMetaRow>
          ) : null}
        </div>
      </section>

      <PullRequestSection
        key={`description:${detail.prKey}`}
        openKey={`${detail.prKey}:description`}
        name="description"
        title={t('descriptionHeading')}
        defaultOpen
        keepMounted
      >
        <div className="group">
          {editingBody && bodyScope ? (
            <PullRequestMarkdownEditor
              value={bodyScope.body}
              repoBaseUrl={repoBaseUrl}
              busy={detail.descriptionSaving}
              allowEmptySubmit
              autoFocus
              minRows={6}
              labels={editorLabels}
              onChange={handleDraftChange}
              onSubmit={handleSaveBody}
              onCancel={handleCancelEdit}
            />
          ) : (
            <div className="flex items-start gap-1" data-pr-description>
              {description.trim().length > 0 ? (
                <PullRequestMarkdown
                  className="min-w-0 flex-1"
                  text={description}
                  repoBaseUrl={repoBaseUrl}
                  onToggleTask={detail.canEditDescription ? handleToggleTask : undefined}
                />
              ) : (
                <p className="min-w-0 flex-1 text-sm italic text-muted-foreground">
                  {t('noDescription')}
                </p>
              )}
              {detail.canEditDescription ? (
                <PullRequestEditButton
                  aria-label={t('editDescription')}
                  disabled={detail.descriptionSaving}
                  onClick={handleStartEdit}
                />
              ) : null}
            </div>
          )}
        </div>
      </PullRequestSection>
    </>
  );
});
