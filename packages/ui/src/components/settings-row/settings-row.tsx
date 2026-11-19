import { memo, type ReactNode } from 'react';
import { Label } from '../label/label';

export interface SettingsRowProps {
  label: string;
  description?: string;
  htmlFor?: string;
  error?: string;
  children: ReactNode;
}

export const SettingsRow = memo(function SettingsRow({
  label,
  description,
  htmlFor,
  error,
  children,
}: SettingsRowProps) {
  return (
    <div data-slot="settings-row" className="grid gap-1.5 px-4 py-3.5">
      <div className="flex flex-col gap-3 @min-[30rem]:flex-row @min-[30rem]:items-center @min-[30rem]:justify-between">
        <div className="grid min-w-0 gap-0.5">
          {htmlFor ? (
            <Label htmlFor={htmlFor}>{label}</Label>
          ) : (
            <p className="text-label font-medium text-foreground">{label}</p>
          )}
          {description && <p className="text-caption text-muted-foreground">{description}</p>}
        </div>
        <div className="flex min-w-0 max-w-full items-center gap-2 @min-[30rem]:shrink-0">
          {children}
        </div>
      </div>
      {error && (
        <p role="alert" className="text-caption text-destructive">
          {error}
        </p>
      )}
    </div>
  );
});
