import { type ComponentProps, memo } from 'react';
import type { WithoutStyleOverrides } from '../../lib/component-props';
import { fieldStyle } from '../shared/field-style';

export const Textarea = memo(function Textarea(
  props: WithoutStyleOverrides<ComponentProps<'textarea'>>,
) {
  return <textarea {...props} data-slot="textarea" className={`${fieldStyle} py-2`} />;
});
