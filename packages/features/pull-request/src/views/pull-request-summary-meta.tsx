import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  PullRequestLabelChip,
  PullRequestLabelPicker,
  type PullRequestLabelPickerLabels,
  PullRequestMarkdown,
  PullRequestMarkdownEditor,
  type PullRequestMarkdownEditorLabels,
  PullRequestReviewerList,
} from '@batonai/ui/components';
import { Pencil } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IPullRequestService } from '../pull-request/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';
import { buildReviewerItems } from './pull-request-view-labels';

export const PullRequestSummaryMeta = observer(function PullRequestSummaryMeta() {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const detail = service.model.activeDetail;
  const pr = detail?.pullRequest;
  const [editingBody, setEditingBody] = useState(false);
  const [bodyDraft, setBodyDraft] = useState('');

  const editorLabels = useMemo<PullRequestMarkdownEditorLabels>(
    () => ({
      writeTab: t('writeTab'),
      previewTab: t('previewTab'),
      placeholder: t('commentPlaceholder'),
      emptyPreview: t('emptyPreview'),
      submit: t('save'),
      cancel: t('cancel'),
    }),
    [t],
  );

  const labelPickerLabels = useMemo<PullRequestLabelPickerLabels>(
    () => ({
      trigger: t('changeLabels'),
      searchPlaceholder: t('searchLabelsPlaceholder'),
      empty: t('noLabels'),
      apply: t('applyLabels'),
    }),
    [t],
  );

  const handleStartEdit = usePersistCallback(() => {
    setBodyDraft(pr?.body ?? '');
    setEditingBody(true);
  });

  const handleCancelEdit = usePersistCallback(() => {
    setEditingBody(false);
  });

  const handleSaveBody = usePersistCallback(async () => {
    const ok = await service.updateBody(bodyDraft);
    if (ok) {
      setEditingBody(false);
    }
  });

  const handleToggleTask = usePersistCallback((taskIndex: number, checked: boolean) => {
    void service.toggleDescriptionTask(taskIndex, checked);
  });

  const handleApplyLabels = usePersistCallback((nextLabels: readonly string[]) => {
    void service.setLabels(nextLabels);
  });

  if (!detail || !pr) {
    return null;
  }

  const busy = Boolean(detail.busyAction);
  const reviewers = buildReviewerItems(detail, t);
  const selectedLabelNames = pr.labels.map((label) => label.name);

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-medium text-muted-foreground">{t('descriptionHeading')}</h3>
          {pr.status === 'open' && !editingBody ? (
            <Button size="xs" variant="ghost" disabled={busy} onClick={handleStartEdit}>
              <Pencil aria-hidden className="size-3" />
              <span>{t('editDescription')}</span>
            </Button>
          ) : null}
        </div>
        {editingBody ? (
          <PullRequestMarkdownEditor
            value={bodyDraft}
            busy={busy}
            allowEmptySubmit
            autoFocus
            minRows={5}
            labels={editorLabels}
            onChange={setBodyDraft}
            onSubmit={handleSaveBody}
            onCancel={handleCancelEdit}
          />
        ) : pr.body.trim() ? (
          <PullRequestMarkdown text={pr.body} onToggleTask={handleToggleTask} />
        ) : (
          <p className="text-xs text-muted-foreground">{t('noDescription')}</p>
        )}
      </section>
      <section className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-card p-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">{t('labelsHeading')}</span>
            {detail.repoLabels.length > 0 ? (
              <PullRequestLabelPicker
                availableLabels={detail.repoLabels}
                selectedNames={selectedLabelNames}
                busy={busy}
                labels={labelPickerLabels}
                onApply={handleApplyLabels}
              />
            ) : null}
          </div>
          {pr.labels.length === 0 ? (
            <span className="text-xs text-muted-foreground">{t('noLabels')}</span>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {pr.labels.map((label) => (
                <PullRequestLabelChip key={label.name} label={label} />
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t('reviewersHeading')}</span>
          <PullRequestReviewerList reviewers={reviewers} emptyLabel={t('noReviewers')} />
        </div>
      </section>
    </div>
  );
});
