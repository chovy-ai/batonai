import type { Locale } from '@batonai/bedrock/i18n';
import { memo, type ReactNode } from 'react';
import { EMPTY_VALUE, formatCompactNumber, formatNumber } from '../../format';
import { uiMessages } from '../../i18n/ui-messages';
import { useLocale, useTranslator } from '../../i18n/use-i18n';
import { RefreshCw } from '../../icons';
import { Button } from '../button/button';
import { Progress } from '../progress/progress';
import { Spinner } from '../spinner/spinner';
import {
  barToneForPercent,
  type ContextSummary,
  formatRemaining,
  formatResetTime,
  formatUsed,
  type QuotaWindowItem,
} from './composer-usage-utils';
import type { ComposerUsageDetails } from './conversation-composer-types';

interface ComposerUsagePanelProps {
  label: string;
  context: ContextSummary;
  details: ComposerUsageDetails | undefined;
  quotaWindows: readonly QuotaWindowItem[];
  hasAccountSection: boolean;
}

function renderContextDetail(context: ContextSummary): ReactNode {
  if (context.usedTokens !== undefined && context.limitTokens !== undefined) {
    const remaining = formatCompactNumber(context.remainingTokens).replace(/k$/, 'K');
    return (
      <div className="flex items-center justify-between gap-x-2 -translate-y-px font-mono text-interaction/3.25 text-muted-foreground tabular-nums">
        <span className="truncate">{`${formatCompactNumber(context.usedTokens).replace(/k$/, 'K')} / ${formatCompactNumber(context.limitTokens).replace(/k$/, 'K')} tokens`}</span>
        <span className="shrink-0">
          {uiMessages.t('composerUsageRemainingTokens', { count: remaining })}
        </span>
      </div>
    );
  }
  if (context.usedTokens !== undefined) {
    return (
      <p className="font-mono text-micro text-muted-foreground tabular-nums">
        {uiMessages.t('composerUsageTokensNoLimit', { count: formatNumber(context.usedTokens) })}
      </p>
    );
  }
  return context.usedPercent === null ? (
    <p className="text-caption text-muted-foreground">
      {uiMessages.t('composerUsageEmptyContext')}
    </p>
  ) : null;
}

function renderQuotaWindow(window: QuotaWindowItem, locale: Locale): ReactNode {
  const resetNode = window.resetAt && (
    <time dateTime={window.resetAt.toISOString()}>{formatResetTime(window.resetAt, locale)}</time>
  );
  const resetWord = uiMessages.t('composerUsageResetWord');
  const resetLabel = resetNode ? (
    locale.startsWith('en') ? (
      <>
        {resetWord} {resetNode}
      </>
    ) : (
      <>
        {resetNode} {resetWord}
      </>
    )
  ) : window.showMissingReset ? (
    uiMessages.t('composerUsageResetMissing', { value: EMPTY_VALUE })
  ) : (
    ''
  );
  return (
    <div className="grid gap-1" key={window.id}>
      <div className="flex h-4 flex-wrap items-center justify-between gap-x-2 leading-tight">
        <span className="-translate-y-[0.5px] text-caption leading-tight text-foreground">
          {window.label}
        </span>
        <span className="translate-y-px font-mono text-micro leading-3 font-medium text-foreground tabular-nums">
          {formatUsed(window.usedPercent)}
        </span>
      </div>
      {window.usedPercent !== null && (
        <Progress
          label={uiMessages.t('composerUsageWindowUsed', { label: window.label })}
          value={window.usedPercent}
          variant="bar-only"
          tone={barToneForPercent(window.usedPercent)}
        />
      )}
      <div className="flex items-center justify-between gap-x-2 -translate-y-px font-mono text-[10px]/3 text-muted-foreground tabular-nums">
        <span className="truncate">{resetLabel}</span>
        <span className="shrink-0">{formatRemaining(window.remainingPercent)}</span>
      </div>
    </div>
  );
}

export const ComposerUsagePanel = memo(function ComposerUsagePanel({
  label,
  context,
  details,
  quotaWindows,
  hasAccountSection,
}: ComposerUsagePanelProps) {
  const locale = useLocale();
  const t = useTranslator(uiMessages);
  const emptyAccountCopy = details?.loading
    ? t('composerUsageLoadingAccount')
    : details?.accountUnavailable
      ? t('composerUsageAccountUnavailable')
      : t('composerUsageNoAccountData');

  return (
    <div
      data-slot="composer-usage-panel"
      className="w-(--baton-width-permission-menu) max-w-(--radix-popover-content-available-width) [&_[role=progressbar]]:bg-quota-bar-track"
    >
      <header className="flex h-8.5 items-center justify-between gap-2 border-b border-divider px-3">
        <span className="translate-y-[0.5px] text-compact-label font-medium text-muted-foreground">
          {label}
        </span>
        {details?.onRefresh && (
          <Button
            size="icon-xs"
            variant="subtle"
            aria-label={t('composerUsageRefresh')}
            onClick={details.onRefresh}
            disabled={details.loading}
          >
            {details.loading ? (
              <Spinner size="sm" aria-label={t('composerUsageLoading')} />
            ) : (
              <RefreshCw aria-hidden="true" />
            )}
          </Button>
        )}
      </header>

      {(details?.error || details?.stale) && (
        <div className="grid gap-1 px-3 pt-2">
          {details.error && (
            <p role="alert" className="text-caption text-destructive">
              {details.error}
            </p>
          )}
          {details.stale && (
            <p className="text-caption text-muted-foreground">{t('composerUsageStaleNotice')}</p>
          )}
        </div>
      )}

      <section className="grid gap-1.25 px-3 pt-2 pb-3">
        <div className="flex h-4 items-center justify-between gap-x-2 leading-tight">
          <span className="-translate-y-[0.5px] text-caption leading-tight font-medium text-foreground">
            {t('composerUsageCurrentContext')}
          </span>
          <span className="font-mono text-compact-label leading-3.5 font-medium text-foreground tabular-nums">
            {formatUsed(context.usedPercent)}
          </span>
        </div>
        {context.usedPercent !== null && (
          <Progress
            label={t('composerUsageCurrentContextUsed')}
            value={context.usedPercent}
            variant="bar-only"
            tone={barToneForPercent(context.usedPercent)}
          />
        )}
        {renderContextDetail(context)}
        {details?.compact && (
          <div className="grid pt-0.75 [&>button]:h-6.5 [&>button]:text-compact-label [&>button]:leading-3 [&>button]:ring-shadow-divider [&>button]:forced-colors:border [&>button]:forced-colors:border-border">
            <Button
              size="xs"
              variant="secondary"
              disabled={details.compact.disabled}
              onClick={details.compact.onActivate}
            >
              {t('composerUsageCompactContext')}
            </Button>
          </div>
        )}
      </section>

      {hasAccountSection && (
        <section className="grid gap-2 border-t border-divider px-3 pt-1.75 pb-4.25">
          <p className="-mb-1.25 -translate-y-px text-interaction/3.5 font-medium text-muted-foreground">
            {t('composerUsageAccountQuota')}
          </p>
          {quotaWindows.length > 0 ? (
            quotaWindows.map((window) => renderQuotaWindow(window, locale))
          ) : (
            <p className="text-caption text-muted-foreground">{emptyAccountCopy}</p>
          )}
        </section>
      )}
    </div>
  );
});
