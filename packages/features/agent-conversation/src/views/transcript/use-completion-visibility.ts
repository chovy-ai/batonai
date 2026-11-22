import { useEffect, useState } from 'react';
import type { CompletionPosition } from '../../agent-conversation/agent-conversation.interface';

/** Emits a view event only while the completed result intersects the active window. */
export function useCompletionVisibility(
  position: CompletionPosition | undefined,
  onSeen: (position: CompletionPosition) => void,
): (node: HTMLDivElement | null) => void {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!position || !node) {
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting && document.visibilityState === 'visible' && document.hasFocus()) {
        onSeen(position);
      }
    });
    const refresh = () => {
      observer.unobserve(node);
      observer.observe(node);
    };
    observer.observe(node);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      observer.disconnect();
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [node, position, onSeen]);
  return setNode;
}
