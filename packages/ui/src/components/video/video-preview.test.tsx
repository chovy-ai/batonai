import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import { VideoPreview } from './video-preview';

it('starts paused with native controls, exposes decode errors and recovers when the source changes', () => {
  const node = document.createElement('div');
  const root = createRoot(node);
  try {
    act(() => root.render(<VideoPreview src="/first.mp4" name="Recording" />));
    const video = node.querySelector('video');
    expect(video?.controls).toBe(true);
    expect(video?.autoplay).toBe(false);
    expect(video?.getAttribute('aria-label')).toBe('Recording');
    act(() => video?.dispatchEvent(new Event('error')));
    expect(node.querySelector('video')).toBeNull();
    expect(node.querySelector('[role=alert]')).not.toBeNull();
    act(() => root.render(<VideoPreview src="/second.mp4" name="Another recording" />));
    expect(node.querySelector('video')?.getAttribute('src')).toBe('/second.mp4');
  } finally {
    act(() => root.unmount());
  }
});
