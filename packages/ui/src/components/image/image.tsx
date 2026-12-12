import { type ImgHTMLAttributes, memo } from 'react';
import { cn } from '../../lib/cn';

export type ImageProps = ImgHTMLAttributes<HTMLImageElement>;

export const Image = memo(function Image({ alt = '', className, ...props }: ImageProps) {
  return <img alt={alt} className={cn('max-w-full', className)} {...props} />;
});
