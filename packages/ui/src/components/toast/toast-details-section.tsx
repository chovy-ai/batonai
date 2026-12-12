import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronDown, ChevronUp } from '../../icons';

export const ToastDetailsSection = memo(function ToastDetailsSection({
  details,
}: {
  readonly details: string;
}) {
  const t = useTranslator(uiMessages);
  const [expanded, setExpanded] = useState(false);
  const handleToggleDetails = usePersistCallback(() => {
    setExpanded((prev) => !prev);
  });

  return (
    <div className="min-w-0">
      <button
        type="button"
        aria-expanded={expanded}
        className="inline-flex cursor-pointer items-center gap-1 rounded-md py-0.5 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        onClick={handleToggleDetails}
      >
        {expanded ? (
          <ChevronUp className="size-3.5 shrink-0 opacity-80" />
        ) : (
          <ChevronDown className="size-3.5 shrink-0 opacity-80" />
        )}
        {expanded ? t('hideDetails') : t('showDetails')}
      </button>
      {expanded ? (
        <pre className="mt-1.5 max-h-40 select-text overflow-auto rounded-md border bg-muted/60 p-2 font-mono text-2xs text-foreground">
          {details}
        </pre>
      ) : null}
    </div>
  );
});
