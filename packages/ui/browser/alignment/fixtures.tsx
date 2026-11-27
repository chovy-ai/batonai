import {
  type ComposerModelProvider,
  conversationPermissionOptions,
  conversationProviderIcons,
} from '@batonai/ui/components';
import { FileCode, MessageSquare } from '../../src/icons';
import imagePreview from './media/image.svg';
import videoPreview from './media/video.svg';

export const noop = () => undefined;
export const efforts = ['Low', 'Medium', 'High', 'Extra High', 'Max'].map((label) => ({
  value: label.toLowerCase().replace('extra ', 'x'),
  label,
}));
export const providers: readonly ComposerModelProvider[] = [
  {
    id: 'claude',
    label: 'Claude Code',
    icon: conversationProviderIcons.claude,
    models: [
      'Default model',
      'Claude Sonnet 4.6',
      'Claude Opus 4.6',
      'Claude Haiku 4.5',
      'Claude Sonnet 4.5',
      'Claude Opus 4.5',
    ].map((label, index) => ({
      id: String(index),
      label,
      efforts,
      hiddenByDefault: index > 4,
    })),
  },
  {
    id: 'codex',
    label: 'Codex',
    icon: conversationProviderIcons.codex,
    models: ['Default model', 'GPT-5.4', 'GPT-5.3-Codex', 'o4-mini'].map((label, index) => ({
      id: String(index),
      label,
      efforts,
    })),
  },
  {
    id: 'antigravity',
    label: 'Antigravity',
    icon: conversationProviderIcons.antigravity,
    models: [{ id: 'gemini', label: 'Gemini 3.1 Pro' }],
  },
];
export const permission = {
  value: 'default',
  options: conversationPermissionOptions,
  onValueChange: noop,
};
export const tier = {
  value: 'standard',
  options: [
    { value: 'standard', label: 'Standard' },
    { value: 'fast', label: 'Fast' },
  ],
  onValueChange: noop,
};
export const contextWindows = {
  value: 'standard',
  options: [
    { value: 'standard', label: 'Standard · 200K' },
    { value: 'extended', label: 'Extended · 1M' },
  ],
  onValueChange: noop,
};
export const projects = [
  {
    id: 'nm',
    title: 'new-multica',
    path: '/Users/chovy/Desktop/new-multica',
    displayPath: '~/Desktop/new-multica',
    monogram: 'NM',
  },
  {
    id: 'cm',
    title: 'chovy-multica',
    path: '/Users/chovy/Desktop/chovy-multica',
    displayPath: '~/Desktop/chovy-multica',
    monogram: 'CM',
  },
  {
    id: 'bd',
    title: 'batonai-docs',
    path: '/Users/chovy/workspace/batonai-docs',
    displayPath: '~/workspace/batonai-docs',
    monogram: 'BD',
  },
  {
    id: 'none',
    title: 'Unassigned',
    path: '/Users/chovy/.baton/workspace',
    displayPath: '~/.baton/workspace',
    monogram: '',
    isDefault: true,
  },
];
export const shortDraft = 'Soften the outer tray hairline one step while keeping the glow.';
export const mediumDraft =
  'Update the composer hierarchy to match the v21 spec:\n1. Outer context tray uses an inset ring shadow (1px * 0.125)\n2. Inner card uses shared .ring-shadow-composer (no outline)\n3. Verify contrast in @tokens.css for light & dark themes';
export const longDraft =
  'Refactor the desktop composer into an auto-sizing composite:\n- Keep default editor at min-h: 48px (~2 lines) with zero layout jump\n- Expand smoothly upward via field-sizing: content as text grows\n- Keep bottom toolbar pinned while top context bar rises\n- Keep quote pill @composer-quote-pill.tsx outside editor cap\n- Hide scrollbar before max height so long prompts stay legible\n- Add light & dark Storybook height-ladder cases after edits';

