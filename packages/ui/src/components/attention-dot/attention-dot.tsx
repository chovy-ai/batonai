import { memo } from 'react';
import { cn } from '../../lib/cn';

const TONE_CLASS = {
  warning: 'bg-warning-foreground',
  accent: 'bg-accent',
  success: 'bg-success-foreground',
} as const;

export interface AttentionDotProps {
  readonly tone?: keyof typeof TONE_CLASS;
  readonly size?: 'default' | 'task';
  readonly pulse?: boolean;
}

/** The containing control describes why it needs attention. */
export const AttentionDot = memo(function AttentionDot({
  tone = 'warning',
  size = 'default',
  pulse = false,
}: AttentionDotProps) {
  return (
    <span
      aria-hidden="true"
      data-slot="attention-dot"
      data-tone={tone}
      className={cn(
        'inline-block shrink-0 rounded-full',
        size === 'task' ? 'size-(--baton-task-run-dot-size)' : 'size-1.5',
        TONE_CLASS[tone],
        pulse &&
          'motion-safe:animate-[baton-ambient_var(--baton-duration-ambient)_ease-in-out_infinite]',
      )}
    />
  );
});
