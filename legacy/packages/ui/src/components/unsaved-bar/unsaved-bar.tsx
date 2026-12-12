import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Check, Save } from '../../icons';
import { Button } from '../button/button';
import { Spinner } from '../spinner/spinner';

export interface UnsavedBarProps {
  count: number;
  busy?: boolean;
  saved?: boolean;
  onDiscard: () => void;
  onSave: () => void;
}

export const UnsavedBar = memo(function UnsavedBar({
  count,
  busy = false,
  saved = false,
  onDiscard,
  onSave,
}: UnsavedBarProps) {
  const t = useTranslator(uiMessages);
  const confirmed = count <= 0 && saved;
  if (count <= 0 && !confirmed) {
    return null;
  }
  return (
    <div
      data-slot="unsaved-bar"
      className="pointer-events-none sticky bottom-6 z-20 flex justify-center px-3"
    >
      <section
        aria-label={confirmed ? t('unsavedBarRegionSaved') : t('unsavedBarRegionUnsaved')}
        className="pointer-events-auto flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-popover px-2 py-1.5 text-popover-foreground shadow-floating forced-colors:border forced-colors:border-border"
      >
        <span
          role="status"
          className={
            confirmed
              ? 'sr-only'
              : 'mr-1 ring-shadow-divider-right pr-2 pl-1 text-caption whitespace-nowrap text-muted-foreground tabular-nums'
          }
        >
          {confirmed
            ? t('unsavedBarSaved')
            : count === 1
              ? t('unsavedBarModifiedOne')
              : t('unsavedBarModifiedCount', { count })}
        </span>
        {!confirmed && (
          <Button variant="ghost" size="xs" onClick={onDiscard} disabled={busy}>
            {t('discard')}
          </Button>
        )}
        <Button
          size="xs"
          variant={confirmed ? 'ghost' : 'default'}
          onClick={busy || confirmed ? undefined : onSave}
          aria-busy={busy}
          aria-disabled={busy || confirmed || undefined}
        >
          {busy ? (
            <Spinner size="sm" />
          ) : confirmed ? (
            <Check aria-hidden="true" />
          ) : (
            <Save aria-hidden="true" />
          )}
          {confirmed ? t('unsavedBarSaved') : t('unsavedBarSave')}
        </Button>
      </section>
    </div>
  );
});
