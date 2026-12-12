import { Checkbox as CheckboxPrimitive } from '@base-ui/react/checkbox';
import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import {
  type CheckboxVariant,
  indicatorClassName,
  rootClassName,
  variantClassNames,
} from './checkbox-shared';

function renderCheckboxIndicator(
  indicatorProps: ComponentProps<'span'>,
  state: { readonly indeterminate: boolean },
) {
  return (
    <span {...indicatorProps}>
      {state.indeterminate ? (
        <svg
          aria-hidden="true"
          className="size-3.5 text-current sm:size-3"
          fill="none"
          height="24"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="3"
          viewBox="0 0 24 24"
          width="24"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path d="M5.252 12h13.496" />
        </svg>
      ) : (
        <svg
          aria-hidden="true"
          className="size-3.5 text-current sm:size-3"
          fill="none"
          height="24"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="3"
          viewBox="0 0 24 24"
          width="24"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path d="M5.252 12.7 10.2 18.63 18.748 5.37" />
        </svg>
      )}
    </span>
  );
}

export const Checkbox = memo(function Checkbox({
  className,
  variant = 'default',
  ...props
}: CheckboxPrimitive.Root.Props & { variant?: CheckboxVariant }) {
  return (
    <CheckboxPrimitive.Root
      className={cn(rootClassName, variantClassNames[variant], className)}
      data-slot="checkbox"
      {...props}
    >
      <CheckboxPrimitive.Indicator
        className={indicatorClassName}
        data-slot="checkbox-indicator"
        render={renderCheckboxIndicator}
      />
    </CheckboxPrimitive.Root>
  );
});
