import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { memo } from 'react';
import { cn } from '../../lib/cn';
import { forcedColorsHighlightClassName } from './menu-shared';

export const MenuCheckboxItem = memo(function MenuCheckboxItem({
  className,
  children,
  checked,
  variant = 'default',
  indicatorPlacement = 'start',
  ...props
}: MenuPrimitive.CheckboxItem.Props & {
  variant?: 'default' | 'icon' | 'switch';
  indicatorPlacement?: 'start' | 'end';
}) {
  const trailingIndicator = variant !== 'switch' && indicatorPlacement === 'end';
  return (
    <MenuPrimitive.CheckboxItem
      checked={checked}
      className={cn(
        "grid min-h-8 in-data-[side=none]:min-w-[calc(var(--anchor-width)+1.25rem)] cursor-pointer items-center gap-2 rounded-sm py-1 ps-2 text-base text-foreground outline-none data-disabled:pointer-events-none data-disabled:cursor-not-allowed data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:opacity-64 sm:min-h-7 sm:text-sm [&_svg:not([class*='size-'])]:size-4.5 sm:[&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        variant === 'switch'
          ? 'grid-cols-[1fr_auto] gap-4 pe-1.5'
          : trailingIndicator
            ? 'grid-cols-[minmax(0,1fr)_1rem] gap-3 pe-2'
            : 'grid-cols-[1rem_minmax(0,1fr)] pe-4',
        variant === 'icon' && !trailingIndicator && 'grid-cols-[0.625rem_minmax(0,1fr)]',
        className,
        forcedColorsHighlightClassName,
      )}
      data-slot="menu-checkbox-item"
      {...props}
    >
      {variant === 'switch' ? (
        <>
          <span className="col-start-1">{children}</span>
          <MenuPrimitive.CheckboxItemIndicator
            className="inset-shadow-[0_1px_--theme(--color-black/4%)] inline-flex h-[calc(var(--thumb-size)+2px)] w-[calc(var(--thumb-size)*2-2px)] shrink-0 items-center rounded-full p-px outline-none transition-[background-color,box-shadow] duration-200 [--thumb-size:--spacing(4)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background data-checked:bg-primary data-unchecked:bg-input data-disabled:opacity-64 sm:[--thumb-size:--spacing(3)]"
            keepMounted
          >
            <span className="pointer-events-none block aspect-square h-full in-[[data-slot=menu-checkbox-item][data-checked]]:origin-[var(--thumb-size)_50%] origin-left in-[[data-slot=menu-checkbox-item][data-checked]]:translate-x-[calc(var(--thumb-size)-4px)] in-[[data-slot=menu-checkbox-item]:active]:not-data-disabled:scale-x-110 rounded-full bg-background shadow-sm/5 [transition:translate_.15s,border-radius_.15s,scale_.1s_.1s,transform-origin_.15s]" />
          </MenuPrimitive.CheckboxItemIndicator>
        </>
      ) : (
        <>
          <MenuPrimitive.CheckboxItemIndicator
            className={cn(
              trailingIndicator ? 'col-start-2 flex items-center justify-center' : 'col-start-1',
              variant === 'icon' && !trailingIndicator && '-mx-0.5',
            )}
          >
            <svg
              aria-hidden="true"
              className={variant === 'icon' ? 'size-3.5' : undefined}
              fill="none"
              height="24"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.75"
              viewBox="0 0 24 24"
              width="24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path d="M5.252 12.7 10.2 18.63 18.748 5.37" />
            </svg>
          </MenuPrimitive.CheckboxItemIndicator>
          <span className={trailingIndicator ? 'col-start-1 row-start-1' : 'col-start-2'}>
            {children}
          </span>
        </>
      )}
    </MenuPrimitive.CheckboxItem>
  );
});
