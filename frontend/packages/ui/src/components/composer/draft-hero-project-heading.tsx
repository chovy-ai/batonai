import { memo, type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { observeResize } from '../../lib/observe-resize';

const PROJECT_SLOT = '\uE000';

export interface DraftHeroProjectHeadingProps {
  readonly projectName: string;
  readonly template: string;
  readonly fallbackHeading: string;
  readonly children: ReactNode;
}

export const DraftHeroProjectHeading = memo(function DraftHeroProjectHeading({
  projectName,
  template,
  fallbackHeading,
  children,
}: DraftHeroProjectHeadingProps) {
  const [before = '', after = ''] = template.replace('{project}', PROJECT_SLOT).split(PROJECT_SLOT);
  const buildIn = before.trim();
  const buildInSuffix = after.trimEnd();
  const containerRef = useRef<HTMLDivElement>(null);
  const inlineRef = useRef<HTMLSpanElement>(null);
  const [fitsInline, setFitsInline] = useState(false);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const inline = inlineRef.current;
    if (!container || !inline) {
      return;
    }
    const update = () => {
      const containerWidth = container.getBoundingClientRect().width;
      const inlineWidth = inline.getBoundingClientRect().width;
      setFitsInline(containerWidth > 0 && inlineWidth <= containerWidth);
    };
    update();
    return observeResize([container, inline], update);
  }, []);

  return (
    <div ref={containerRef} className="group/draft-hero relative w-full" data-inline={fitsInline}>
      <span
        aria-hidden="true"
        className="pointer-events-none invisible absolute inset-x-0 top-0 h-0 overflow-hidden"
      >
        <span
          ref={inlineRef}
          className="flex w-max items-baseline gap-2 whitespace-nowrap font-normal text-3xl tracking-tight"
        >
          <span>{buildIn}</span>
          <span>
            <span className="font-medium">{projectName}</span>
            {buildInSuffix}
          </span>
        </span>
      </span>
      <h1 className="flex w-full flex-col items-center justify-center gap-2 text-center font-normal text-2xl text-foreground tracking-tight sm:text-3xl lg:group-data-[inline=true]/draft-hero:flex-row">
        <span className="max-w-full lg:group-data-[inline=true]/draft-hero:shrink-0 [@media(max-height:28rem)]:sr-only">
          <span className="lg:group-data-[inline=true]/draft-hero:hidden">{fallbackHeading}</span>
          <span className="hidden lg:group-data-[inline=true]/draft-hero:inline">{buildIn}</span>
        </span>
        <span className="flex min-w-0 max-w-full items-baseline justify-center text-base tracking-normal lg:group-data-[inline=true]/draft-hero:text-3xl lg:group-data-[inline=true]/draft-hero:tracking-tight">
          <span className="min-w-0">{children}</span>
          <span className="hidden shrink-0 whitespace-pre lg:group-data-[inline=true]/draft-hero:inline [@media(max-height:28rem)]:sr-only">
            {buildInSuffix}
          </span>
        </span>
      </h1>
    </div>
  );
});
