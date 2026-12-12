import { memo, type ReactNode, useId, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { Popover } from '../popover/popover';
import { Spinner } from '../spinner/spinner';

export interface PropertyEditorControls {
  readonly close: () => void;
}

export interface PropertyRowProps {
  label: string;
  density?: 'default' | 'compact' | 'inspector';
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

const rowAppearance = {
  inspector: {
    columns: 'grid-cols-[82px_minmax(0,1fr)] gap-0',
    trigger: 'max-w-full',
    align: 'start',
    sideOffset: 2,
  },
  default: {
    columns: 'grid-cols-[minmax(5.5rem,7rem)_minmax(0,1fr)] gap-2',
    trigger: 'w-full',
    align: 'end',
    sideOffset: undefined,
  },
  compact: {
    columns: 'grid-cols-[3.5rem_minmax(0,1fr)] gap-1',
    trigger: 'max-w-full',
    align: 'start',
    sideOffset: 2,
  },
} as const;

export const PropertyRow = memo(function PropertyRow({
  label,
  density = 'default',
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
  const t = useTranslator(uiMessages);
  const appearance = rowAppearance[density];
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
            <span className="sr-only">{t('propertyRowUnset')}</span>
          </>
        ) : (
          value
        )}
      </span>
      {saving && (
        <span className="shrink-0" role="status">
          <Spinner size="sm" />
          <span className="sr-only">{t('saving')}</span>
        </span>
      )}
    </>
  );

  const interactive = Boolean(editor) && !readOnly;

  return (
    <div
      data-slot="property-row"
      className={cn(
        'grid items-start py-0.5',
        density === 'inspector' ? 'px-5' : 'px-2',
        appearance.columns,
      )}
    >
      <dt id={labelId} className="truncate text-label leading-8 text-muted-foreground">
        {label}
      </dt>
      <dd className="min-w-0">
        {interactive ? (
          <Popover
            open={open}
            onOpenChange={setOpen}
            label={editorLabel ?? t('propertyRowEdit', { label })}
            align={appearance.align}
            sideOffset={appearance.sideOffset}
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
                  'flex min-h-8 items-center gap-1.5 rounded-md px-2 py-1 text-left text-label text-foreground motion-safe:transition-colors',
                  appearance.trigger,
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
        {error && (
          <p id={errorId} role="alert" className="mt-1 px-2 text-caption text-destructive">
            {error}
          </p>
        )}
      </dd>
    </div>
  );
});
