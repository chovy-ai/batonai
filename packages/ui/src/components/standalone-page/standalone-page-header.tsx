import { memo, type ReactNode } from 'react';

export interface StandalonePageHeaderProps {
  readonly brand?: ReactNode;
  readonly context?: ReactNode;
  readonly title: ReactNode;
  readonly description: ReactNode;
}

export const StandalonePageHeader = memo(function StandalonePageHeader({
  brand,
  context,
  title,
  description,
}: StandalonePageHeaderProps) {
  return (
    <>
      {brand || context ? (
        <div
          data-slot="standalone-page-header-meta"
          className="mb-6 flex w-full items-baseline justify-between gap-3 text-muted-foreground"
        >
          {brand ? (
            <span className="flex items-baseline gap-1.5 text-lg font-medium tracking-tight text-foreground">
              {brand}
            </span>
          ) : null}
          {context ? <span className="text-sm">{context}</span> : null}
        </div>
      ) : null}
      <h1 className="text-xl leading-tight font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>
    </>
  );
});
