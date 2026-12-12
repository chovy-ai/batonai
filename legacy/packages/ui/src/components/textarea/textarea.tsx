import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import type { WithoutStyleOverrides } from '../../lib/component-props';
import { fieldStyle, plainFieldStyle } from '../shared/field-style';

type TextareaProps = WithoutStyleOverrides<ComponentProps<'textarea'>> & {
  /** A composite editor may paint text in a synchronized, aria-hidden decoration layer. */
  highlighted?: boolean;
  /** Embedded fields grow within their composite control and scroll at their height limit. */
  variant?:
    | 'default'
    | 'embedded'
    | 'dock'
    | 'dock-compact'
    | 'comment'
    | 'task-description'
    | 'task-prompt'
    | 'plain'
    | 'code'
    | 'markdown'
    | 'markdown-file'
    | 'env'
    | 'description'
    | 'profile-description';
};

const embeddedStyle =
  'baton-scrollbar field-sizing-content block min-h-20 max-h-48 resize-none overflow-y-auto overscroll-contain rounded-md border-0 bg-transparent shadow-none focus:outline-none focus-visible:shadow-none focus-visible:outline-none';

const variantStyle = {
  default: `${fieldStyle} py-2`,
  'profile-description': `${fieldStyle} block h-9.5 min-h-9.5 resize-none pt-2.5 pb-1.5 text-label`,
  description: `${fieldStyle} block min-h-16 py-2`,
  env: cn(fieldStyle, 'baton-scrollbar block min-h-48 resize-y py-2 font-mono'),
  markdown: cn(
    plainFieldStyle,
    'block resize-none rounded-none px-4 py-3 font-mono text-label/6 focus-visible:outline-none',
  ),
  'markdown-file': cn(
    plainFieldStyle,
    'baton-scrollbar block h-full resize-none rounded-none px-4 py-3 font-mono text-label/6 focus-visible:-outline-offset-2',
  ),
  code: cn(fieldStyle, 'baton-scrollbar block resize-y py-2 font-mono'),
  embedded: cn(fieldStyle, 'py-2', embeddedStyle, 'leading-relaxed'),
  dock: cn(
    fieldStyle,
    'py-2',
    embeddedStyle,
    'baton-scrollbar-slim min-h-13 max-h-[204px] px-0 py-0 text-prompt focus-visible:outline-none max-sm:text-prompt max-sm:pointer-coarse:text-prompt-touch',
  ),
  'dock-compact': cn(
    fieldStyle,
    'py-2',
    embeddedStyle,
    'baton-scrollbar-slim min-h-7.5 max-h-[204px] px-0 py-0 text-prompt focus-visible:outline-none max-sm:text-prompt max-sm:pointer-coarse:text-prompt-touch',
  ),
  comment: cn(
    fieldStyle,
    embeddedStyle,
    'min-h-6.5 max-h-[204px] px-1 pt-px pb-0 text-body leading-5 placeholder:text-muted-foreground/78 max-sm:text-body',
  ),
  'task-description': cn(
    plainFieldStyle,
    'block resize-none py-2 leading-5.75 text-subtle-foreground',
  ),
  'task-prompt': cn(plainFieldStyle, 'block resize-none py-2 leading-5.75'),
  plain: cn(plainFieldStyle, 'py-2'),
};

export const Textarea = memo(function Textarea({
  variant = 'default',
  highlighted = false,
  ...props
}: TextareaProps) {
  return (
    <textarea
      {...props}
      data-slot="textarea"
      className={cn(
        variantStyle[variant],
        highlighted &&
          'relative text-transparent caret-link placeholder:text-muted-foreground/76 selection:text-foreground forced-colors:text-foreground motion-safe:transition-[height] motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel',
      )}
    />
  );
});
