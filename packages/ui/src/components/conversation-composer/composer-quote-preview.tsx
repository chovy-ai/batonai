import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, ChevronUp, Quote, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';

export const ComposerQuotePreview = memo(function ComposerQuotePreview({
  text,
  source,
  onRemove,
}: {
  text: string;
  source?: string;
  onRemove?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const toggle = usePersistCallback(() => setExpanded(!expanded));
  return (
    <div className="grid min-w-0 gap-1 rounded-md border border-border bg-muted px-2 py-1">
      <div className="flex min-w-0 items-center gap-1">
        <Quote size={14} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        <p className="min-w-0 flex-1 truncate text-caption font-medium">
          {source ? `引用 · ${source}` : '引用'}
        </p>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={expanded ? '收起引用' : '展开引用'}
          aria-expanded={expanded}
          onClick={toggle}
        >
          {expanded ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
        </Button>
        {onRemove && (
          <Button variant="ghost" size="icon-xs" aria-label="移除引用" onClick={onRemove}>
            <X aria-hidden="true" />
          </Button>
        )}
      </div>
      <blockquote
        className={cn(
          'min-w-0 break-words whitespace-pre-wrap text-caption text-muted-foreground',
          expanded ? 'baton-scrollbar max-h-40 overflow-auto' : 'line-clamp-2',
        )}
      >
        {text}
      </blockquote>
    </div>
  );
});
