import { memo } from 'react';
import { Check, Save } from '../../icons';
import { Button } from '../button/button';
import { Spinner } from '../spinner/spinner';

export interface UnsavedBarProps {
  count: number;
  busy?: boolean;
  saved?: boolean;
  onDiscard: () => void;
  onSave: () => void;
}

export const UnsavedBar = memo(function UnsavedBar({
  count,
  busy = false,
  saved = false,
  onDiscard,
  onSave,
}: UnsavedBarProps) {
  const confirmed = count <= 0 && saved;
  if (count <= 0 && !confirmed) {
    return null;
  }
  return (
    <div
      data-slot="unsaved-bar"
      className="pointer-events-none sticky bottom-6 z-20 flex justify-center px-3"
    >
      <section
        aria-label={confirmed ? '文件修改' : '未保存的改动'}
        className="pointer-events-auto flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-popover px-2 py-1.5 text-popover-foreground shadow-floating forced-colors:border forced-colors:border-border"
      >
        <span
          role="status"
          className={
            confirmed
              ? 'sr-only'
              : 'mr-1 border-r border-border pr-2 pl-1 text-caption whitespace-nowrap text-muted-foreground tabular-nums'
          }
        >
          {confirmed ? '已保存修改' : `已修改：${count} 个文件`}
        </span>
        {!confirmed && (
          <Button variant="ghost" size="xs" onClick={onDiscard} disabled={busy}>
            丢弃
          </Button>
        )}
        <Button
          size="xs"
          variant={confirmed ? 'ghost' : 'default'}
          onClick={busy || confirmed ? undefined : onSave}
          aria-busy={busy}
          aria-disabled={busy || confirmed || undefined}
        >
          {busy ? (
            <Spinner size="sm" />
          ) : confirmed ? (
            <Check aria-hidden="true" />
          ) : (
            <Save aria-hidden="true" />
          )}
          {confirmed ? '已保存修改' : '保存修改'}
        </Button>
      </section>
    </div>
  );
});
