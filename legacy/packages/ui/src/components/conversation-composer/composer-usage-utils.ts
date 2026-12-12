import { i18n } from '@batonai/bedrock/i18n';
import { EMPTY_VALUE, formatDuration, formatPercent, toValidDate } from '../../format';
import { uiMessages } from '../../i18n/ui-messages';
import type { ConversationComposerProps } from './conversation-composer-types';

export type ComposerUsageProps = NonNullable<ConversationComposerProps['usage']>;

export interface ContextSummary {
  usedPercent: number | null;
  remainingPercent: number | null;
  usedTokens?: number;
  limitTokens?: number;
  remainingTokens?: number;
}

export interface QuotaWindowItem {
  id: string;
  label: string;
  usedPercent: number | null;
  remainingPercent: number | null;
  resetAt: Date | null;
  showMissingReset?: boolean;
}

const resetTimeFormatters = new Map<string, Intl.DateTimeFormat>();

export function formatResetTime(date: Date, locale = i18n.getLocale(), now = Date.now()): string {
  const remaining = date.getTime() - now;
  if (remaining > 0 && remaining < 86_400_000) {
    return uiMessages.t('composerUsageResetIn', {
      duration: formatDuration(Math.ceil(remaining / 60_000) * 60_000),
    });
  }
  const withinWeek = remaining > 0 && remaining < 7 * 86_400_000;
  const key = `${locale}:${withinWeek}`;
  let formatter = resetTimeFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {
      ...(withinWeek
        ? { weekday: 'short' as const }
        : { month: 'short' as const, day: 'numeric' as const }),
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    resetTimeFormatters.set(key, formatter);
  }
  return formatter.format(date).replace(', ', ' ');
}

export function normalizePercent(value: number | undefined): number | null {
  if (value === undefined || !Number.isFinite(value)) {
    return null;
  }
  return Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;
}

export function ringToneForPercent(usedPercent: number): 'neutral' | 'warning' | 'danger' {
  if (usedPercent >= 90) {
    return 'danger';
  }
  if (usedPercent >= 75) {
    return 'warning';
  }
  return 'neutral';
}

export function barToneForPercent(usedPercent: number): 'accent' | 'warning' | 'danger' {
  if (usedPercent >= 90) {
    return 'danger';
  }
  if (usedPercent >= 75) {
    return 'warning';
  }
  return 'accent';
}

export function formatUsed(percent: number | null): string {
  return percent === null
    ? EMPTY_VALUE
    : uiMessages.t('composerUsageUsedPercent', { percent: formatPercent(percent / 100) });
}

export function formatRemaining(percent: number | null): string {
  return percent === null
    ? EMPTY_VALUE
    : uiMessages.t('composerUsageRemainingPercent', { percent: formatPercent(percent / 100) });
}

export function summarizeContext(usage: ComposerUsageProps): ContextSummary {
  if ('contextPercent' in usage) {
    const usedPercent = normalizePercent(usage.contextPercent);
    return {
      usedPercent,
      remainingPercent: usedPercent === null ? null : normalizePercent(100 - usedPercent),
    };
  }
  const { usedTokens, limitTokens } = usage.context ?? {};
  if (usedTokens === undefined || !Number.isSafeInteger(usedTokens) || usedTokens < 0) {
    return { usedPercent: null, remainingPercent: null };
  }
  if (limitTokens === undefined || !Number.isSafeInteger(limitTokens) || limitTokens <= 0) {
    return { usedPercent: null, remainingPercent: null, usedTokens };
  }
  const remainingTokens = Math.max(0, limitTokens - usedTokens);
  return {
    usedPercent: normalizePercent((usedTokens / limitTokens) * 100),
    remainingPercent: normalizePercent((remainingTokens / limitTokens) * 100),
    usedTokens,
    limitTokens,
    remainingTokens,
  };
}

export function buildQuotaWindows(usage: ComposerUsageProps): QuotaWindowItem[] {
  const items: QuotaWindowItem[] = [];

  if (!('contextPercent' in usage) && usage.windows) {
    for (const window of usage.windows) {
      const usedPercent = normalizePercent(window.usedPercent);
      items.push({
        id: window.id,
        label: window.label,
        usedPercent,
        remainingPercent: usedPercent === null ? null : normalizePercent(100 - usedPercent),
        resetAt: toValidDate(window.resetsAt),
      });
    }
  }

  const weekly =
    'contextPercent' in usage
      ? usage.remainingPercent !== undefined
        ? { remainingPercent: usage.remainingPercent, resetAt: undefined }
        : undefined
      : usage.weeklyQuota;

  if (weekly?.remainingPercent !== undefined) {
    const remainingPercent = normalizePercent(weekly.remainingPercent);
    items.push({
      id: 'weekly-quota',
      label: uiMessages.t('composerUsageWeeklyQuota'),
      usedPercent: remainingPercent === null ? null : normalizePercent(100 - remainingPercent),
      remainingPercent,
      resetAt: toValidDate(weekly.resetAt),
      showMissingReset: true,
    });
  }

  return items;
}

export function highestQuotaWindow(
  windows: readonly QuotaWindowItem[],
): QuotaWindowItem | undefined {
  return windows.reduce<QuotaWindowItem | undefined>((highest, candidate) => {
    if (candidate.usedPercent === null) {
      return highest;
    }
    if (!highest || highest.usedPercent === null || candidate.usedPercent > highest.usedPercent) {
      return candidate;
    }
    return highest;
  }, undefined);
}
