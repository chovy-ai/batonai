import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Kbd } from '../kbd/kbd';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { ComposerActionIcon } from './composer-action-icon';

export interface ComposerAction {
  label: string;
  onActivate: () => void;
  status: 'ready' | 'pending' | 'disabled';
  disabledReason?: string;
  intent?: 'send' | 'stop' | 'save';
}

export const composerSubmitKeys = ['Mod', 'Enter'] as const;

function actionButtonAppearance(
  primary: boolean,
  pill: boolean,
  iconOnly: boolean,
  saving: boolean,
) {
  const size = iconOnly ? 'icon-sm' : pill || saving ? 'xs' : 'sm';
  const variant = primary || saving ? 'default' : pill ? 'pill' : 'outline';
  const shape = iconOnly || pill || saving ? 'pill' : 'default';
  return { size, variant, shape } as const;
}

function ariaShortcut(shortcut: readonly string[] | undefined): string | undefined {
  const chord = shortcut?.join('+');
  return chord?.includes('Mod')
    ? `${chord.replace('Mod', 'Meta')} ${chord.replace('Mod', 'Control')}`
    : chord;
}

export const ComposerActionButton = memo(function ComposerActionButton({
  action,
  descriptionId,
  primary = false,
  comment = false,
  iconOnly: requestedIconOnly = false,
  pill = false,
  shortcut,
  alternate,
  alternateShortcut,
}: {
  action: ComposerAction;
  descriptionId: string;
  primary?: boolean;
  comment?: boolean;
  iconOnly?: boolean;
  pill?: boolean;
  shortcut?: readonly string[];
  alternate?: ComposerAction;
  alternateShortcut?: readonly string[];
}) {
  const saving = action.intent === 'save';
  const iconOnly = requestedIconOnly && !saving;
  const ready = action.status === 'ready';
  const pending = action.status === 'pending';
  const appearance = actionButtonAppearance(primary, pill, iconOnly, saving);

  const activate = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    // A second click can arrive after the previous action's button has changed intent.
    if (event.detail > 1) {
      return;
    }
    if (alternate?.status === 'ready' && (event.metaKey || event.ctrlKey)) {
      alternate.onActivate();
      return;
    }
    action.onActivate();
  });
  const button = (
    <Button
      {...appearance}
      disabled={!ready}
      aria-label={iconOnly ? action.label : undefined}
      aria-busy={pending || undefined}
      aria-describedby={!ready && action.disabledReason ? descriptionId : undefined}
      aria-keyshortcuts={ready ? ariaShortcut(shortcut) : undefined}
      onClick={activate}
    >
      <ComposerActionIcon
        pending={pending}
        stopping={action.intent === 'stop'}
        primary={(primary || action.intent === 'stop') && !saving}
        comment={comment}
      />
      {!iconOnly && action.label}
    </Button>
  );
  if (!iconOnly && !shortcut && !pill) {
    return button;
  }
  return (
    <TooltipProvider>
      <Tooltip
        content={
          <span className="grid gap-1">
            <span className="inline-flex items-center gap-2">
              {action.label}
              {shortcut && <Kbd keys={shortcut} />}
            </span>
            {alternate && (
              <span className="inline-flex items-center gap-2">
                {alternate.label}
                {alternateShortcut && <Kbd keys={alternateShortcut} />}
              </span>
            )}
          </span>
        }
      >
        <span
          className={cn(
            'inline-flex',
            saving &&
              '[&>button]:h-7 [&>button]:min-w-16.5 [&>button]:gap-1 [&>button]:px-2.5 [&>button]:text-caption [&>button]:font-semibold',
            !saving &&
              !iconOnly &&
              pill &&
              '[&>button]:h-6.5 [&>button]:bg-selection [&>button]:px-3.5 [&>button]:ring-shadow forced-colors:[&>button]:border forced-colors:[&>button]:border-border',
            iconOnly &&
              '[&>button]:size-7.5 [&>button:disabled]:bg-primary [&>button:disabled]:text-primary-foreground [&>button:disabled]:opacity-40',
            comment &&
              'inline-flex [&>button]:size-7.5 [&>button]:bg-primary [&>button:disabled]:bg-primary [&>button:disabled]:opacity-40 [&>button]:text-primary-foreground [&>button:disabled]:text-primary-foreground [&_svg]:size-4',
          )}
        >
          {button}
        </span>
      </Tooltip>
    </TooltipProvider>
  );
});
