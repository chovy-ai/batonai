import { memo, type ReactNode } from 'react';
import { CircleAlert, CircleCheck, Info, TriangleAlert } from '../../icons';
import { cn } from '../../lib/cn';

const variants = {
  info: { icon: Info, style: 'ring-shadow-accent bg-info text-info-foreground' },
  success: {
    icon: CircleCheck,
    style: 'ring-shadow-success bg-success text-success-foreground',
  },
  warning: {
    icon: TriangleAlert,
    style: 'ring-shadow-warning bg-warning text-warning-foreground',
  },
  destructive: {
    icon: CircleAlert,
    style: 'ring-shadow-danger bg-destructive-muted text-destructive',
  },
};

interface AlertProps {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  variant?: keyof typeof variants;
  announce?: boolean;
}

export const Alert = memo(function Alert({
  title,
  children,
  action,
  variant = 'info',
  announce,
}: AlertProps) {
  const { icon: Icon, style } = variants[variant];

  return (
    <div
      data-slot="alert"
      className={cn('flex flex-wrap items-start gap-3 rounded-lg p-3 forced-colors:border', style)}
    >
      <Icon aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
      <div className="min-w-32 flex-1 wrap-anywhere" role={announce ? 'alert' : undefined}>
        <p className="text-body font-medium">{title}</p>
        {children && <div className="mt-1 text-body">{children}</div>}
      </div>
      {action && <div className="ml-auto">{action}</div>}
    </div>
  );
});
