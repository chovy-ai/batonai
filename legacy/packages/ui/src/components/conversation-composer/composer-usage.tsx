import { memo, type ReactNode } from 'react';
import { formatCompactNumber, formatPercent } from '../../format';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Button } from '../button/button';
import { Popover } from '../popover/popover';
import { Progress } from '../progress/progress';
import { ComposerUsagePanel } from './composer-usage-panel';
import {
  buildQuotaWindows,
  type ComposerUsageProps,
  type ContextSummary,
  highestQuotaWindow,
  type QuotaWindowItem,
  ringToneForPercent,
  summarizeContext,
} from './composer-usage-utils';

function buildTriggerTooltip(
  label: string,
  context: ContextSummary,
  primaryWindow: QuotaWindowItem | undefined,
): ReactNode {
  if (context.usedPercent !== null) {
    const percent = formatPercent(context.usedPercent / 100);
    if (context.usedTokens !== undefined && context.limitTokens !== undefined) {
      return (
        <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
          <span>{uiMessages.t('composerUsageContextShort', { percent })}</span>
          <span aria-hidden="true" className="text-muted-foreground">
            ·
          </span>
          <span className="text-muted-foreground">
            {formatCompactNumber(context.usedTokens)} / {formatCompactNumber(context.limitTokens)}
          </span>
        </span>
      );
    }
    return uiMessages.t('composerUsageContextUsed', { percent });
  }
  if (primaryWindow?.usedPercent != null) {
    return uiMessages.t('composerUsageWindowSummary', {
      label: primaryWindow.label,
      percent: formatPercent(primaryWindow.usedPercent / 100),
    });
  }
  return label;
}

export const ComposerUsage = memo(function ComposerUsage(usage: ComposerUsageProps) {
  const t = useTranslator(uiMessages);
  const context = summarizeContext(usage);
  const details = 'contextPercent' in usage ? undefined : usage;
  const quotaWindows = buildQuotaWindows(usage);
  const hasAccountSection = Boolean(
    quotaWindows.length > 0 || details?.windows !== undefined || details?.onOpenChange,
  );
  const label = hasAccountSection ? t('composerUsageAndQuota') : t('composerContextUsage');
  const primaryWindow = highestQuotaWindow(quotaWindows);
  const ringUsedPercent = context.usedPercent ?? primaryWindow?.usedPercent ?? 0;

  return (
    <Popover
      label={label}
      side="top"
      align="end"
      padding="none"
      triggerTooltip={buildTriggerTooltip(label, context, primaryWindow)}
      onOpenChange={details?.onOpenChange}
      trigger={
        <Button
          size="icon-sm"
          shape="pill"
          variant="subtle"
          aria-label={label}
          data-slot="composer-usage-trigger"
        >
          <span aria-hidden="true" className="inline-flex [&>span>svg]:size-4.5!">
            <Progress
              label={label}
              value={ringUsedPercent}
              variant="icon-ring"
              tone={ringToneForPercent(ringUsedPercent)}
            />
          </span>
        </Button>
      }
    >
      <ComposerUsagePanel
        label={label}
        context={context}
        details={details}
        quotaWindows={quotaWindows}
        hasAccountSection={hasAccountSection}
      />
    </Popover>
  );
});
