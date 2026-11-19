import { memo, useEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, CircleAlert, Copy } from '../../icons';
import { Button } from '../button/button';
import { Tooltip } from '../tooltip/tooltip';

type CopyStatus = 'idle' | 'copied' | 'error';

export interface CopyButtonProps {
  value: string;
  label?: string;
  copiedLabel?: string;
  errorLabel?: string;
  size?: 'icon-xs' | 'icon-sm' | 'icon';
  variant?: 'ghost' | 'outline';
  resetDelayMs?: number;
  onCopied?: (value: string) => void;
  onCopyError?: (error: unknown) => void;
  onReset?: () => void;
  disabled?: boolean;
}

export const CopyButton = memo(function CopyButton({
  value,
  label = '复制',
  copiedLabel = '已复制',
  errorLabel = '复制失败，请手动复制',
  size = 'icon-xs',
  variant = 'ghost',
  resetDelayMs = 1500,
  onCopied,
  onCopyError,
  onReset,
  disabled,
}: CopyButtonProps) {
  const [state, setState] = useState<{ value: string; status: CopyStatus }>({
    value,
    status: 'idle',
  });
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const status: CopyStatus = state.value === value ? state.status : 'idle';

  useEffect(() => {
    return () => {
      if (timerRef.current !== undefined) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const scheduleReset = usePersistCallback(() => {
    if (timerRef.current !== undefined) {
      clearTimeout(timerRef.current);
    }
    if (resetDelayMs > 0) {
      timerRef.current = setTimeout(() => {
        setState({ value, status: 'idle' });
        onReset?.();
      }, resetDelayMs);
    }
  });

  const handleCopy = usePersistCallback(() => {
    const run = async () => {
      try {
        await navigator.clipboard.writeText(value);
        setState({ value, status: 'copied' });
        onCopied?.(value);
      } catch (error) {
        setState({ value, status: 'error' });
        onCopyError?.(error);
      }
      scheduleReset();
    };
    void run();
  });

  const tooltipText = status === 'copied' ? copiedLabel : status === 'error' ? errorLabel : label;

  return (
    <span data-slot="copy-button" data-status={status} className="inline-flex shrink-0">
      <Tooltip content={tooltipText}>
        <Button
          variant={variant}
          size={size}
          disabled={disabled}
          aria-label={tooltipText}
          onClick={handleCopy}
        >
          {status === 'copied' ? (
            <Check aria-hidden="true" className="text-success-foreground" />
          ) : status === 'error' ? (
            <CircleAlert aria-hidden="true" className="text-destructive" />
          ) : (
            <Copy aria-hidden="true" />
          )}
        </Button>
      </Tooltip>
      <span role="status" className="sr-only">
        {status === 'copied' ? copiedLabel : status === 'error' ? errorLabel : ''}
      </span>
    </span>
  );
});
