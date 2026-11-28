import type { Locale } from '@batonai/ui';
import type { AgentMessageKey } from '../i18n';

export const memoryCategoryKeys: Readonly<Record<string, AgentMessageKey>> = {
  feedback: 'memoryFeedback',
  project: 'memoryProject',
  reference: 'memoryReference',
};

export function memoryBytesLabel(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

export function memoryRelativeDate(value: string, locale: Locale, now = Date.now()): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    return '—';
  }
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  const days = Math.round((today.getTime() - day.getTime()) / 86_400_000);
  if (days > 3) {
    return new Intl.DateTimeFormat(locale, { month: 'numeric', day: 'numeric' }).format(date);
  }
  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
    .formatToParts(-Math.max(0, days), 'day')
    .map((part) => (part.type === 'integer' && locale === 'zh-CN' ? `${part.value} ` : part.value))
    .join('');
}
