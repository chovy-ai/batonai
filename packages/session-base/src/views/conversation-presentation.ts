export { formatTurnDuration, summarizeTurnWork } from '@batonai/ui/components';

import { conversationMessages } from './i18n';

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

/** Formats an ISO timestamp into compact localized timestamp ("今天 14:22", "昨天 09:10", "11-24 18:05"). */
export function formatMessageTimestamp(
  iso: string | undefined,
  nowMs = Date.now(),
): string | undefined {
  if (!iso) {
    return undefined;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return undefined;
  }
  const now = new Date(nowMs);
  const time = `${padTwo(date.getHours())}:${padTwo(date.getMinutes())}`;
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return conversationMessages.t('todayAt', { time });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();
  if (isYesterday) {
    return conversationMessages.t('yesterdayAt', { time });
  }
  if (date.getFullYear() === now.getFullYear()) {
    return `${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())} ${time}`;
  }
  return `${date.getFullYear()}-${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())} ${time}`;
}
