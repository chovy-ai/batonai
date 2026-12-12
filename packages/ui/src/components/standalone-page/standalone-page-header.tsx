import { memo, type ReactNode } from 'react';

export const StandalonePageHeader = memo(function StandalonePageHeader({
  context,
  title,
  description,
}: {
  readonly context?: ReactNode;
  readonly title: ReactNode;
  readonly description: ReactNode;
}) {
  return (
    <>
      {context ? (
        <div className="mb-4 flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
          <span>{context}</span>
        </div>
      ) : null}
      <h1 className="text-xl leading-tight font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>
    </>
  );
});
