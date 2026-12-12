import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { X } from '../../icons';
import { Button } from '../button/button';
import { Stepper } from '../stepper/stepper';

export interface FlowShellProps {
  title: string;
  steps: readonly string[];
  current: number;
  onClose?: () => void;
  actions: ReactNode;
  children: ReactNode;
}

export const FlowShell = memo(function FlowShell({
  title,
  steps,
  current,
  onClose,
  actions,
  children,
}: FlowShellProps) {
  const t = useTranslator(uiMessages);

  return (
    <div data-slot="flow-shell" className="flex h-full min-h-0 flex-col bg-card">
      <header className="flex min-h-(--baton-page-header-height) shrink-0 flex-wrap items-center gap-3 ring-shadow-divider-bottom px-(--baton-page-padding-x) py-1">
        {onClose && (
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label={t('close')}>
            <X aria-hidden="true" />
          </Button>
        )}
        <h1 className="text-body font-medium">{title}</h1>
        <span aria-hidden="true" className="h-4 w-px bg-border" />
        <Stepper steps={steps} current={current} />
      </header>
      <div className="baton-scrollbar min-h-0 flex-1 overflow-auto overscroll-contain">
        <div className="mx-auto w-full max-w-3xl px-(--baton-page-padding-x) py-8">{children}</div>
      </div>
      <footer className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 ring-shadow-divider-top bg-sidebar px-(--baton-page-padding-x) py-2">
        <span className="text-caption text-muted-foreground">
          {t('flowStepProgress', { current: current + 1, total: steps.length })}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>
      </footer>
    </div>
  );
});
