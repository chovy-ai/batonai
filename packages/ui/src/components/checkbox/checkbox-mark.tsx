import { memo } from 'react';
import { cn } from '../../lib/cn';
import {
  type CheckboxVariant,
  indicatorClassName,
  rootClassName,
  variantClassNames,
} from './checkbox-shared';

export const CheckboxMark = memo(function CheckboxMark({
  checked,
  variant = 'default',
}: {
  checked: boolean;
  variant?: CheckboxVariant;
}) {
  const state = checked ? { 'data-checked': '' } : { 'data-unchecked': '' };
  return (
    <span
      aria-hidden
      className={cn(rootClassName, variantClassNames[variant])}
      data-slot="checkbox"
      {...state}
    >
      <span className={indicatorClassName} data-slot="checkbox-indicator" {...state}>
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
      </span>
    </span>
  );
});
