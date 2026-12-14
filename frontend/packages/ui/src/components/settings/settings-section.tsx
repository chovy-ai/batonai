import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface SettingsSectionProps {
  readonly title: string;
  readonly description?: string;
  readonly action?: ReactNode;
  readonly variant?: 'grouped' | 'plain';
  readonly hideTitle?: boolean;
  readonly children: ReactNode;
  readonly className?: string;
}

export const SettingsSection = memo(function SettingsSection({
  title,
  description,
  action,
  variant = 'grouped',
  hideTitle = false,
  children,
  className,
}: SettingsSectionProps) {
  return (
    <section data-slot="settings-section" className={cn('space-y-2.5', className)}>
      {hideTitle ? (
        <h2 className="sr-only">{title}</h2>
      ) : (
        <div className="flex min-h-7 items-center justify-between gap-3 px-3 sm:px-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground">{title}</h2>
            {description ? (
              <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      )}
      <div
        data-slot="settings-group"
        className={cn(
          variant === 'grouped'
            ? 'rounded-xl border border-border/60 bg-card/40 shadow-xs/5 divide-y divide-border/50'
            : 'space-y-2',
        )}
      >
        {children}
      </div>
    </section>
  );
});
