import { memo, useMemo, useSyncExternalStore } from 'react';
import {
  type DateInput,
  EMPTY_VALUE,
  formatFullDateTime,
  formatRelativeTime,
  toValidDate,
} from '../../format';
import { Tooltip } from '../tooltip/tooltip';

const LIVE_TICK_MS = 30_000;
const listeners = new Set<() => void>();
let currentTick = Date.now();
let timerId: ReturnType<typeof setInterval> | undefined;

function subscribeClock(listener: () => void): () => void {
  listeners.add(listener);
  if (timerId === undefined) {
    currentTick = Date.now();
    timerId = setInterval(() => {
      currentTick = Date.now();
      for (const notify of listeners) {
        notify();
      }
    }, LIVE_TICK_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timerId !== undefined) {
      clearInterval(timerId);
      timerId = undefined;
    }
  };
}

function subscribeIdle(): () => void {
  return () => {};
}

function getTick(): number {
  return currentTick;
}

export interface RelativeTimeProps {
  value: DateInput | null | undefined;
  now?: Date;
  live?: boolean;
}

export const RelativeTime = memo(function RelativeTime({
  value,
  now,
  live = false,
}: RelativeTimeProps) {
  const tick = useSyncExternalStore(
    live && !now ? subscribeClock : subscribeIdle,
    getTick,
    getTick,
  );
  const date = useMemo(() => toValidDate(value), [value]);
  const referenceNow = now ?? (live ? new Date(tick) : new Date());

  if (!date) {
    return (
      <span data-slot="relative-time" className="text-muted-foreground">
        {EMPTY_VALUE}
      </span>
    );
  }

  const relative = formatRelativeTime(date, { now: referenceNow });
  const full = formatFullDateTime(date);

  return (
    <Tooltip content={full}>
      <time
        data-slot="relative-time"
        dateTime={date.toISOString()}
        className="tabular-nums whitespace-nowrap"
      >
        {relative}
      </time>
    </Tooltip>
  );
});
