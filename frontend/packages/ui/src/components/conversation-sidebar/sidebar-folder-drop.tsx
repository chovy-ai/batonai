import { memo, type ReactNode, useEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { FolderPlus } from '../../icons';

export interface SidebarFolderDropProps {
  readonly dropLabel: string;
  readonly forceActive?: boolean;
  readonly onDropFiles?: (files: readonly File[]) => void;
  readonly children: ReactNode;
}

function isFileDrag(event: DragEvent): boolean {
  return Boolean(event.dataTransfer?.types.includes('Files'));
}

export const SidebarFolderDrop = memo(function SidebarFolderDrop({
  dropLabel,
  forceActive = false,
  onDropFiles,
  children,
}: SidebarFolderDropProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(false);
  const showOverlay = forceActive || active;

  const handleDragOver = usePersistCallback((event: DragEvent) => {
    if (!onDropFiles || !isFileDrag(event)) {
      return;
    }
    if (event.defaultPrevented) {
      setActive(false);
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }
    setActive(true);
  });

  const handleDragLeave = usePersistCallback((event: DragEvent) => {
    if (!isFileDrag(event)) {
      return;
    }
    const related = event.relatedTarget;
    if (related instanceof Node && containerRef.current?.contains(related)) {
      return;
    }
    setActive(false);
  });

  const handleDrop = usePersistCallback((event: DragEvent) => {
    if (!onDropFiles || !isFileDrag(event)) {
      return;
    }
    const claimed = event.defaultPrevented;
    event.preventDefault();
    setActive(false);
    if (claimed) {
      return;
    }
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length > 0) {
      onDropFiles(files);
    }
  });

  useEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }
    element.addEventListener('dragenter', handleDragOver);
    element.addEventListener('dragover', handleDragOver);
    element.addEventListener('dragleave', handleDragLeave);
    element.addEventListener('drop', handleDrop);
    return () => {
      element.removeEventListener('dragenter', handleDragOver);
      element.removeEventListener('dragover', handleDragOver);
      element.removeEventListener('dragleave', handleDragLeave);
      element.removeEventListener('drop', handleDrop);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-slot="sidebar-folder-drop"
      data-drag-active={showOverlay || undefined}
      className="relative flex min-h-0 flex-1 flex-col"
    >
      {children}
      {showOverlay ? (
        <div
          aria-hidden
          data-slot="sidebar-folder-drop-overlay"
          className="pointer-events-none absolute inset-1.5 z-30 flex flex-col items-center justify-center gap-2 rounded-lg bg-sidebar/90 px-4 text-center text-sm text-sidebar-foreground ring-1 ring-inset ring-primary/70"
        >
          <FolderPlus className="size-5 text-sidebar-muted-foreground" />
          <span>{dropLabel}</span>
        </div>
      ) : null}
    </div>
  );
});
