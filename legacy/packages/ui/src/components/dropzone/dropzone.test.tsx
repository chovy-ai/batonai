import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dropzone } from './dropzone';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function createFileList(files: File[]): FileList {
  const list = {
    length: files.length,
    item: (index: number) => files[index] ?? null,
    [Symbol.iterator]: function* () {
      yield* files;
    },
  };
  for (let i = 0; i < files.length; i++) {
    Object.defineProperty(list, i, { value: files[i], enumerable: true });
  }
  return list as unknown as FileList;
}

describe('Dropzone', () => {
  it('validates file type, size, and count on selection', () => {
    const onAccepted = vi.fn();
    const onRejected = vi.fn();

    act(() =>
      root.render(
        <Dropzone
          accept={['.md', 'image/*']}
          maxSizeBytes={100}
          maxFiles={1}
          onFilesAccepted={onAccepted}
          onFilesRejected={onRejected}
        />,
      ),
    );

    const input = container.querySelector('input[type="file"]');
    assert(input instanceof HTMLInputElement);

    const validMd = new File(['hello'], 'readme.md', { type: 'text/markdown' });
    const extraImage = new File(['img'], 'photo.png', { type: 'image/png' });
    const wrongType = new File(['bin'], 'archive.zip', { type: 'application/zip' });
    const tooLarge = new File(['x'.repeat(200)], 'large.md', { type: 'text/markdown' });

    Object.defineProperty(input, 'files', {
      configurable: true,
      value: createFileList([validMd, extraImage, wrongType, tooLarge]),
    });

    act(() => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(onAccepted).toHaveBeenCalledWith([validMd]);
    expect(onRejected).toHaveBeenCalledWith([
      { file: extraImage, reasons: ['too-many-files'] },
      { file: wrongType, reasons: ['file-invalid-type'] },
      { file: tooLarge, reasons: ['file-too-large'] },
    ]);
  });

  it('toggles dragging state on dragenter/dragleave and handles drop', () => {
    const onAccepted = vi.fn();

    act(() => root.render(<Dropzone onFilesAccepted={onAccepted} />));

    const button = container.querySelector('button');
    assert(button instanceof HTMLButtonElement);

    act(() => {
      button.dispatchEvent(new Event('dragenter', { bubbles: true, cancelable: true }));
    });
    expect(button.hasAttribute('data-dragging')).toBe(true);
    expect(button.textContent).toContain('松开以添加文件');

    const droppedFile = new File(['{}'], 'config.json', { type: 'application/json' });
    const dropEvent = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(dropEvent, 'dataTransfer', {
      value: { files: createFileList([droppedFile]) },
    });

    act(() => {
      button.dispatchEvent(dropEvent);
    });
    expect(button.hasAttribute('data-dragging')).toBe(false);
    expect(onAccepted).toHaveBeenCalledWith([droppedFile]);
  });

  it('renders error alert and respects disabled state', () => {
    act(() =>
      root.render(
        <Dropzone
          onFilesAccepted={vi.fn()}
          error="不支持该文件格式，请选择 JSON 或 Markdown 文件。"
          disabled
        />,
      ),
    );

    const button = container.querySelector('button');
    assert(button instanceof HTMLButtonElement);
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-invalid')).toBe('true');
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('不支持该文件格式');
  });
});
