import type { SubmitItem } from '@batonai/data-service';
import type { ComposerSubmission } from '../composer/composer.interface';

export function composeSubmission({
  content,
  sentSettings,
  quote,
}: ComposerSubmission): SubmitItem {
  if (!quote) {
    return { ...content, ...sentSettings };
  }
  const block = quote
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join('\n');
  const prefix = `${block}\n\n`;
  const references = content.references?.map((reference) => ({
    ...reference,
    offset: reference.offset + prefix.length,
  }));
  return {
    ...content,
    ...sentSettings,
    ...(references && { references }),
    text: prefix + content.text,
  };
}
