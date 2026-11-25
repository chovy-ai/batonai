import { memo } from 'react';
import { EMPTY_VALUE, formatNumber, formatPercent, toValidDate } from '../../format';
import { Button } from '../button/button';
import { Popover } from '../popover/popover';
import { Progress } from '../progress/progress';
import { Spinner } from '../spinner/spinner';
import type { ConversationComposerProps } from './conversation-composer-types';

type ComposerUsageProps = NonNullable<ConversationComposerProps['usage']>;

const resetTimeFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: 'long',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function normalizePercent(value: number | undefined): number | null {
  if (value === undefined || !Number.isFinite(value)) {
    return null;
  }
  return Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;
}

function contextAvailability(usage: ComposerUsageProps) {
  if ('contextPercent' in usage) {
    return { percent: normalizePercent(100 - usage.contextPercent) };
  }
  const { usedTokens, limitTokens } = usage.context ?? {};
  if (usedTokens === undefined || !Number.isSafeInteger(usedTokens) || usedTokens < 0) {
    return { percent: null };
  }
  if (limitTokens === undefined || !Number.isSafeInteger(limitTokens) || limitTokens <= 0) {
    return { percent: null, tokens: `${formatNumber(usedTokens)} tokens · 上限未提供` };
  }
  const remaining = Math.max(0, limitTokens - usedTokens);
  return {
    percent: normalizePercent((remaining / limitTokens) * 100),
    tokens: `${formatNumber(remaining)} / ${formatNumber(limitTokens)} tokens 可用`,
  };
}

function formatRemaining(percent: number | null): string {
  return percent === null ? EMPTY_VALUE : `剩余 ${formatPercent(percent / 100)}`;
}

export const ComposerUsage = memo(function ComposerUsage(usage: ComposerUsageProps) {
  const context = contextAvailability(usage);
  const details = 'contextPercent' in usage ? undefined : usage;
  const quota =
    'contextPercent' in usage
      ? { remainingPercent: usage.remainingPercent, resetAt: undefined }
      : usage.weeklyQuota;
  const hasWeeklyQuota = quota?.remainingPercent !== undefined;
  const weeklyPercent = normalizePercent(quota?.remainingPercent);
  const resetAt = toValidDate(quota?.resetAt);
  const label = details?.onOpenChange ? '用量' : hasWeeklyQuota ? '额度' : '上下文用量';

  return (
    <Popover
      label={label}
      side="top"
      align="center"
      showTriggerTooltip
      onOpenChange={details?.onOpenChange}
      trigger={
        <Button size="icon-sm" variant="subtle" aria-label={label}>
          <span aria-hidden="true" className="inline-flex">
            <Progress
              label={label}
              value={weeklyPercent ?? context.percent ?? 0}
              variant="icon-ring"
            />
          </span>
        </Button>
      }
    >
      <div className="grid w-64 max-w-full gap-3">
        {details?.onRefresh && (
          <div className="flex min-w-0 items-center justify-between gap-2">
            {details.loading ? <Spinner size="sm" aria-label="正在读取用量" /> : <span />}
            <Button
              size="xs"
              variant="ghost"
              onClick={details.onRefresh}
              disabled={details.loading}
            >
              刷新用量
            </Button>
          </div>
        )}
        {details?.error && (
          <p role="alert" className="text-caption text-destructive">
            {details.error}
          </p>
        )}
        {details?.stale && (
          <p className="text-caption text-muted-foreground">显示上次成功读取的数据</p>
        )}
        <div className="grid gap-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-label">
            <span>当前会话上下文</span>
            <span className="font-medium tabular-nums">{formatRemaining(context.percent)}</span>
          </div>
          {context.tokens && (
            <p className="text-caption text-muted-foreground tabular-nums">{context.tokens}</p>
          )}
          {context.percent !== null && (
            <Progress label="当前会话上下文剩余" value={context.percent} variant="bar-only" />
          )}
        </div>
        {hasWeeklyQuota && (
          <div className="grid gap-1.5 border-t border-border pt-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-label">
              <span>周额度</span>
              <span className="font-medium tabular-nums">{formatRemaining(weeklyPercent)}</span>
            </div>
            {weeklyPercent !== null && (
              <Progress label="周额度剩余" value={weeklyPercent} variant="bar-only" />
            )}
            <p className="text-caption text-muted-foreground tabular-nums">
              重置时间{' '}
              {resetAt ? (
                <time dateTime={resetAt.toISOString()}>{resetTimeFormatter.format(resetAt)}</time>
              ) : (
                EMPTY_VALUE
              )}
            </p>
          </div>
        )}
        {details?.windows && (
          <div className="grid gap-2 border-t border-border pt-3">
            <p className="text-label font-medium">账户剩余额度</p>
            {!details.windows.length && !details.loading && (
              <p className="text-caption text-muted-foreground">
                {details.accountUnavailable ? '暂时无法读取账户额度' : '暂无账户额度数据'}
              </p>
            )}
            {details.windows.map((window) => {
              const remaining = normalizePercent(100 - window.usedPercent);
              const reset = toValidDate(window.resetsAt);
              return (
                <div className="grid gap-1" key={window.id}>
                  <div className="flex flex-wrap justify-between gap-x-2 text-label">
                    <span>{window.label}</span>
                    <span>{formatRemaining(remaining)}</span>
                  </div>
                  {remaining !== null && (
                    <Progress
                      label={`${window.label} 剩余额度`}
                      value={remaining}
                      variant="bar-only"
                    />
                  )}
                  {reset && (
                    <time
                      className="text-caption text-muted-foreground"
                      dateTime={reset.toISOString()}
                    >
                      {resetTimeFormatter.format(reset)} 重置
                    </time>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {details?.compact && (
          <Button
            size="xs"
            variant="outline"
            disabled={details.compact.disabled}
            onClick={details.compact.onActivate}
          >
            压缩上下文
          </Button>
        )}
      </div>
    </Popover>
  );
});
