import { useService } from '@batonai/bedrock/di/react';
import { useEffect, useRef, useState } from 'react';
import {
  IAgentConversationService,
  type PreviewArea,
  type PreviewContent,
} from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

export function useNativeWebPreview(
  content: PreviewContent | undefined,
  attempt: number,
  enabled = true,
) {
  const host = useService(IAgentConversationService);
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string>();
  useEffect(() => {
    const node = container.current;
    if (!enabled || !node || !content) {
      return;
    }
    const id = [attempt, crypto.randomUUID()].join('-');
    let frame = 0;
    let stopped = false;
    let last = '';
    let opened = false;
    const reportError = () => {
      if (!stopped) {
        setError(
          conversationMessages.t(
            content.kind === 'web' ? 'webPreviewErrorHint' : 'filePreviewErrorHint',
          ),
        );
      }
    };
    const update = () => {
      const area = visiblePreviewArea(node, node.getBoundingClientRect());
      const next = area ? JSON.stringify(area) : 'hidden';
      if (last === next) {
        return;
      }
      last = next;
      if (!area) {
        void host.updateWebPreview({ id, action: 'hide' }).catch(reportError);
      } else if (opened) {
        void host.updateWebPreview({ id, action: 'layout', area }).catch(reportError);
      } else {
        opened = true;
        void host.updateWebPreview({ id, action: 'show', content, area }).catch(reportError);
      }
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    setError(undefined);
    const size = new ResizeObserver(schedule);
    size.observe(node);
    const viewport = new IntersectionObserver(schedule);
    viewport.observe(node);
    const overlays = new MutationObserver(schedule);
    overlays.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['role', 'aria-hidden', 'data-state', 'open'],
    });
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    schedule();
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      size.disconnect();
      viewport.disconnect();
      overlays.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      void host.updateWebPreview({ id, action: 'close' }).catch(reportError);
    };
  }, [content, host, attempt, enabled]);
  return { container, error };
}

function visiblePreviewArea(node: Element, bounds: DOMRect): PreviewArea | undefined {
  if (!bounds.width || !bounds.height) {
    return undefined;
  }
  if (
    [...document.querySelectorAll('[role="dialog"], [role="menu"]')].some(
      (overlay) =>
        !overlay.contains(node) &&
        overlay.getAttribute('aria-hidden') !== 'true' &&
        rectanglesOverlap(bounds, overlay.getBoundingClientRect()),
    )
  ) {
    return undefined;
  }
  let left = Math.max(0, Math.ceil(bounds.left));
  let top = Math.max(0, Math.ceil(bounds.top));
  let right = Math.min(window.innerWidth, Math.floor(bounds.right));
  let bottom = Math.min(window.innerHeight, Math.floor(bounds.bottom));
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    if (style.overflowX === 'visible' && style.overflowY === 'visible') {
      continue;
    }
    const clip = parent.getBoundingClientRect();
    left = Math.max(left, Math.ceil(clip.left));
    top = Math.max(top, Math.ceil(clip.top));
    right = Math.min(right, Math.floor(clip.right));
    bottom = Math.min(bottom, Math.floor(clip.bottom));
  }
  return right > left && bottom > top
    ? { x: left, y: top, width: right - left, height: bottom - top }
    : undefined;
}

function rectanglesOverlap(a: DOMRect, b: DOMRect): boolean {
  return (
    b.width > 0 &&
    b.height > 0 &&
    a.left < b.right &&
    a.right > b.left &&
    a.top < b.bottom &&
    a.bottom > b.top
  );
}
