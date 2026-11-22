import { type KeyboardEvent, type MouseEvent, memo, type ReactNode, useId, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ArrowLeft, ArrowRight } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';

export interface CarouselProps {
  label: string;
  slides: readonly { id: string; content: ReactNode; title?: string; description?: ReactNode }[];
}

export const Carousel = memo(function Carousel({ label, slides }: CarouselProps) {
  const [index, setIndex] = useState(0);
  const last = slides.length - 1;
  const active = Math.min(index, last);
  const panelId = useId();
  const move = usePersistCallback((offset: number) => {
    setIndex(Math.max(0, Math.min(active + offset, last)));
  });
  const prev = usePersistCallback(() => move(-1));
  const next = usePersistCallback(() => move(1));
  const select = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    setIndex(Number(event.currentTarget.dataset.index));
  });
  const keyDown = usePersistCallback((event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  const slide = slides[active];

  if (!slide) {
    return null;
  }
  return (
    <section
      aria-label={label}
      aria-roledescription="轮播"
      data-slot="carousel"
      tabIndex={slides.length > 1 ? 0 : undefined}
      onKeyDown={keyDown}
      className="relative w-full max-w-90 rounded-xl focus-visible:outline-2 focus-visible:outline-ring"
    >
      <div id={panelId} aria-live="polite">
        <div
          key={slide.id}
          className="overflow-hidden rounded-xl border border-border bg-card shadow-menu"
        >
          <div className="baton-carousel-art flex h-64 items-center justify-center overflow-hidden border-b border-border px-5 py-4">
            {slide.content}
          </div>
          {(slide.title || slide.description) && (
            <div className="min-h-22 px-5 py-4">
              {slide.title && <h3 className="text-body font-medium">{slide.title}</h3>}
              {slide.description && (
                <p className="mt-1 text-caption text-muted-foreground">{slide.description}</p>
              )}
            </div>
          )}
        </div>
      </div>
      {active < last && (
        <div
          aria-hidden="true"
          inert
          className="pointer-events-none absolute inset-y-0 left-full ml-6 hidden w-full opacity-40 @3xl:block"
        >
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="baton-carousel-art flex h-64 items-center justify-center overflow-hidden border-b border-border px-5 py-4">
              {slides[active + 1]?.content}
            </div>
            <div className="min-h-22 px-5 py-4">
              <p className="text-body font-medium">{slides[active + 1]?.title}</p>
              <p className="mt-1 text-caption text-muted-foreground">
                {slides[active + 1]?.description}
              </p>
            </div>
          </div>
        </div>
      )}
      {slides.length > 1 && (
        <div className="mt-4 flex items-center gap-1.5">
          {slides.map(({ id }, number) => (
            <button
              key={id}
              type="button"
              data-index={number}
              aria-label={`转到第 ${number + 1} 张`}
              aria-current={active === number ? 'true' : undefined}
              aria-controls={panelId}
              onClick={select}
              className="group rounded-full py-2 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span
                className={cn(
                  'rounded-full block h-1.5',
                  active === number
                    ? 'w-4 bg-foreground'
                    : 'w-1.5 bg-muted-foreground/40 group-hover:bg-muted-foreground',
                )}
              />
            </button>
          ))}
          <div className="ml-auto flex gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="上一张"
              aria-controls={panelId}
              onClick={prev}
              disabled={active === 0}
            >
              <ArrowLeft aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="下一张"
              aria-controls={panelId}
              onClick={next}
              disabled={active === last}
            >
              <ArrowRight aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
});
