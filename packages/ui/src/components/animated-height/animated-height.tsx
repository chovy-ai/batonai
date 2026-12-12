import {
  memo,
  type ReactNode,
  type TransitionEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { observeResize } from '../../lib/observe-resize';

const HEIGHT_TRANSITION_FALLBACK_MS = 250;

interface AnimatedHeightProps {
  readonly children: ReactNode;
  readonly holdHeight?: boolean;
}

export const AnimatedHeight = memo(function AnimatedHeight({
  children,
  holdHeight = false,
}: AnimatedHeightProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [heightState, setHeightState] = useState<{
    readonly height: number | null;
    readonly isClipping: boolean;
  }>({ height: null, isClipping: false });

  useEffect(() => {
    if (!heightState.isClipping || heightState.height === null) {
      return;
    }
    const timeoutId = window.setTimeout(() => {
      setHeightState((currentState) =>
        currentState.isClipping ? { ...currentState, isClipping: false } : currentState,
      );
    }, HEIGHT_TRANSITION_FALLBACK_MS);
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [heightState.height, heightState.isClipping]);

  useLayoutEffect(() => {
    if (holdHeight) {
      return;
    }
    const element = contentRef.current;
    if (!element) {
      return;
    }
    let firstFrameId: number | null = null;
    let secondFrameId: number | null = null;

    const updateHeight = () => {
      const nextHeight = Math.ceil(element.scrollHeight || element.getBoundingClientRect().height);
      setHeightState((currentState) => {
        if (currentState.height === nextHeight) {
          return currentState;
        }
        return {
          height: nextHeight,
          isClipping: currentState.height !== null,
        };
      });
    };
    const cancelPendingFrames = () => {
      if (firstFrameId !== null) {
        window.cancelAnimationFrame(firstFrameId);
        firstFrameId = null;
      }
      if (secondFrameId !== null) {
        window.cancelAnimationFrame(secondFrameId);
        secondFrameId = null;
      }
    };
    const updateHeightAfterPaint = () => {
      cancelPendingFrames();
      updateHeight();
      firstFrameId = window.requestAnimationFrame(() => {
        firstFrameId = null;
        updateHeight();
        secondFrameId = window.requestAnimationFrame(() => {
          secondFrameId = null;
          updateHeight();
        });
      });
    };

    updateHeightAfterPaint();
    const stopObserving = observeResize(element, updateHeightAfterPaint);
    return () => {
      stopObserving();
      cancelPendingFrames();
    };
  }, [holdHeight]);

  const handleTransitionEnd = usePersistCallback((event: TransitionEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.propertyName !== 'height') {
      return;
    }
    setHeightState((currentState) =>
      currentState.isClipping ? { ...currentState, isClipping: false } : currentState,
    );
  });

  return (
    <div
      data-slot="animated-height"
      className="transition-[height] duration-200 ease-out motion-reduce:transition-none [overflow-clip-margin:2px]"
      style={
        heightState.height === null
          ? undefined
          : {
              height: heightState.height,
              overflow: holdHeight || heightState.isClipping ? 'clip' : 'visible',
            }
      }
      onTransitionEnd={handleTransitionEnd}
    >
      <div ref={contentRef} style={holdHeight ? { height: '100%' } : undefined}>
        {children}
      </div>
    </div>
  );
});
