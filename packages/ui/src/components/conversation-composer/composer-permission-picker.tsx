import { RadioGroup as Primitive } from 'radix-ui';
import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Check, ChevronUp, ShieldCheck } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Popover } from '../popover/popover';
import type { ComposerSelection } from './conversation-composer-types';

export interface ComposerPermissionPickerProps {
  readonly selection?: ComposerSelection;
  readonly readOnly: boolean;
  readonly align?: 'start' | 'end';
  readonly side?: 'top' | 'bottom';
}

/**
 * Two-line permission mode selector matching v26 panel 04:
 * trigger omits the chevron arrow and opens a titled popover with option descriptions.
 */
export const ComposerPermissionPicker = memo(function ComposerPermissionPicker({
  selection,
  readOnly,
  align = 'end',
  side = 'top',
}: ComposerPermissionPickerProps) {
  const t = useTranslator(uiMessages);
  const [open, setOpen] = useState(false);

  const pickOption = usePersistCallback((nextValue: string) => {
    if (!selection) {
      return;
    }
    if (nextValue !== selection.value) {
      selection.onValueChange(nextValue);
    }
    setOpen(false);
  });

  if (!selection) {
    return null;
  }

  const current = selection.options.find(({ value }) => value === selection.value);
  const currentLabel =
    selection.selectedLabel ??
    current?.selectedLabel ??
    current?.label ??
    t('composerPermissionDefaultLabel');
  const disabled = readOnly || Boolean(selection.disabled);

  const trigger = (
    <Button
      aria-label={t('composerPermissionAriaLabel', { label: currentLabel })}
      size="xs"
      variant="ghost"
      disabled={disabled}
      data-slot="composer-permission-trigger"
    >
      <span
        aria-hidden="true"
        className="flex size-3.5 shrink-0 items-center justify-center text-muted-foreground"
      >
        {current?.icon ?? <ShieldCheck className="size-3.5" />}
      </span>
      <span className="truncate text-stream-action font-normal text-muted-foreground">
        {currentLabel}
      </span>
      {side === 'top' && (
        <ChevronUp size={12} aria-hidden="true" className="shrink-0 text-muted-foreground/70" />
      )}
    </Button>
  );

  if (disabled) {
    return <div className="min-w-0 max-w-full [&>button]:gap-1.5 [&>button]:px-2">{trigger}</div>;
  }

  return (
    <div className="min-w-0 max-w-full [&>button]:gap-1.5 [&>button]:px-2">
      <Popover
        label={t('composerPermissionMode')}
        align={align}
        side={side}
        padding="none"
        open={open}
        onOpenChange={setOpen}
        trigger={trigger}
      >
        <div
          data-slot="composer-permission-panel"
          className="baton-conversation-chrome w-(--baton-width-permission-menu) max-w-(--radix-popover-content-available-width)"
        >
          <header className="flex h-9.5 items-center justify-between gap-2 ring-shadow-divider px-3.5">
            <span className="translate-y-[0.5px] text-stream-action font-medium text-muted-foreground">
              {t('composerPermissionMode')}
            </span>
            <span className="translate-y-[0.5px] truncate text-caption text-muted-foreground/80">
              {currentLabel}
            </span>
          </header>
          <Primitive.Root
            aria-label={t('composerPermissionMode')}
            value={selection.value}
            onValueChange={pickOption}
            className="grid gap-1 px-1.5 pt-1.5 pb-2"
          >
            {selection.options.map((option) => {
              const selected = option.value === selection.value;
              return (
                <Primitive.Item
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className={cn(
                    'flex h-12 w-full items-center gap-2 rounded-(--baton-radius-stream-control) px-2 py-1 text-start motion-safe:transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50',
                    selected ? 'bg-selection' : 'hover:bg-hover',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'flex size-4 shrink-0 items-center justify-center [&>svg]:size-4',
                      selected ? 'text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    {option.icon ?? <ShieldCheck />}
                  </span>
                  <span className="grid min-w-0 flex-1 -translate-y-px gap-0.5">
                    <span
                      className={cn(
                        'truncate text-stream-title leading-4.5 text-foreground',
                        selected ? 'font-medium' : 'font-normal',
                      )}
                    >
                      {option.label}
                    </span>
                    {option.description && (
                      <span className="text-caption leading-4 text-muted-foreground">
                        {option.description}
                      </span>
                    )}
                  </span>
                  <span className="flex size-4 shrink-0 items-center justify-center text-foreground">
                    {selected && <Check size={15} aria-hidden="true" />}
                  </span>
                </Primitive.Item>
              );
            })}
          </Primitive.Root>
        </div>
      </Popover>
    </div>
  );
});
