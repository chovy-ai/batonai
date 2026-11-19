import { memo, type ReactNode, useId, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Popover } from '../popover/popover';
import { Spinner } from '../spinner/spinner';

export interface PropertyEditorControls {
  readonly close: () => void;
}

export interface PropertyRowProps {
  label: string;
  /** Display value. Empty (`null`, `undefined`, `''`, or whitespace) renders `—`. */
  value?: ReactNode;
  icon?: ReactNode;
  /** Popover editor content for immediate-save inline editing. Omit for display-only rows. */
  editor?: ReactNode | ((controls: PropertyEditorControls) => ReactNode);
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Read-only page mode: renders plain text value without interactive button or disabled chrome. */
  readOnly?: boolean;
  disabled?: boolean;
  saving?: boolean;
  error?: string;
  editorLabel?: string;
  editorPadding?: 'none' | 'default';
}

function isEmptyValue(value: ReactNode): boolean {
  if (value === undefined || value === null || value === false) {
    return true;
  }
  return typeof value === 'string' && value.trim() === '';
}

export const PropertyRow = memo(function PropertyRow({
  label,
  value,
  icon,
  editor,
  open: controlledOpen,
  onOpenChange,
  readOnly = false,
  disabled = false,
  saving = false,
  error,
  editorLabel,
  editorPadding = 'none',
}: PropertyRowProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const id = useId();
  const labelId = `${id}-label`;
  const valueId = `${id}-value`;
  const errorId = error ? `${id}-error` : undefined;

  const setOpen = usePersistCallback((next: boolean) => {
    if (disabled || readOnly) {
      return;
    }
    if (controlledOpen === undefined) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
  });

  const close = usePersistCallback(() => {
    setOpen(false);
  });

  const empty = isEmptyValue(value);
  const valueContent = (
    <>
      {icon && (
        <span aria-hidden="true" className="shrink-0 text-muted-foreground [&>svg]:size-3.5">
          {icon}
        </span>
      )}
      <span
        id={valueId}
        className={cn('min-w-0 flex-1 truncate', empty && 'text-muted-foreground')}
      >
        {empty ? (
          <>
            <span aria-hidden="true">—</span>
            <span className="sr-only">未设置</span>
          </>
        ) : (
          value
        )}
      </span>
      {saving && (
        <span className="shrink-0" role="status">
          <Spinner size="sm" />
          <span className="sr-only">保存中…</span>
        </span>
      )}
    </>
  );

  const interactive = Boolean(editor) && !readOnly;

  return (
    <div data-slot="property-row" className="grid gap-1">
      <div className="grid grid-cols-[minmax(5.5rem,7rem)_minmax(0,1fr)] items-center gap-2 px-2 py-0.5">
        <dt id={labelId} className="truncate text-label text-muted-foreground">
          {label}
        </dt>
        <dd className="min-w-0">
          {interactive ? (
            <Popover
              open={open}
              onOpenChange={setOpen}
              label={editorLabel ?? `编辑${label}`}
              align="end"
              side="bottom"
              padding={editorPadding}
              trigger={
                <button
                  type="button"
                  disabled={disabled}
                  aria-busy={saving || undefined}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={errorId}
                  aria-labelledby={`${labelId} ${valueId}`}
                  className={cn(
                    'flex min-h-8 w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-label text-foreground motion-safe:transition-colors',
                    'hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[state=open]:bg-selection',
                    disabled && 'pointer-events-none opacity-50',
                  )}
                >
                  {valueContent}
                </button>
              }
            >
              {typeof editor === 'function' ? editor({ close }) : editor}
            </Popover>
          ) : (
            <div className="flex min-h-8 items-center gap-1.5 px-2 py-1 text-label text-foreground">
              {valueContent}
            </div>
          )}
        </dd>
      </div>
      {error && (
        <p id={errorId} role="alert" className="px-2 text-caption text-destructive">
          {error}
        </p>
      )}
    </div>
  );
});
