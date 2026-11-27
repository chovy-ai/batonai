import { type MouseEvent, memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { X } from '../../icons';
import { cn } from '../../lib/cn';

export interface AttachmentDismissButtonProps {
  readonly id: string;
  readonly name: string;
  readonly variant: 'card' | 'media';
  readonly onRemove: (event: MouseEvent<HTMLButtonElement>) => void;
}

export const AttachmentDismissButton = memo(function AttachmentDismissButton({
  id,
  name,
  variant,
  onRemove,
}: AttachmentDismissButtonProps) {
  const t = useTranslator(uiMessages);

  return (
    <button
      type="button"
      value={id}
      aria-label={t('composerRemoveAttachment', { name })}
      onClick={onRemove}
      className={cn(
        'absolute top-0.75 right-0.75 z-10 inline-flex size-4.5 items-center justify-center rounded-full motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
        variant === 'media'
          ? 'bg-media-badge text-media-badge-foreground ring-shadow-control hover:bg-media-scrim'
          : 'bg-selection-hover text-muted-foreground hover:bg-selection-pressed hover:text-foreground',
      )}
    >
      <X size={11} weight="bold" aria-hidden="true" />
    </button>
  );
});
