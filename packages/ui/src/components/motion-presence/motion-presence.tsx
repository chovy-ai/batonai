import { memo, type ReactNode, useLayoutEffect, useRef, useState } from 'react';

export interface MotionPresenceProps {
  readonly open: boolean;
  readonly kind: 'peek' | 'selection';
  readonly children: ReactNode;
}

/** Retains the last open subtree for its exit, immediately disabling interaction. */
export const MotionPresence = memo(function MotionPresence({
  open,
  kind,
  children,
}: MotionPresenceProps) {
  const [present, setPresent] = useState(open);
  const retained = useRef(children);
  useLayoutEffect(() => {
    if (open) {
      retained.current = children;
    }
  }, [open, children]);
  useLayoutEffect(() => {
    if (open) {
      setPresent(true);
      return;
    }
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotion.matches) {
      setPresent(false);
      return;
    }
    const token = getComputedStyle(document.documentElement).getPropertyValue(
      `--baton-duration-${kind}-exit`,
    );
    const duration = Number.parseFloat(token) || (kind === 'peek' ? 150 : 180);
    const timer = window.setTimeout(() => setPresent(false), duration);
    const cancelExit = () => {
      if (reducedMotion.matches) {
        window.clearTimeout(timer);
        setPresent(false);
      }
    };
    reducedMotion.addEventListener('change', cancelExit);
    return () => {
      window.clearTimeout(timer);
      reducedMotion.removeEventListener('change', cancelExit);
    };
  }, [open, kind]);

  return open || present ? (
    <div
      data-slot="motion-presence"
      data-motion={kind}
      data-state={open ? 'open' : 'closed'}
      inert={!open}
      aria-hidden={!open || undefined}
      className="contents"
    >
      {open ? children : retained.current}
    </div>
  ) : null;
});
