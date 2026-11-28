import { memo } from 'react';
import { useCopyFeedback } from '../../hooks/use-copy-feedback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Button } from '../button/button';
import { Tooltip } from '../tooltip/tooltip';
import { CopyFeedbackIcon } from './copy-feedback-icon';

export interface CopyButtonProps {
  value: string;
  label?: string;
  /** Optional visible button text beside the copy icon (for floating toolbars). */
  text?: string;
  copiedLabel?: string;
  errorLabel?: string;
  size?: 'icon-xs' | 'icon-sm' | 'icon' | 'xs' | 'compact-copy';
  variant?: 'ghost' | 'outline' | 'secondary' | 'soft';
  resetDelayMs?: number;
  onCopied?: (value: string) => void;
  onCopyError?: (error: unknown) => void;
  onReset?: () => void;
  disabled?: boolean;
}

export const CopyButton = memo(function CopyButton({
  value,
  label,
  text,
  copiedLabel,
  errorLabel,
  size = 'icon-xs',
  variant = 'ghost',
  resetDelayMs = 1500,
  onCopied,
  onCopyError,
  onReset,
  disabled,
}: CopyButtonProps) {
  const t = useTranslator(uiMessages);
  const { copy, status, announcement } = useCopyFeedback(value, {
    copiedLabel,
    errorLabel,
    resetDelayMs,
    onCopied,
    onCopyError,
    onReset,
  });
  const tooltipText = announcement || label || t('copy');
  const accessibleLabel =
    text && !tooltipText.toLocaleLowerCase().includes(text.toLocaleLowerCase())
      ? `${text} · ${tooltipText}`
      : tooltipText;

  return (
    <span data-slot="copy-button" data-status={status} className="inline-flex shrink-0">
      <Tooltip content={tooltipText}>
        <Button
          variant={variant}
          size={text && size !== 'compact-copy' ? 'xs' : size}
          disabled={disabled}
          aria-label={accessibleLabel}
          onClick={copy}
        >
          <CopyFeedbackIcon status={status} />
          {text && <span>{text}</span>}
        </Button>
      </Tooltip>
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </span>
  );
});
