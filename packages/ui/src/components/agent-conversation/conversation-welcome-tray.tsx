import { memo, type ReactNode, useEffect, useRef, useState } from 'react';
import { TruncatedText } from '../truncated-text/truncated-text';

interface ConversationWelcomeTrayProps {
  readonly directory: ReactNode;
  readonly tips: readonly { label: string; prompt: string }[];
}

export const ConversationWelcomeTray = memo(function ConversationWelcomeTray({
  directory,
  tips,
}: ConversationWelcomeTrayProps) {
  const [index, setIndex] = useState(0);
  const tipRef = useRef<HTMLDivElement>(null);
  const tip = tips[index] ?? tips[0];

  useEffect(() => {
    if (tips.length < 2) {
      return;
    }
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const rotate = window.setInterval(() => {
      if (!document.hidden && !reducedMotion.matches) {
        setIndex((current) => (current + 1) % tips.length);
      }
    }, 5200);
    return () => window.clearInterval(rotate);
  }, [tips.length]);

  useEffect(() => {
    if (tip && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const enter = tipRef.current?.animate(
        [{ transform: 'translateY(4px)' }, { transform: 'translateY(0)' }],
        { duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      );
      return () => enter?.cancel();
    }
  }, [tip]);

  return (
    <div
      data-slot="conversation-welcome-tray"
      className="mt-1 flex min-h-7.5 min-w-0 items-center justify-between gap-2 px-1.5 py-0.5"
    >
      <div
        className={
          tip
            ? 'min-w-0 max-w-[min(15rem,50%)] shrink-0 overflow-hidden whitespace-nowrap font-mono'
            : 'min-w-0 flex-1 overflow-hidden whitespace-nowrap font-mono'
        }
      >
        {directory}
      </div>
      {tip && (
        <div
          ref={tipRef}
          data-slot="conversation-welcome-tip"
          className="flex min-w-0 flex-1 justify-end overflow-hidden text-label text-muted-foreground"
        >
          <div className="min-w-0">
            <TruncatedText text={`${tip.label} · ${tip.prompt}`} />
          </div>
        </div>
      )}
    </div>
  );
});
