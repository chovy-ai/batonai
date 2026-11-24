import { useEffect, useRef, useState } from 'react';
import { usePersistCallback } from './use-persist-callback';

export type CopyStatus = 'idle' | 'copied' | 'error';

interface CopyFeedbackOptions {
  copiedLabel?: string;
  errorLabel?: string;
  write?: (value: string) => Promise<void>;
  resetDelayMs?: number;
  onCopied?: (value: string) => void;
  onCopyError?: (error: unknown) => void;
  onReset?: () => void;
}

function writeText(value: string) {
  return navigator.clipboard.writeText(value);
}

/** Tracks clipboard feedback at the control that initiated the request. */
export function useCopyFeedback(
  value: string,
  {
    copiedLabel = '已复制',
    errorLabel = '复制失败，请手动复制',
    write = writeText,
    resetDelayMs = 1500,
    onCopied,
    onCopyError,
    onReset,
  }: CopyFeedbackOptions = {},
) {
  const [state, setState] = useState<{ value: string; status: CopyStatus }>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const requestId = useRef(0);

  useEffect(
    () => () => {
      requestId.current++;
      clearTimeout(timer.current);
    },
    [],
  );

  const copy = usePersistCallback(() => {
    const request = ++requestId.current;
    const run = async () => {
      let result: { status: 'copied' } | { status: 'error'; error: unknown };
      try {
        await write(value);
        result = { status: 'copied' };
      } catch (error) {
        result = { status: 'error', error };
      }
      if (request !== requestId.current) {
        return;
      }
      setState({ value, status: result.status });
      clearTimeout(timer.current);
      if (resetDelayMs > 0) {
        timer.current = setTimeout(() => {
          setState(undefined);
          onReset?.();
        }, resetDelayMs);
      }
      if (result.status === 'copied') {
        onCopied?.(value);
      } else {
        onCopyError?.(result.error);
      }
    };
    void run();
  });

  const status = state?.value === value ? state.status : 'idle';
  const announcement = status === 'copied' ? copiedLabel : status === 'error' ? errorLabel : '';
  return { copy, status, announcement };
}
