import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import { memo } from 'react';
import { cn } from '../../lib/cn';
import {
  type ContextChipKind,
  type ContextChipShape,
  type ContextChipState,
  contextChipVariants,
} from './context-chip-variants';

export interface ContextChipProps extends useRender.ComponentProps<'span'> {
  readonly kind?: ContextChipKind;
  readonly state?: ContextChipState;
  readonly shape?: ContextChipShape;
}

export const ContextChip = memo(function ContextChip({
  className,
  kind,
  state,
  shape,
  render,
  ...props
}: ContextChipProps) {
  const defaultProps = {
    className: cn(contextChipVariants({ kind, state, shape }), className),
    'data-slot': 'context-chip',
    'data-state': state,
  };
  return useRender({
    defaultTagName: 'span',
    props: mergeProps<'span'>(defaultProps, props),
    render,
  });
});
