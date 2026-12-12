import { memo } from 'react';
import { Input, type InputProps } from '../input/input';

export const InputGroupInput = memo(function InputGroupInput({ className, ...props }: InputProps) {
  return <Input className={className} unstyled {...props} />;
});
