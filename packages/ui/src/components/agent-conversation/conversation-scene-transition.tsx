import { memo, type ReactNode, useLayoutEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { panelMotion } from '../../lib/panel-motion';

type Scene = 'draft' | 'active' | 'empty';
const composerSelector =
  '[data-slot=conversation-welcome] [data-slot=message-composer-input-group], [data-slot=conversation-main-column] [data-slot=message-composer-input-group]';

/** Connects the draft and dock surfaces without delaying navigation or retaining interactive copies. */
export const ConversationSceneTransition = memo(function ConversationSceneTransition({
  scene,
  promoteDraft = false,
  children,
}: {
  readonly scene: Scene;
  /** Marks navigation to the conversation created by the previous draft. */
  readonly promoteDraft?: boolean;
  readonly children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const previous = useRef<{ scene: Scene; rect: DOMRect } | undefined>(undefined);
  const pending = useRef<DOMRect | undefined>(undefined);
  const animation = useRef<Animation | undefined>(undefined);
  const observed = useRef<Element | undefined>(undefined);
  const resize = useRef<ResizeObserver | undefined>(undefined);

  const refresh = usePersistCallback(() => {
    const target = root.current?.querySelector<HTMLElement>(composerSelector);
    if (!target) {
      return;
    }
    if (observed.current !== target) {
      if (observed.current) {
        resize.current?.unobserve(observed.current);
      }
      observed.current = target;
      resize.current?.observe(target);
    }
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const from = pending.current;
    pending.current = undefined;
    previous.current = { scene, rect };
    if (!from || scene !== 'active') {
      return;
    }
    if (document.activeElement === document.body) {
      target.querySelector<HTMLElement>('[contenteditable="true"]')?.focus({ preventScroll: true });
    }
    const timing = panelMotion(target);
    animation.current?.cancel();
    if (!timing) {
      return;
    }
    animation.current = target.animate(
      [
        {
          transformOrigin: 'top left',
          transform: `translate(${from.x - rect.x}px, ${from.y - rect.y}px) scale(${from.width / rect.width}, ${from.height / rect.height})`,
          opacity: 0.7,
        },
        { transformOrigin: 'top left', transform: 'none', opacity: 1 },
      ],
      timing,
    );
    animation.current.onfinish = () => {
      animation.current = undefined;
    };
  });

  useLayoutEffect(() => {
    const element = root.current;
    if (!element) {
      return;
    }
    const observer = new ResizeObserver(refresh);
    resize.current = observer;
    observer.observe(element);
    const mutations = new MutationObserver(refresh);
    mutations.observe(element, { childList: true, subtree: true });
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const cancel = () => {
      if (reduced.matches) {
        animation.current?.cancel();
      }
    };
    reduced.addEventListener('change', cancel);
    element.addEventListener('scroll', refresh, true);
    refresh();
    return () => {
      observer.disconnect();
      mutations.disconnect();
      reduced.removeEventListener('change', cancel);
      element.removeEventListener('scroll', refresh, true);
      animation.current?.cancel();
    };
  }, []);

  useLayoutEffect(() => {
    const last = previous.current;
    pending.current =
      promoteDraft && scene === 'active' && last?.scene === 'draft' ? last.rect : undefined;
    refresh();
  }, [promoteDraft, scene]);

  return (
    <div
      ref={root}
      data-slot="conversation-scene-transition"
      className="flex size-full min-h-0 min-w-0"
    >
      {children}
    </div>
  );
});
