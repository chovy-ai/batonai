import { memo } from 'react';
import { cn } from '../../lib/cn';

const TONE_CLASS = {
  warning: 'bg-warning-foreground',
  accent: 'bg-accent',
  success: 'bg-success-foreground',
} as const;

export interface AttentionDotProps {
  readonly tone?: keyof typeof TONE_CLASS;
}

/** The containing control describes why it needs attention. */
export const AttentionDot = memo(function AttentionDot({ tone = 'warning' }: AttentionDotProps) {
  return (
    <span
      aria-hidden="true"
      data-slot="attention-dot"
      data-tone={tone}
      className={cn('inline-block size-1.5 shrink-0 rounded-full', TONE_CLASS[tone])}
    />
  );
});
