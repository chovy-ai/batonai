import { centeredModalStyle, modalTitleStyle } from '../shared/overlay-styles';
import type { DialogProps } from './dialog';

export const placements = {
  center: centeredModalStyle,
  left: 'inset-y-0 left-0 w-full max-w-sm motion-safe:animate-[baton-sheet-in-left_var(--baton-duration-panel)_var(--baton-ease-panel)]',
  right:
    'inset-y-0 right-0 w-full max-w-sm motion-safe:animate-[baton-sheet-in-right_var(--baton-duration-panel)_var(--baton-ease-panel)]',
};

const defaultLayout = {
  surface: '',
  header: 'px-5 pt-5 pb-3',
  title: modalTitleStyle,
  description: 'text-body',
  body: '',
  footer: '',
  close: 'top-4 right-4',
};
export const layouts: Record<NonNullable<DialogProps['width']>, typeof defaultLayout> = {
  default: defaultLayout,
  compact: { ...defaultLayout, surface: 'max-w-md' },
  wide: { ...defaultLayout, surface: 'max-w-2xl' },
  'create-manual': {
    ...defaultLayout,
    surface:
      'h-91 w-168 motion-safe:transition-[width,height] motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel max-w-[calc(100vw_-_32px)] rounded-(--baton-radius-2xl)',
  },
  'create-agent': {
    ...defaultLayout,
    surface:
      'h-79 w-144 motion-safe:transition-[width,height] motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel max-w-[calc(100vw_-_32px)] rounded-(--baton-radius-2xl)',
  },
  viewport: { ...defaultLayout, surface: 'max-w-none' },
  settings: {
    ...defaultLayout,
    surface:
      'top-(--baton-settings-dialog-top) translate-y-0 h-(--baton-settings-dialog-height) max-h-(--baton-settings-dialog-max-height) max-w-5xl',
    header: 'px-5 py-4',
    title: 'text-section/5',
    description: 'truncate text-body/4',
    close: 'top-2.5 right-2.5',
  },
  avatar: {
    ...defaultLayout,
    header: 'px-4 py-3',
    title: 'text-section',
    body: 'px-3.75 pt-0 pb-4',
    footer: 'bg-muted/40 px-4 pb-4 pt-[calc(var(--spacing)*4+1px)]',
    close: 'top-2.5 right-2.5',
  },
};
