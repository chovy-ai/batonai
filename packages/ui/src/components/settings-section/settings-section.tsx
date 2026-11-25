import { memo, type ReactNode, useId } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { CircleAlert, CircleCheck } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Spinner } from '../spinner/spinner';

export type SettingsSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface SettingsSectionProps {
  title: string;
  description?: string;
  headingSize?: 'default' | 'compact';
  saveStatus?: SettingsSaveStatus;
  /** Optional custom status text override (defaults: '保存中…' / '已保存' / '保存失败'). */
  saveMessage?: string;
  /** Optional retry callback displayed when saveStatus === 'error'. */
  onRetry?: () => void;
  /** Optional header-right action (e.g. "+ 邀请成员"). */
  action?: ReactNode;
  children: ReactNode;
}

export const SettingsSection = memo(function SettingsSection({
  title,
  description,
  headingSize = 'default',
  saveStatus = 'idle',
  saveMessage,
  onRetry,
  action,
  children,
}: SettingsSectionProps) {
  const t = useTranslator(uiMessages);
  const headingId = useId();

  return (
    <section
      data-slot="settings-section"
      aria-labelledby={headingId}
      className="grid min-w-0 gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid min-w-0 gap-0.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              id={headingId}
              className={cn(
                'font-semibold text-foreground',
                headingSize === 'compact' ? 'text-body' : 'text-section',
              )}
            >
              {title}
            </h2>
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-1.5 text-caption"
            >
              {saveStatus === 'saving' && (
                <span
                  data-slot="settings-save-status"
                  data-status="saving"
                  className="flex items-center gap-1.5"
                >
                  <Spinner size="sm" />
                  <span className="text-muted-foreground">{saveMessage ?? t('saving')}</span>
                </span>
              )}
              {saveStatus === 'saved' && (
                <span
                  data-slot="settings-save-status"
                  data-status="saved"
                  className="flex items-center gap-1.5"
                >
                  <CircleCheck
                    size={14}
                    aria-hidden="true"
                    className="shrink-0 text-success-foreground"
                  />
                  <span className="text-success-foreground">{saveMessage ?? t('saved')}</span>
                </span>
              )}
              {saveStatus === 'error' && (
                <span
                  data-slot="settings-save-status"
                  data-status="error"
                  role="alert"
                  className="flex items-center gap-1.5"
                >
                  <CircleAlert size={14} aria-hidden="true" className="shrink-0 text-destructive" />
                  <span className="text-destructive">{saveMessage ?? t('saveFailed')}</span>
                  {onRetry && (
                    <Button variant="link" size="xs" onClick={onRetry}>
                      {t('retry')}
                    </Button>
                  )}
                </span>
              )}
            </div>
          </div>
          {description && <p className="text-label text-muted-foreground">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>

      <div
        data-slot="settings-section-card"
        className="@container divide-y divide-border overflow-hidden rounded-lg border border-border bg-card text-card-foreground"
      >
        {children}
      </div>
    </section>
  );
});
