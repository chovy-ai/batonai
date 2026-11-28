import { memo, type ReactNode, useEffect, useRef, useState } from 'react';
import { useContainerWidth } from '../../hooks/use-container-width';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { useAppShellContext } from '../app-shell/app-shell-context';
import { Sheet } from '../sheet/sheet';
import { DetailInspectorOverlay } from './detail-inspector-overlay';
import { DetailInspectorPane } from './detail-inspector-pane';
import { DetailReadingBody } from './detail-reading-body';
import {
  clampInspectorWidth,
  defaultInspectorPanelWidth,
  InspectorResizeHandle,
} from './inspector-resize-handle';
import { useInspectorFocus } from './use-inspector-focus';

const wideBreakpoint = 1200;
const compactBreakpoint = 768;
const bodyBehavior = {
  fill: 'flex flex-col overflow-hidden',
  reading: 'baton-scrollbar overflow-y-auto overscroll-contain',
};
type DetailMode = 'wide' | 'medium' | 'compact';

function getDetailMode(width: number): DetailMode {
  return width >= wideBreakpoint ? 'wide' : width >= compactBreakpoint ? 'medium' : 'compact';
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
  inspectorExpanded?: boolean;
  defaultInspectorOpen?: boolean;
  onInspectorOpenChange?: (open: boolean) => void;
  inspectorWidth?: number;
  defaultInspectorWidth?: number;
  onInspectorWidthChange?: (width: number) => void;
  inspectorPadding?: 'default' | 'none';
  inspectorDivider?: 'overlay' | 'inline';
  inspectorSurface?: 'sidebar' | 'canvas';
  header?: ReactNode | ((controls: DetailHeaderControls) => ReactNode);
  headerPlacement?: 'above' | 'content';
  readingSpacing?: 'default' | 'roomy';
  bodyAlignment?: 'start' | 'center';
  bodyLayout?: 'reading' | 'fill';
  initialWidth?: number;
}

export const DetailLayout = memo(function DetailLayout({
  children,
  inspector,
  inspectorTitle,
  inspectorOpen: controlledOpen,
  inspectorExpanded = false,
  defaultInspectorOpen = true,
  onInspectorOpenChange,
  inspectorWidth: controlledWidth,
  defaultInspectorWidth = defaultInspectorPanelWidth,
  onInspectorWidthChange,
  inspectorPadding = 'default',
  inspectorDivider = 'overlay',
  inspectorSurface = 'sidebar',
  header,
  headerPlacement = 'above',
  readingSpacing = 'default',
  bodyAlignment = 'start',
  bodyLayout = 'reading',
  initialWidth = 1280,
}: DetailLayoutProps) {
  const t = useTranslator(uiMessages);
  const resolvedInspectorTitle = inspectorTitle ?? t('detailInspectorTitle');
  const rootRef = useRef<HTMLDivElement>(null);
  const inspectorFocus = useInspectorFocus(rootRef);
  const shell = useAppShellContext();
  const measuredWidth = useContainerWidth(rootRef, initialWidth);
  const mode = getDetailMode(shell?.shellWidth ?? measuredWidth);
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

  const closeInspector = usePersistCallback(() => setOpen(false));
  useEffect(() => {
    const prev = previousMode.current;
    previousMode.current = mode;
    if (prev !== mode && mode !== 'wide') {
      setTransientOpen(false);
    }
  }, [mode]);
  const hasInspector = Boolean(inspector);
  const expanded = hasInspector && open && inspectorExpanded;
  const width = expanded ? '100%' : panelWidth;
  const pageHeader =
    typeof header === 'function'
      ? header({ inspectorOpen: open, setInspectorOpen: setOpen })
      : header;
  const headerBesideInspector = headerPlacement === 'content' && mode === 'wide' && !expanded;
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
        <div className={cn('flex min-w-0 flex-1 flex-col', expanded && 'hidden')} inert={expanded}>
          {headerBesideInspector && pageHeader}
          <div
            data-slot="detail-body"
            className={cn(
              'min-h-0 min-w-0 flex-1',
              bodyBehavior[bodyLayout],
              bodyAlignment === 'center' && 'grid place-items-center',
              readingSpacing === 'roomy' && 'px-4 py-6 md:px-8 md:py-8',
            )}
          >
            {bodyLayout === 'fill' ? (
              children
            ) : (
              <DetailReadingBody spacing={readingSpacing}>{children}</DetailReadingBody>
            )}
          </div>
        </div>
        {hasInspector && mode === 'wide' && (
          <>
            {open && !expanded && (
              <InspectorResizeHandle
                inline={inspectorDivider === 'inline'}
                width={panelWidth}
                label={t('detailInspectorResize', { title: resolvedInspectorTitle })}
                onWidthChange={setPanelWidth}
              />
            )}
            <DetailInspectorPane
              title={resolvedInspectorTitle}
              width={width}
              open={open}
              padding={inspectorPadding}
              surface={inspectorSurface}
            >
              {inspector}
            </DetailInspectorPane>
          </>
        )}
        {hasInspector && mode === 'medium' && open && (
          <DetailInspectorOverlay
            title={resolvedInspectorTitle}
            width={width}
            onClose={closeInspector}
          >
            {inspector}
          </DetailInspectorOverlay>
        )}
        {hasInspector && mode === 'compact' && (
          <Sheet
            {...inspectorFocus}
            open={open}
            onOpenChange={setOpen}
            title={resolvedInspectorTitle}
          >
            {inspector}
          </Sheet>
        )}
      </div>
    </div>
  );
});
