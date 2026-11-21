import { type ComponentProps, memo } from 'react';

type ImageProps = Omit<ComponentProps<'img'>, 'alt' | 'children' | 'dangerouslySetInnerHTML'> & {
  alt: string;
};

export const Image = memo(function Image({ alt, ...props }: ImageProps) {
  return <img {...props} alt={alt} data-slot="image" />;
});