export const maxDraft = [
  'Earlier requirements remain above this scroll position.',
  '- Verify crisp 0.5px shadow rings on Windows & macOS HiDPI screens',
  '- Ensure IME Enter never triggers send; Cmd+Enter still submits',
  '- Lock outer height once editor reaches max-h-48 (192px)',
  '- Enable inner vertical scroll (overscroll-contain) with no bleed',
  '- Render a subtle 22px top fade whenever scrolled away from top',
  '- Use a 3px muted scrollbar track to avoid harsh visual splits',
  '- Collapse pastes ≥ 5,000 chars or 1,000 lines into PASTED card',
  '- Keep ≥ 45% transcript height visible at 960×640 min window',
  '- Update @message-composer.tsx and @textarea.tsx tests',
  '',
  'Additional lines below the viewport.',
  'Additional lines below the viewport.',
].join('\n');
export const commands = [
  {
    id: 'review',
    name: 'review',
    category: 'skill' as const,
    description: 'Review branch changes & list risks',
  },
  {
    id: 'verify-ui',
    name: 'verify-ui',
    category: 'skill' as const,
    description: 'Capture Storybook shots in Chromium',
  },
  {
    id: 'compact',
    name: 'compact',
    category: 'builtin' as const,
    description: 'Compact context to free window space',
  },
  {
    id: 'clear',
    name: 'clear',
    category: 'builtin' as const,
    description: 'Clear draft and start a fresh context',
  },
  {
    id: 'pr',
    name: 'pr',
    category: 'skill' as const,
    description: 'Summarize diff & open or update PR',
  },
  {
    id: 'help',
    name: 'help',
    category: 'builtin' as const,
    description: 'Show available commands',
  },
];
export const references = {
  categories: [
    {
      value: 'files',
      monospace: true,
      label: 'Files',
      relatedOptions: [
        {
          value: 'thread',
          label: 'Align Devin layout & dual-layer composer',
          group: 'Recent threads',
          description: 'new-multica',
          icon: <MessageSquare />,
        },
      ],
      options: [
        {
          value: 'topbar',
          icon: <FileCode />,
          label: 'app-top-bar.tsx',
          group: 'Workspace files · new-multica',
          description: 'apps/desktop/src/renderer',
        },
        {
          value: 'app',
          icon: <FileCode />,
          label: 'app.tsx',
          group: 'Workspace files · new-multica',
          description: 'apps/desktop/src/renderer',
        },
        {
          value: 'reference',
          icon: <FileCode />,
          label: 'composer-reference-menu.tsx',
          group: 'Workspace files · new-multica',
          description: 'packages/ui/src/components',
        },
        {
          value: 'extra-file',
          icon: <FileCode />,
          label: 'tokens.css',
          group: 'Workspace files · new-multica',
          description: 'packages/ui/src',
        },
      ],
    },
    {
      value: 'threads',
      label: 'Threads',
      options: [{ value: 'thread', label: 'Align Devin layout & dual-layer composer' }],
    },
    { value: 'skills', label: 'Skills', options: [] },
  ],
};
export const quotes = [
  {
    id: 'q1',
    source: 'Previous reply · Selected excerpt',
    text: 'Switch outer tray border to a 0.5px faint shadow ring (5.5%)\nand keep inner card shadowless with a 15% ring on focus.',
  },
  {
    id: 'q2',
    source: 'Step 02 · Attachment spec decision',
    text: 'Render image and video thumbnails inline at a unified 68px\nheight; use structured file cards only for non-media files.',
  },
];

export const attachments = [
  {
    id: 'paste',
    name: 'CI log',
    kind: 'pasted' as const,
    charCount: 6420,
    previewText: 'FAIL composer.spec.ts\nTimeoutError: screenshot\nexceeded 30000ms wait…',
  },
  { id: 'image', name: 'Screenshot', kind: 'image' as const, previewUrl: imagePreview },
  {
    id: 'video',
    name: 'Repro clip',
    kind: 'video' as const,
    previewUrl: videoPreview,
    duration: '0:18',
  },
  { id: 'file', name: 'tokens.css', kind: 'file' as const, sizeBytes: 4301 },
];
export const attachmentDraft =
  'Using the pasted CI log, screenshot, 18s repro clip, and tokens.css,\nfind the Storybook timeout cause and verify 68px card alignment.';
