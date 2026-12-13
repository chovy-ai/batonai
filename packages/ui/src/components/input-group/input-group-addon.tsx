import { cva, type VariantProps } from 'class-variance-authority';
import { type ComponentProps, memo, type Ref, useEffect, useRef } from 'react';
import { cn } from '../../lib/cn';

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') {
    ref(value);
  } else if (ref && typeof ref === 'object') {
    ref.current = value;
  }
}

const inputGroupAddonVariants = cva(
  "[&_svg]:-mx-0.5 flex h-auto cursor-text select-none items-center justify-center gap-2 leading-none [&>kbd]:rounded-(--baton-radius-2xs) in-[[data-slot=input-group]:has([data-slot=input-control],[data-slot=textarea-control])]:[&_svg:not([class*='size-'])]:size-4.5 sm:in-[[data-slot=input-group]:has([data-slot=input-control],[data-slot=textarea-control])]:[&_svg:not([class*='size-'])]:size-4 not-has-[button]:**:[svg:not([class*='opacity-'])]:opacity-80",
  {
    defaultVariants: {
      align: 'inline-start',
    },
    compoundVariants: [
      {
        align: 'inline-end',
        inset: 'pill',
        className: 'has-[>button]:me-0 pe-1 [[data-size=sm]+&]:pe-1 gap-0.5',
      },
      {
        align: 'inline-start',
        inset: 'pill',
        className: 'has-[>button]:ms-0 ps-1 [[data-size=sm]+&]:ps-1 gap-0.5',
      },
    ],
    variants: {
      inset: {
        default: null,
        pill: '[&_button]:rounded-full',
      },
      align: {
        'block-end':
          'order-last w-full justify-start px-[calc(--spacing(3)-1px)] pb-[calc(--spacing(3)-1px)] [.border-t]:pt-[calc(--spacing(3)-1px)] [[data-size=sm]+&]:px-[calc(--spacing(2.5)-1px)]',
        'block-start':
          'order-first w-full justify-start px-[calc(--spacing(3)-1px)] pt-[calc(--spacing(3)-1px)] [.border-b]:pb-[calc(--spacing(3)-1px)] [[data-size=sm]+&]:px-[calc(--spacing(2.5)-1px)]',
        'inline-end':
          'has-[>:last-child[data-slot=badge]]:-me-1.5 has-[>button]:-me-2 order-last pe-[calc(--spacing(3)-1px)] has-[>kbd:last-child]:me-[-0.35rem] [[data-size=sm]+&]:pe-[calc(--spacing(2.5)-1px)]',
        'inline-start':
          'has-[>:last-child[data-slot=badge]]:-ms-1.5 has-[>button]:-ms-2 order-first ps-[calc(--spacing(3)-1px)] has-[>kbd:last-child]:ms-[-0.35rem] [[data-size=sm]+&]:ps-[calc(--spacing(2.5)-1px)]',
      },
    },
  },
);

export const InputGroupAddon = memo(function InputGroupAddon({
  className,
  align = 'inline-start',
  inset,
  ref: forwardedRef,
  ...props
}: ComponentProps<'div'> & VariantProps<typeof inputGroupAddonVariants>) {
  const internalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = internalRef.current;
    if (!element) {
      return;
    }
    const handleMouseDown = (event: MouseEvent) => {
      if (event.button !== 0) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          "button, a, input, select, textarea, [role='button'], [role='combobox'], [role='listbox'], [data-slot='select-trigger']",
        )
      ) {
        return;
      }
      event.preventDefault();
      const parent = element.parentElement;
      const input = parent?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        'input, textarea',
      );
      if (input && !parent?.querySelector('input:focus, textarea:focus')) {
        input.focus();
      }
    };
    element.addEventListener('mousedown', handleMouseDown);
    return () => {
      element.removeEventListener('mousedown', handleMouseDown);
    };
  }, []);

  return (
    <div
      ref={(node) => {
        internalRef.current = node;
        assignRef(forwardedRef, node);
      }}
      className={cn(inputGroupAddonVariants({ align, inset }), className)}
      data-align={align}
      data-slot="input-group-addon"
      {...props}
    />
  );
});
