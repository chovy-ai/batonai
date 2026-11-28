import type { ComposerAttachment, ComposerQuote } from '@batonai/ui/components';
import image from './media/image.svg';
import video from './media/video.svg';

/** Media artwork extracted from the latest composer v6 generator, without UI controls. */
export const attachments: readonly ComposerAttachment[] = [
  {
    id: 'paste',
    name: 'Build log',
    kind: 'pasted',
    foldedPaste: true,
    charCount: 6420,
    previewText: 'FAIL composer.spec.ts\nTimeoutError: snapshot\nexceeded 30000ms wait…',
  },
  { id: 'image', name: 'Screenshot', kind: 'image', previewUrl: image },
  { id: 'video', name: 'Recording', kind: 'video', previewUrl: video, duration: '0:18' },
  { id: 'file', name: 'tokens.css', kind: 'file', mimeType: 'text/css', sizeBytes: 4301 },
];
export const quotes: readonly ComposerQuote[] = [
  {
    id: 'previous',
    source: 'Previous reply · Selected excerpt',
    text: 'Collapse to a single-layer card once a message has been sent,\nkeeping zero focus outline across every input and composer.',
  },
  {
    id: 'step',
    source: 'Step 02 · Attachment spec decision',
    text: 'Render image and video thumbnails inline at a unified 74px\nheight; use structured file cards only for non-media files.',
  },
];
