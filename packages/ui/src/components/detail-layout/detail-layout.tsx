import { memo, type ReactNode, useEffect, useRef, useState } from 'react';
import { useContainerWidth } from '../../hooks/use-container-width';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { useAppShellContext } from '../app-shell/app-shell-context';
import { Sheet } from '../sheet/sheet';
import { DetailInspectorOverlay } from './detail-inspector-overlay';
import {
  clampInspectorWidth,
  defaultInspectorPanelWidth,
  InspectorResizeHandle,
} from './inspector-resize-handle';
import { useInspectorFocus } from './use-inspector-focus';

const wideBreakpoint = 1200;
const compactBreakpoint = 768;
type DetailMode = 'wide' | 'medium' | 'compact';

function getDetailMode(width: number): DetailMode {
  if (width >= wideBreakpoint) {
    return 'wide';
  }
  if (width >= compactBreakpoint) {
    return 'medium';
  }
  return 'compact';
}

export interface DetailHeaderControls {
  readonly inspectorOpen: boolean;
  readonly setInspectorOpen: (open: boolean) => void;
}

export interface DetailLayoutProps {
  children: ReactNode;
  inspector?: ReactNode;
  inspectorTitle?: string;
  inspectorOpen?: boolean;
  defaultInspectorOpen?: boolean;
  onInspectorOpenChange?: (open: boolean) => void;
  inspectorWidth?: number;
  defaultInspectorWidth?: number;
  onInspectorWidthChange?: (width: number) => void;
  /** Optional header slot rendered above the split body (e.g. PageHeader + Banner). */
  header?: ReactNode | ((controls: DetailHeaderControls) => ReactNode);
  headerPlacement?: 'above' | 'content';
  readingSpacing?: 'default' | 'roomy';
  bodyAlignment?: 'start' | 'center';
  /** Fallback width before ResizeObserver runs (useful for SSR/tests). Default 1280. */
  initialWidth?: number;
}

export const DetailLayout = memo(function DetailLayout({
  children,
  inspector,
  inspectorTitle = '属性',
  inspectorOpen: controlledOpen,
  defaultInspectorOpen = true,
  onInspectorOpenChange,
  inspectorWidth: controlledWidth,
  defaultInspectorWidth = defaultInspectorPanelWidth,
  onInspectorWidthChange,
  header,
  headerPlacement = 'above',
  readingSpacing = 'default',
  bodyAlignment = 'start',
  initialWidth = 1280,
}: DetailLayoutProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inspectorFocus = useInspectorFocus(rootRef);
  const shell = useAppShellContext();
  const measuredWidth = useContainerWidth(rootRef, initialWidth);
  const mode = getDetailMode(shell ? shell.shellWidth : measuredWidth);
  const [wideOpen, setWideOpen] = useState(defaultInspectorOpen);
  const [transientOpen, setTransientOpen] = useState(false);
  const [uncontrolledWidth, setUncontrolledWidth] = useState(() =>
    clampInspectorWidth(defaultInspectorWidth),
  );
  const previousMode = useRef<DetailMode>(mode);

  const open = controlledOpen ?? (mode === 'wide' ? wideOpen : transientOpen);
  const panelWidth = clampInspectorWidth(controlledWidth ?? uncontrolledWidth);
  const setOpen = usePersistCallback((next: boolean) => {
    if (controlledOpen === undefined) {
      if (mode === 'wide') {
        setWideOpen(next);
      } else {
        setTransientOpen(next);
      }
    }
    onInspectorOpenChange?.(next);
  });

  const setPanelWidth = usePersistCallback((next: number) => {
    const clamped = clampInspectorWidth(next);
    if (controlledWidth === undefined) {
      setUncontrolledWidth(clamped);
    }
    onInspectorWidthChange?.(clamped);
  });

  const closeInspector = usePersistCallback(() => {
    setOpen(false);
  });

  useEffect(() => {
    const prev = previousMode.current;
    previousMode.current = mode;
    if (prev !== mode && mode !== 'wide') {
      setTransientOpen(false);
    }
  }, [mode]);

  const hasInspector = Boolean(inspector);
  const pageHeader =
    typeof header === 'function'
      ? header({ inspectorOpen: open, setInspectorOpen: setOpen })
      : header;
  const headerBesideInspector = headerPlacement === 'content' && mode === 'wide';
  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      data-slot="detail-layout"
      data-mode={mode}
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-card text-card-foreground"
    >
      {!headerBesideInspector && pageHeader}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-w-0 flex-1 flex-col">
          {headerBesideInspector && pageHeader}
          <div
            data-slot="detail-body"
            className={cn(
              'baton-scrollbar min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain',
              bodyAlignment === 'center' && 'grid place-items-center',
              readingSpacing === 'roomy' && 'px-4 py-6 md:px-8 md:py-8',
            )}
          >
            <div
              className={cn(
                'mx-auto w-full max-w-(--baton-reading-width)',
                readingSpacing === 'default' && 'px-(--baton-page-padding-x) py-6',
              )}
            >
              {children}
            </div>
          </div>
        </div>
        {hasInspector && mode === 'wide' && (
          <>
            {open && (
              <InspectorResizeHandle
                width={panelWidth}
                label={`调整${inspectorTitle}面板宽度`}
                onWidthChange={setPanelWidth}
              />
            )}
            <aside
              data-slot="detail-inspector"
              data-collapsed={!open || undefined}
              aria-label={inspectorTitle}
              aria-hidden={!open || undefined}
              inert={!open}
              style={{ width: open ? panelWidth : 0 }}
              className={cn(
                'flex h-full shrink-0 flex-col overflow-hidden bg-card motion-safe:transition-[width,opacity] motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel',
                open ? 'opacity-100' : 'opacity-0',
              )}
            >
              <div
                style={{ width: panelWidth }}
                className="baton-scrollbar flex h-full min-h-0 flex-col overflow-y-auto overscroll-contain p-3"
              >
                {inspector}
              </div>
            </aside>
          </>
        )}
        {hasInspector && mode === 'medium' && open && (
          <DetailInspectorOverlay
            title={inspectorTitle}
            width={panelWidth}
            onClose={closeInspector}
          >
            {inspector}
          </DetailInspectorOverlay>
        )}
        {hasInspector && mode === 'compact' && (
          <Sheet {...inspectorFocus} open={open} onOpenChange={setOpen} title={inspectorTitle}>
            {inspector}
          </Sheet>
        )}
      </div>
    </div>
  );
});
