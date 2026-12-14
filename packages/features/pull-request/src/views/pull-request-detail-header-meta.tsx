import { useLocale, useTranslator } from '@batonai/ui';
import {
  formatRelativeTime,
  PullRequestActorLabel,
  PullRequestBaseBranch,
  type PullRequestBaseBranchLabels,
  type PullRequestChangeBreakdownLabels,
  PullRequestChangeBreakdownStat,
  PullRequestCopyableCode,
  PullRequestDetailCondensedRow,
  PullRequestDetailHeaderBody,
  PullRequestTitleEditor,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { IPullRequestDetailModel } from '../pull-request/contract/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';

export interface PullRequestDetailHeaderMetaProps {
  readonly detail: IPullRequestDetailModel;
  readonly mode: 'expanded' | 'condensed';
  readonly condensed: boolean;
  readonly baseBranchLabels: PullRequestBaseBranchLabels;
  readonly breakdownLabels: PullRequestChangeBreakdownLabels;
  readonly onSaveTitle: (nextTitle: string) => Promise<boolean>;
  readonly onUpdateBranch: () => void;
  readonly onOpenExternalUrl?: (url: string) => void;
}

export const PullRequestDetailHeaderMeta = observer(function PullRequestDetailHeaderMeta({
  detail,
  mode,
  condensed,
  baseBranchLabels,
  breakdownLabels,
  onSaveTitle,
  onUpdateBranch,
  onOpenExternalUrl,
}: PullRequestDetailHeaderMetaProps) {
  const t = useTranslator(pullRequestMessages);
  const locale = useLocale();
  const pr = detail.pullRequest;
  if (!pr) {
    return null;
  }

  const busy = Boolean(detail.busyAction);
  const relativeUpdated = pr.updatedAt ? formatRelativeTime(pr.updatedAt, locale) : '';

  if (mode === 'condensed') {
    return (
      <PullRequestDetailCondensedRow
        authorAvatar={
          <PullRequestActorLabel
            actor={pr.author}
            variant="avatar"
            openProfileLabel={t('openProfile')}
            onOpenProfile={onOpenExternalUrl}
            className="shrink-0"
          />
        }
        updated={relativeUpdated}
        base={
          <PullRequestBaseBranch
            baseBranch={pr.baseBranch}
            freshness={detail.baseFreshness}
            pending={busy}
            hidden={!condensed}
            iconClassName="size-3"
            labels={baseBranchLabels}
            onUpdateBranch={onUpdateBranch}
          />
        }
        headBranch={pr.headBranch}
        changedFiles={pr.changedFiles}
        changedFilesAriaLabel={t('changedFilesAria', { count: pr.changedFiles })}
        branchArrowAriaLabel={t('branchReceivesChangesFrom')}
        diffStat={
          <PullRequestChangeBreakdownStat
            additions={pr.additions}
            deletions={pr.deletions}
            breakdown={detail.changeBreakdown}
            labels={breakdownLabels}
            className="shrink-0 font-mono text-2xs"
          />
        }
      />
    );
  }

  return (
    <PullRequestDetailHeaderBody
      branchArrowAriaLabel={t('branchReceivesChangesFrom')}
      title={
        <PullRequestTitleEditor
          pullRequestKey={detail.prKey}
          title={pr.title}
          editable={detail.canEditTitle}
          busy={busy}
          editLabel={t('editTitle')}
          saveLabel={t('save')}
          savingLabel={t('saving')}
          cancelLabel={t('cancel')}
          errorTitle={t('titleSaveFailedTitle')}
          errorDescription={t('titleSaveFailedDescription')}
          onSave={onSaveTitle}
        />
      }
      author={
        <PullRequestActorLabel
          actor={pr.author}
          openProfileLabel={t('openProfile')}
          onOpenProfile={onOpenExternalUrl}
        />
      }
      updated={relativeUpdated ? `${t('updatedRelativePrefix')} ${relativeUpdated}` : null}
      checkout={
        <PullRequestCopyableCode
          value={`gh pr checkout ${pr.number}`}
          copyLabel={t('copyCheckoutCommand')}
          copiedLabel={t('checkoutCommandCopied')}
          copiedShortLabel={t('copied')}
          className="ml-auto font-mono"
          tooltipSide="bottom"
        />
      }
      base={
        <PullRequestBaseBranch
          baseBranch={pr.baseBranch}
          freshness={detail.baseFreshness}
          pending={busy}
          hidden={condensed}
          labels={baseBranchLabels}
          onUpdateBranch={onUpdateBranch}
        />
      }
      head={
        <PullRequestCopyableCode
          value={pr.headBranch}
          copyLabel={t('copyBranch')}
          copiedLabel={t('copied')}
          copiedShortLabel={t('copied')}
        />
      }
      files={t('filesCount', { count: pr.changedFiles })}
      diffStat={
        <PullRequestChangeBreakdownStat
          additions={pr.additions}
          deletions={pr.deletions}
          breakdown={detail.changeBreakdown}
          labels={breakdownLabels}
          className="shrink-0 font-mono text-xs"
        />
      }
    />
  );
});
