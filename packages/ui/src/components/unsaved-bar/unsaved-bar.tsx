import { memo } from 'react';
import { Button } from '../button/button';
import { Spinner } from '../spinner/spinner';

export interface UnsavedBarProps {
  count: number;
  busy?: boolean;
  onDiscard: () => void;
  onSave: () => void;
}

export const UnsavedBar = memo(function UnsavedBar({
  count,
  busy = false,
  onDiscard,
  onSave,
}: UnsavedBarProps) {
  if (count <= 0) {
    return null;
  }
  return (
    <div
      data-slot="unsaved-bar"
      className="pointer-events-none sticky bottom-3 z-20 flex justify-center px-3"
    >
      <section
        aria-label="未保存的改动"
        className="pointer-events-auto flex max-w-full flex-wrap items-center gap-2 rounded-xl border border-border bg-popover px-3 py-2 text-popover-foreground shadow-floating"
      >
        <span role="status" className="mr-2 text-label text-muted-foreground tabular-nums">
          {`已修改：${count} 个文件`}
        </span>
        <Button variant="ghost" size="sm" onClick={onDiscard} disabled={busy}>
          丢弃
        </Button>
        <Button size="sm" onClick={onSave} disabled={busy} aria-busy={busy}>
          {busy && <Spinner size="sm" />}
          保存修改
        </Button>
      </section>
    </div>
  );
});
