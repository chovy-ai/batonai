import { type AriaAttributes, memo } from 'react';
import { Image } from '../components/image/image';
import blackBlossom from './assets/openai-blossom-black.svg';
import whiteBlossom from './assets/openai-blossom-white.svg';

interface OpenAIBlossomProps extends Pick<AriaAttributes, 'aria-hidden'> {
  size?: number | string;
}

// OpenAI owns the Blossom mark. The SVGs are from https://openai.com/brand/.
export const OpenAIBlossom = memo(function OpenAIBlossom({
  size = 24,
  'aria-hidden': hidden,
}: OpenAIBlossomProps) {
  return (
    <span className="inline-flex shrink-0" aria-hidden={hidden}>
      <Image
        src={blackBlossom}
        alt="OpenAI"
        width={size}
        height={size}
        className="[[data-theme=dark]_&]:hidden"
      />
      <Image
        src={whiteBlossom}
        alt="OpenAI"
        width={size}
        height={size}
        className="hidden [[data-theme=dark]_&]:block"
      />
    </span>
  );
});
