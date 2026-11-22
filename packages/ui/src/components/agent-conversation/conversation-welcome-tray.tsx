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
        [
          { opacity: 0, transform: 'translateY(6px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      );
      return () => enter?.cancel();
    }
  }, [tip]);

  return (
    <div
      data-slot="conversation-welcome-tray"
      className="mx-3 flex min-h-10 min-w-0 items-center justify-between gap-2 rounded-b-xl bg-muted px-3 py-2"
    >
      <div className="min-w-0 max-w-[min(15rem,50%)] shrink-0">{directory}</div>
      {tip && (
        <div
          ref={tipRef}
          data-slot="conversation-welcome-tip"
          className="flex min-w-0 flex-1 justify-end overflow-hidden text-caption text-muted-foreground"
        >
          <span className="shrink-0 font-medium">Tips：</span>
          <div className="min-w-0">
            <TruncatedText text={`${tip.label} · ${tip.prompt}`} />
          </div>
        </div>
      )}
    </div>
  );
});
