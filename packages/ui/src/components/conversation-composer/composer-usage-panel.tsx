import { memo, type ReactNode } from 'react';
import { EMPTY_VALUE, formatNumber } from '../../format';
import { RefreshCw } from '../../icons';
import { Button } from '../button/button';
import { Progress } from '../progress/progress';
import { Spinner } from '../spinner/spinner';
import {
  barToneForPercent,
  type ContextSummary,
  formatRemaining,
  formatUsed,
  type QuotaWindowItem,
  resetTimeFormatter,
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
    return (
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 font-mono text-micro text-muted-foreground tabular-nums">
        <span>
          {formatNumber(context.usedTokens)} / {formatNumber(context.limitTokens)} tokens
        </span>
        <span>剩余 {formatNumber(context.remainingTokens)}</span>
      </div>
    );
  }
  if (context.usedTokens !== undefined) {
    return (
      <p className="font-mono text-micro text-muted-foreground tabular-nums">
        {formatNumber(context.usedTokens)} tokens · 上限未提供
      </p>
    );
  }
  if (context.usedPercent === null) {
    return <p className="text-caption text-muted-foreground">新对话尚未产生上下文用量</p>;
  }
  return null;
}

function renderQuotaWindow(window: QuotaWindowItem): ReactNode {
  return (
    <div className="grid gap-1.5" key={window.id}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="text-label text-foreground">{window.label}</span>
        <span className="font-mono text-caption font-medium text-foreground tabular-nums">
          {formatUsed(window.usedPercent)}
        </span>
      </div>
      {window.usedPercent !== null && (
        <Progress
          label={`${window.label} 已用`}
          value={window.usedPercent}
          variant="bar-only"
          tone={barToneForPercent(window.usedPercent)}
        />
      )}
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 font-mono text-micro text-muted-foreground tabular-nums">
        <span>
          {window.resetAt ? (
            <>
              <time dateTime={window.resetAt.toISOString()}>
                {resetTimeFormatter.format(window.resetAt)}
              </time>{' '}
              重置
            </>
          ) : window.showMissingReset ? (
            `重置时间 ${EMPTY_VALUE}`
          ) : (
            ''
          )}
        </span>
        <span>{formatRemaining(window.remainingPercent)}</span>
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
  const emptyAccountCopy = details?.loading
    ? '正在读取账户额度…'
    : details?.accountUnavailable
      ? '暂时无法读取账户额度'
      : '暂无账户额度数据';

  return (
    <div
      data-slot="composer-usage-panel"
      className="w-72 max-w-(--radix-popover-content-available-width)"
    >
      <header className="flex h-8.5 items-center justify-between gap-2 border-b border-divider px-3">
        <span className="text-caption font-medium text-foreground">{label}</span>
        {details?.onRefresh && (
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label="刷新用量"
            onClick={details.onRefresh}
            disabled={details.loading}
          >
            {details.loading ? (
              <Spinner size="sm" aria-label="正在读取用量" />
            ) : (
              <RefreshCw aria-hidden="true" />
            )}
          </Button>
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
            <p className="text-caption text-muted-foreground">显示上次成功读取的数据</p>
          )}
        </div>
      )}

      <section className="grid gap-2 p-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-label font-medium text-foreground">当前会话上下文</span>
          <span className="font-mono text-caption font-medium text-foreground tabular-nums">
            {formatUsed(context.usedPercent)}
          </span>
        </div>
        {context.usedPercent !== null && (
          <Progress
            label="当前会话上下文已用"
            value={context.usedPercent}
            variant="bar-only"
            tone={barToneForPercent(context.usedPercent)}
          />
        )}
        {renderContextDetail(context)}
        {details?.compact && (
          <div className="grid pt-0.5">
            <Button
              size="xs"
              variant="secondary"
              disabled={details.compact.disabled}
              onClick={details.compact.onActivate}
            >
              压缩上下文
            </Button>
          </div>
        )}
      </section>

      {hasAccountSection && (
        <section className="grid gap-2.5 border-t border-divider p-3">
          <p className="text-micro font-medium text-muted-foreground">账户额度</p>
          {quotaWindows.length > 0 ? (
            quotaWindows.map(renderQuotaWindow)
          ) : (
            <p className="text-caption text-muted-foreground">{emptyAccountCopy}</p>
          )}
        </section>
      )}
    </div>
  );
});
