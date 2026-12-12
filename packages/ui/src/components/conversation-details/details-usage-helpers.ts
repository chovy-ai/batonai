import type { DetailsUsageSummary } from './conversation-details-types';
import type { DetailsUsageTone } from './details-usage-row';

export function formatCompactTokens(count: number): string {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1)}M`;
  }
  if (count >= 1000) {
    return `${(count / 1000).toFixed(count >= 100_000 ? 0 : 1)}k`;
  }
  return String(count);
}

export function formatResetCountdown(resetsAt: string): string | null {
  const targetMs = Date.parse(resetsAt);
  if (!Number.isFinite(targetMs)) {
    return null;
  }
  const diffMs = targetMs - Date.now();
  if (diffMs <= 0) {
    return null;
  }
  const totalMinutes = Math.max(1, Math.round(diffMs / 60_000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const duration =
    days > 0 ? `${days}d ${hours}h` : hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  const time = new Date(targetMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return `${duration} · ${time}`;
}

export function resolveContextTone(usedPercent: number | null): DetailsUsageTone {
  if (usedPercent === null) {
    return null;
  }
  if (usedPercent >= 90) {
    return 'error';
  }
  if (usedPercent >= 80) {
    return 'warning';
  }
  return null;
}

export function resolveLimitTone(remainingPercent: number): DetailsUsageTone {
  if (remainingPercent <= 10) {
    return 'error';
  }
  if (remainingPercent <= 20) {
    return 'warning';
  }
  return null;
}

export function deriveContextMetrics(usage: DetailsUsageSummary) {
  const limitTokens = usage.limitTokens && usage.limitTokens > 0 ? usage.limitTokens : null;
  const hasContext = usage.usedTokens > 0 || limitTokens !== null;
  const usedPercent =
    limitTokens !== null
      ? Math.max(0, Math.min(100, Math.round((usage.usedTokens / limitTokens) * 100)))
      : null;
  const usedCompact = formatCompactTokens(usage.usedTokens);
  const contextValue =
    limitTokens !== null ? `${usedCompact} / ${formatCompactTokens(limitTokens)}` : usedCompact;
  return { limitTokens, hasContext, usedPercent, usedCompact, contextValue };
}
