import type { ComponentProps } from 'react';
import type { WithoutStyleOverrides } from '../lib/component-props';

const fieldStyle =
  'w-full min-w-0 rounded-lg border border-border bg-card px-[var(--baton-control-padding-standard)] text-[length:var(--baton-type-label)] font-normal text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring aria-invalid:border-danger disabled:bg-muted disabled:text-muted-foreground';

const inputHeights = {
  sm: 'h-[var(--baton-control-height-sm)]',
  default: 'h-[var(--baton-control-height-md)]',
  lg: 'h-[var(--baton-control-height-lg)]',
} as const;

type InputProps = Omit<WithoutStyleOverrides<ComponentProps<'input'>>, 'size'> & {
  size?: keyof typeof inputHeights;
};

export function Input({ size = 'default', ...props }: InputProps) {
  return <input {...props} data-slot="input" className={`${fieldStyle} ${inputHeights[size]}`} />;
}

export function Textarea(props: WithoutStyleOverrides<ComponentProps<'textarea'>>) {
  return <textarea {...props} data-slot="textarea" className={`${fieldStyle} py-2`} />;
}
