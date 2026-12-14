import { Dialog as CommandDialogPrimitive } from '@base-ui/react/dialog';
import { type CSSProperties, memo, useMemo } from 'react';
import { cn } from '../../lib/cn';
import { useNativeTitlebarHeight } from '../../lib/window-controls-overlay';

export const CommandDialogViewport = memo(function CommandDialogViewport({
  className,
  ...props
}: CommandDialogPrimitive.Viewport.Props) {
  const nativeTitlebarHeight = useNativeTitlebarHeight();
  const titlebarStyle = useMemo(
    () =>
      ({
        '--command-titlebar-height': `${nativeTitlebarHeight}px`,
      }) as CSSProperties,
    [nativeTitlebarHeight],
  );
  return (
    <CommandDialogPrimitive.Viewport
      className={cn(
        'pointer-events-none fixed inset-0 z-50 flex flex-col items-center px-4 [-webkit-app-region:no-drag] pt-[max(--spacing(4),4vh,calc(var(--command-titlebar-height)+--spacing(2)))] pb-[max(--spacing(4),4vh)] sm:pt-[max(min(25vh,calc(90vh-26.25rem)),10vh,calc(var(--command-titlebar-height)+--spacing(2)))] sm:pb-[10vh]',
        className,
      )}
      data-slot="command-dialog-viewport"
      style={titlebarStyle}
      {...props}
    />
  );
});
