import { DropdownMenu as Primitive } from 'radix-ui';
import { memo, type ReactNode, useMemo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Check, ChevronDown } from '../../icons';
import { cn } from '../../lib/cn';
import { taskTextWidth } from '../kanban/task-text-width';
import { floatingMenuStyle, menuItemStyle } from '../shared/overlay-styles';

export interface PageHeaderScopeOption {
  value: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface PageHeaderScope {
  value: string;
  options: readonly PageHeaderScopeOption[];
  onValueChange: (value: string) => void;
  /** Accessible name for the scope switcher trigger. Defaults to '切换范围'. */
  label?: string;
}

export const PageHeaderScopeSwitcher = memo(function PageHeaderScopeSwitcher({
  title,
  icon,
  scope,
  compact = false,
}: {
  title: string;
  icon?: ReactNode;
  scope: PageHeaderScope;
  compact?: boolean;
}) {
  const t = useTranslator(uiMessages);
  const titleDimensions = useMemo(
    () => (compact ? { minWidth: taskTextWidth(title, 14.5) } : undefined),
    [compact, title],
  );
  const triggerLabel = scope.label
    ? t('actionColonTarget', { action: scope.label, target: title })
    : t('pageHeaderSwitchScope', { title });

  return (
    <h1 className="flex min-w-0">
      <Primitive.Root>
        <Primitive.Trigger asChild>
          <button
            type="button"
            aria-label={triggerLabel}
            data-slot="page-header-scope"
            className="-ml-1.5 inline-flex h-(--baton-control-height-sm) min-w-0 items-center gap-2 rounded-md px-1.5 text-task-section font-medium text-foreground motion-safe:transition-colors hover:bg-muted outline-none focus-visible:ring-shadow-task-selection data-[state=open]:bg-muted"
          >
            {icon && (
              <span aria-hidden="true" className="shrink-0 text-muted-foreground [&>svg]:size-4">
                {icon}
              </span>
            )}
            <span className="truncate text-left" style={titleDimensions}>
              {title}
            </span>
            <ChevronDown
              size={12}
              strokeWidth={compact ? 1.85 : undefined}
              aria-hidden="true"
              className="-ml-0.75 shrink-0 text-muted-foreground"
            />
          </button>
        </Primitive.Trigger>
        <Primitive.Portal>
          <Primitive.Content
            align="start"
            sideOffset={6}
            collisionPadding={8}
            data-slot="page-header-scope-menu"
            className={cn(
              floatingMenuStyle,
              'baton-scrollbar max-h-(--radix-dropdown-menu-content-available-height) min-w-44 overflow-y-auto overscroll-contain',
            )}
          >
            <Primitive.RadioGroup value={scope.value} onValueChange={scope.onValueChange}>
              {scope.options.map((option) => (
                <Primitive.RadioItem
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className={cn(
                    menuItemStyle,
                    'data-[state=checked]:bg-selection data-[state=checked]:font-medium data-[state=checked]:data-highlighted:bg-selection-hover',
                  )}
                >
                  {option.icon && (
                    <span aria-hidden="true" className="shrink-0 [&>svg]:size-3.5">
                      {option.icon}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  <Primitive.ItemIndicator className="ml-auto shrink-0">
                    <Check size={14} aria-hidden="true" />
                  </Primitive.ItemIndicator>
                </Primitive.RadioItem>
              ))}
            </Primitive.RadioGroup>
          </Primitive.Content>
        </Primitive.Portal>
      </Primitive.Root>
    </h1>
  );
});
