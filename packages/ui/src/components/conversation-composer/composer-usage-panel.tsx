import type { Locale } from '@batonai/bedrock/i18n';
import { memo, type ReactNode } from 'react';
import { EMPTY_VALUE, formatCompactNumber, formatNumber } from '../../format';
import { uiMessages } from '../../i18n/ui-messages';
import { useLocale, useTranslator } from '../../i18n/use-i18n';
import { Layers, RefreshCw } from '../../icons';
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

const formatK = (value: number | undefined) => formatCompactNumber(value).replace(/k$/, 'K');

function renderMeter(
  key: string,
  title: string,
  pct: number | null,
  bar: string,
  detail: ReactNode,
) {
  return (
    <div key={key} className="grid gap-1.25">
      <div className="flex h-4 items-center justify-between gap-x-2 leading-tight">
        <span className="truncate text-caption leading-tight font-medium text-foreground">
          {title}
        </span>
        <span className="shrink-0 font-mono text-compact-label leading-3.5 font-medium text-foreground tabular-nums">
          {formatUsed(pct)}
        </span>
      </div>
      {pct !== null && (
        <Progress label={bar} value={pct} variant="bar-only" tone={barToneForPercent(pct)} />
      )}
      {detail}
    </div>
  );
}

const renderMetaRow = (left: ReactNode, right: ReactNode) => (
  <div className="flex items-center justify-between gap-x-2 font-mono text-micro leading-3.5 text-muted-foreground tabular-nums">
    <span className="truncate">{left}</span>
    <span className="shrink-0">{right}</span>
  </div>
);

function renderContextDetail(context: ContextSummary): ReactNode {
  if (context.usedTokens !== undefined && context.limitTokens !== undefined) {
    return renderMetaRow(
      `${formatK(context.usedTokens)} / ${formatK(context.limitTokens)} tokens`,
      uiMessages.t('composerUsageRemainingTokens', { count: formatK(context.remainingTokens) }),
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
  const word = uiMessages.t('composerUsageResetWord');
  const resetLabel = resetNode
    ? locale.startsWith('en')
      ? [word, ' ', resetNode]
      : [resetNode, ' ', word]
    : window.showMissingReset
      ? uiMessages.t('composerUsageResetMissing', { value: EMPTY_VALUE })
      : '';
  return renderMeter(
    window.id,
    window.label,
    window.usedPercent,
    uiMessages.t('composerUsageWindowUsed', { label: window.label }),
    renderMetaRow(resetLabel, formatRemaining(window.remainingPercent)),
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
      <header className="flex h-9 items-center justify-between gap-2 ring-shadow-divider-bottom px-3">
        <span className="truncate text-compact-label font-medium text-muted-foreground">
          {label}
        </span>
        {(details?.compact || details?.onRefresh) && (
          <div className="-mr-1 flex shrink-0 items-center gap-1">
            {details.compact && (
              <Button
                size="compact"
                variant="secondary"
                aria-label={t('composerUsageCompactContext')}
                disabled={details.compact.disabled}
                onClick={details.compact.onActivate}
              >
                <Layers aria-hidden="true" />
                {t('composerUsageCompactShort')}
              </Button>
            )}
            {details.onRefresh && (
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
          </div>
        )}
      </header>

      {(details?.error || details?.stale) && (
        <div className="grid gap-1 px-3 pt-2.5">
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

      <section className="grid gap-3.5 px-3 py-3">
        {renderMeter(
          'context',
          t('composerUsageCurrentContext'),
          context.usedPercent,
          t('composerUsageCurrentContextUsed'),
          renderContextDetail(context),
        )}
        {hasAccountSection &&
          (quotaWindows.length > 0 ? (
            quotaWindows.map((window) => renderQuotaWindow(window, locale))
          ) : (
            <p className="ring-shadow-divider-top pt-2.5 text-caption text-muted-foreground">
              {emptyAccountCopy}
            </p>
          ))}
      </section>
    </div>
  );
});
