import { memo, type ReactNode, useEffect, useState } from 'react';
import { PullRequestSpeedModeContext } from './pull-request-list-speed-context-value';

export interface PullRequestSpeedModeProviderProps {
  readonly forceVisible?: boolean;
  readonly children: ReactNode;
}

export const PullRequestSpeedModeProvider = memo(function PullRequestSpeedModeProvider({
  forceVisible = false,
  children,
}: PullRequestSpeedModeProviderProps) {
  const [shiftHeld, setShiftHeld] = useState(false);

  useEffect(() => {
    if (forceVisible || typeof window === 'undefined') {
      return;
    }
    const sync = (event: KeyboardEvent) => {
      setShiftHeld(event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey);
    };
    const clear = () => setShiftHeld(false);
    window.addEventListener('keydown', sync);
    window.addEventListener('keyup', sync);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', sync);
      window.removeEventListener('keyup', sync);
      window.removeEventListener('blur', clear);
    };
  }, [forceVisible]);

  return (
    <PullRequestSpeedModeContext value={forceVisible || shiftHeld}>
      {children}
    </PullRequestSpeedModeContext>
  );
});
