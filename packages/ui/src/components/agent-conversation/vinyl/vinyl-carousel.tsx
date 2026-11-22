// SPDX-License-Identifier: Apache-2.0
// Adapts Tutti's carousel scene to the desktop draft's controlled provider selection.
import { memo, useEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../../hooks/use-persist-callback';
import { cn } from '../../../lib/cn';
import { Image } from '../../image/image';
import type { SelectOption } from '../../select/select';
import { useVinylScene } from './use-vinyl-scene';
import { vinylRecords } from './vinyl-assets';
import { VinylPlayer } from './vinyl-player';

interface VinylCarouselProps {
  provider: string;
  providers: readonly SelectOption[];
  onProviderChange: (provider: string) => void;
  disabled?: boolean;
}

export const VinylCarousel = memo(function VinylCarousel({
  provider,
  providers,
  onProviderChange,
  disabled,
}: VinylCarouselProps) {
  const selected = Math.max(
    0,
    vinylRecords.findIndex((record) => record.provider === provider),
  );
  const [center, setCenter] = useState(selected);
  const stageRef = useRef<HTMLFieldSetElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef({ id: -1, x: 0, moved: false });
  const wheel = useRef({ delta: 0, steppedAt: 0 });
  const endDrag = usePersistCallback(() => {
    drag.current.id = -1;
  });
  const select = usePersistCallback((index: number) => {
    const record = vinylRecords[index];
    if (
      disabled ||
      !record ||
      !providers.some((option) => option.value === record.provider && !option.disabled)
    ) {
      sceneRef.current?.moveTo(selected);
      setCenter(selected);
      return;
    }
    setCenter(index);
    sceneRef.current?.moveTo(index);
    if (index !== selected) {
      onProviderChange(record.provider);
    }
  });
  const { sceneRef, rendered } = useVinylScene(stageRef, canvasRef, selected, select);
  const step = usePersistCallback((direction: 1 | -1) => {
    const renderer = sceneRef.current;
    if (renderer) {
      setCenter(renderer.stepBy(direction));
    } else {
      select((selected + direction + vinylRecords.length) % vinylRecords.length);
    }
  });

  useEffect(() => {
    setCenter(selected);
    sceneRef.current?.moveTo(selected);
  }, [sceneRef, selected]);

  useEffect(() => {
    const stage = stageRef.current;
    if (disabled || !stage) {
      return;
    }
    const onWheel = (event: WheelEvent) => {
      const delta = Math.abs(event.deltaX) >= Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (!delta) {
        return;
      }
      event.preventDefault();
      const now = performance.now();
      const state = wheel.current;
      state.delta = Math.sign(state.delta) === Math.sign(delta) ? state.delta + delta : delta;
      if (Math.abs(state.delta) >= 42 && now - state.steppedAt >= 110) {
        step(state.delta > 0 ? 1 : -1);
        state.delta = 0;
        state.steppedAt = now;
      }
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [disabled]);

  const active = vinylRecords[center] ?? vinylRecords[0];
  const otherIndex = active === vinylRecords[0] ? 1 : 0;
  const other = vinylRecords[otherIndex];
  return (
    <div
      data-slot="welcome-vinyl"
      className="relative h-[90px] w-full max-w-[400px] [@media(max-height:639px)]:h-[72px]"
    >
      <fieldset
        ref={stageRef}
        data-rendered={rendered}
        className="absolute inset-x-0 top-1/2 h-28 min-w-0 -translate-y-1/2 scale-80 touch-pan-y rounded-lg focus-within:ring-2 focus-within:ring-ring [@media(max-height:639px)]:scale-[0.64]"
        aria-label="唱片轮播"
        onClick={(event) => {
          if (disabled || drag.current.moved || !(event.target instanceof Element)) {
            return;
          }
          if (event.target.hasAttribute('data-vinyl-cover')) {
            select(otherIndex);
            return;
          }
          if (event.target !== canvasRef.current) {
            return;
          }
          const bounds = event.target.getBoundingClientRect();
          const index = sceneRef.current?.pick(
            event.clientX - bounds.left,
            event.clientY - bounds.top,
            bounds.width,
            bounds.height,
          );
          if (index != null) {
            select(index);
          }
        }}
        onKeyDown={(event) => {
          if (!disabled && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
            event.preventDefault();
            step(event.key === 'ArrowRight' ? 1 : -1);
          }
        }}
        onPointerDown={(event) => {
          if (!disabled && event.button === 0) {
            drag.current = { id: event.pointerId, x: event.clientX, moved: false };
          }
        }}
        onPointerMove={(event) => {
          const gesture = drag.current;
          const distance = event.clientX - gesture.x;
          if (gesture.id === event.pointerId && Math.abs(distance) >= 52) {
            gesture.x = event.clientX;
            gesture.moved = true;
            step(distance < 0 ? 1 : -1);
          }
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
      >
        <VinylPlayer label={active.label} />
        <div aria-hidden="true" className="size-full">
          <canvas
            ref={canvasRef}
            className={cn(
              'block size-full [mask-composite:intersect] [mask-image:linear-gradient(90deg,transparent,black_20%,black_80%,transparent),linear-gradient(180deg,black_70%,transparent)]',
              !rendered && 'invisible',
            )}
          />
        </div>
        {!rendered && (
          <div className="pointer-events-none absolute inset-x-0 bottom-[10%] flex justify-around">
            <Image
              data-vinyl-cover
              src={other.cover}
              alt=""
              draggable={false}
              className="pointer-events-auto w-[19%] -rotate-[7deg]"
            />
            <Image
              data-vinyl-cover
              src={other.cover}
              alt=""
              draggable={false}
              className="pointer-events-auto w-[19%] rotate-[7deg]"
            />
          </div>
        )}
        {vinylRecords.map((record, index) => {
          const option = providers.find(({ value }) => value === record.provider);
          return (
            option && (
              <button
                type="button"
                key={record.provider}
                aria-pressed={index === selected}
                aria-label={`切换至 ${option.label}`}
                disabled={disabled || option.disabled}
                className="sr-only"
                onClick={() => select(index)}
              />
            )
          );
        })}
      </fieldset>
    </div>
  );
});
