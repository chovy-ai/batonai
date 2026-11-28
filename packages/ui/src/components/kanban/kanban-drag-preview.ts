import { setCustomNativeDragPreview } from '@atlaskit/pragmatic-drag-and-drop/element/set-custom-native-drag-preview';

type NativeDragImage = Parameters<typeof setCustomNativeDragPreview>[0]['nativeSetDragImage'];

/** Snapshots the existing card at its measured width; no extra React root or business state. */
export function renderKanbanDragPreview(
  element: HTMLElement,
  nativeSetDragImage: NativeDragImage,
  pointer: { readonly clientX: number; readonly clientY: number },
): void {
  const rect = element.getBoundingClientRect();
  setCustomNativeDragPreview({
    nativeSetDragImage,
    getOffset: () => ({ x: pointer.clientX - rect.left + 12, y: pointer.clientY - rect.top + 12 }),
    render: ({ container }) => {
      const preview = element.cloneNode(true) as HTMLElement;
      preview.style.width = `${rect.width}px`;
      preview.dataset.dragPreview = 'true';
      preview.setAttribute('aria-hidden', 'true');
      preview.removeAttribute('id');
      for (const descendant of preview.querySelectorAll('[id]')) {
        descendant.removeAttribute('id');
      }
      container.className = element.closest('.task-board-surface')
        ? 'task-board-surface p-3'
        : 'p-3';
      container.append(preview);
      return () => preview.remove();
    },
  });
}
