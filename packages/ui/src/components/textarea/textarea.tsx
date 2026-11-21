import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import type { WithoutStyleOverrides } from '../../lib/component-props';
import { fieldStyle } from '../shared/field-style';

type TextareaProps = WithoutStyleOverrides<ComponentProps<'textarea'>> & {
  /** The embedded field grows within a composite control and scrolls at its height limit. */
  variant?: 'default' | 'embedded' | 'dock';
};

const embeddedStyle =
  'baton-scrollbar field-sizing-content block min-h-20 max-h-48 resize-none overflow-y-auto overscroll-contain rounded-md border-0 bg-transparent focus-visible:outline-offset-0';
const dockStyle = 'min-h-14 max-h-32 px-0 py-0 text-body/6 focus-visible:outline-none';

export const Textarea = memo(function Textarea({ variant = 'default', ...props }: TextareaProps) {
  return (
    <textarea
      rows={variant === 'dock' ? 2 : variant === 'embedded' ? 3 : undefined}
      {...props}
      data-slot="textarea"
      className={
        variant === 'default'
          ? `${fieldStyle} py-2`
          : cn(
              fieldStyle,
              'py-2',
              embeddedStyle,
              variant === 'dock' ? dockStyle : 'leading-relaxed',
            )
      }
    />
  );
});
