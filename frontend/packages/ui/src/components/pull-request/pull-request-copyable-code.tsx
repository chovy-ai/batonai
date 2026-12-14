import { memo, useEffect, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipPopup } from '../tooltip/tooltip-popup';
import { TooltipTrigger } from '../tooltip/tooltip-trigger';

const COPIED_DURATION_MS = 1600;

export interface PullRequestCopyableCodeProps {
  readonly value: string;
  readonly copyLabel: string;
  readonly copiedLabel: string;
  readonly copiedShortLabel?: string;
  readonly tooltipSide?: 'top' | 'bottom';
  readonly defaultOpen?: boolean;
  readonly defaultCopied?: boolean;
  readonly className?: string;
  readonly onError?: (error: Error) => void;
}

function fallbackCopyText(value: string): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand?.('copy') ?? false;
  document.body.removeChild(textarea);
  return ok;
}

export const PullRequestCopyableCode = memo(function PullRequestCopyableCode({
  value,
  copyLabel,
  copiedLabel,
  copiedShortLabel,
  tooltipSide = 'top',
  defaultOpen = false,
  defaultCopied = false,
  className,
  onError,
}: PullRequestCopyableCodeProps) {
  const [isCopied, setIsCopied] = useState(defaultCopied);

  useEffect(() => {
    if (!isCopied || defaultCopied) {
      return undefined;
    }
    const timer = setTimeout(() => setIsCopied(false), COPIED_DURATION_MS);
    return () => clearTimeout(timer);
  }, [isCopied, defaultCopied]);

  const handleCopy = usePersistCallback(() => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(value).then(
        () => {
          setIsCopied(true);
        },
        (error: unknown) => {
          if (fallbackCopyText(value)) {
            setIsCopied(true);
          } else {
            onError?.(error instanceof Error ? error : new Error(String(error)));
          }
        },
      );
      return;
    }
    if (fallbackCopyText(value)) {
      setIsCopied(true);
    } else {
      onError?.(new Error('Clipboard API is unavailable.'));
    }
  });

  const shortCopiedText = copiedShortLabel ?? copiedLabel;

  return (
    <Tooltip defaultOpen={defaultOpen}>
      <TooltipTrigger
        render={
          <button
            type="button"
            className={cn(
              'relative grid w-fit min-w-0 max-w-full shrink cursor-pointer rounded-sm px-1 py-0.5 text-left outline-none transition-colors pointer-coarse:after:absolute pointer-coarse:after:size-full pointer-coarse:after:min-h-11 pointer-coarse:after:min-w-11 hover:bg-accent/45 hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background',
              className,
            )}
            aria-label={isCopied ? `${shortCopiedText}: ${value}` : `${copyLabel}: ${value}`}
            onClick={handleCopy}
          />
        }
      >
        <code
          aria-hidden={isCopied || undefined}
          className={cn(
            'col-start-1 row-start-1 min-w-0 truncate transition-opacity duration-150 motion-reduce:transition-none',
            isCopied ? 'opacity-0' : 'opacity-100',
          )}
        >
          {value}
        </code>
        <span
          aria-hidden={!isCopied || undefined}
          className={cn(
            'col-start-1 row-start-1 truncate text-center transition-opacity duration-150 motion-reduce:transition-none',
            isCopied ? 'opacity-100' : 'opacity-0',
          )}
        >
          {shortCopiedText}
        </span>
      </TooltipTrigger>
      <TooltipPopup variant="code" side={tooltipSide}>
        {`${isCopied ? shortCopiedText : copyLabel}: ${value}`}
      </TooltipPopup>
    </Tooltip>
  );
});
