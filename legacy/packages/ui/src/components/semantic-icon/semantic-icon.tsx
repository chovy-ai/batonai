import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface SemanticIconProps {
  children: ReactNode;
  size?: 'default' | 'compact';
  tone?: 'accent' | 'mcp' | 'neutral';
}

const tones = {
  accent: 'bg-accent-surface text-accent',
  mcp: 'bg-mcp text-mcp-foreground',
  neutral: 'bg-raised text-muted-foreground',
};

export const SemanticIcon = memo(function SemanticIcon({
  children,
  size = 'default',
  tone = 'accent',
}: SemanticIconProps) {
  return (
    <span
      aria-hidden="true"
      data-slot="semantic-icon"
      className={cn(
        'inline-flex shrink-0 items-center justify-center',
        tones[tone],
        size === 'compact'
          ? 'size-6.5 -translate-y-[0.5px] rounded-(--baton-radius-tonal-control) [&>svg]:size-3.5 [&>img]:size-3.5'
          : 'size-9 rounded-lg ring-shadow [&>svg]:size-4 [&>img]:size-4',
      )}
    >
      {children}
    </span>
  );
});
