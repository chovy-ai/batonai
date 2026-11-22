import { type KeyboardEvent, memo, type ReactNode, useId, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronLeft, ChevronRight } from '../../icons';
import { Button } from '../button/button';

export interface CarouselProps {
  label: string;
  slides: readonly { id: string; content: ReactNode }[];
}

export const Carousel = memo(function Carousel({ label, slides }: CarouselProps) {
  const [index, setIndex] = useState(0);
  const active = Math.min(index, slides.length - 1);
  const panelId = useId();
  const move = usePersistCallback((offset: number) => {
    setIndex((active + offset + slides.length) % slides.length);
  });
  const prev = usePersistCallback(() => move(-1));
  const next = usePersistCallback(() => move(1));
  const keyDown = usePersistCallback((event: KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget || slides.length < 2) {
      return;
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  if (active < 0) {
    return null;
  }
  return (
    <section
      aria-label={label}
      data-slot="carousel"
      tabIndex={slides.length > 1 ? 0 : undefined}
      onKeyDown={keyDown}
      className="min-w-0 rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
    >
      <div id={panelId} aria-live="polite" className="min-w-0">
        <div key={slides[active]?.id}>{slides[active]?.content}</div>
      </div>
      {slides.length > 1 && (
        <div className="mt-2 flex items-center justify-end gap-2">
          <span className="text-caption text-muted-foreground tabular-nums">
            {active + 1} / {slides.length}
          </span>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="上一张"
            aria-controls={panelId}
            onClick={prev}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="下一张"
            aria-controls={panelId}
            onClick={next}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      )}
    </section>
  );
});
