import { Label as Primitive } from 'radix-ui';
import { type ComponentProps, memo } from 'react';
import type { WithoutStyleOverrides } from '../../lib/component-props';

type LabelProps = WithoutStyleOverrides<ComponentProps<typeof Primitive.Root>>;

export const Label = memo(function Label(props: LabelProps) {
  return (
    <Primitive.Root
      {...props}
      data-slot="label"
      className="text-body leading-4 font-medium max-sm:text-section max-sm:leading-4.5"
    />
  );
});
