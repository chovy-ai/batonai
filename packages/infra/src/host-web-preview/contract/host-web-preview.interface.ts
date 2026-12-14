import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

export interface PreviewArea {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type PreviewContent =
  | { readonly kind: 'web'; readonly value: string }
  | { readonly kind: 'html'; readonly value: string }
  | { readonly kind: 'pdf'; readonly value: ArrayBuffer; readonly name: string };

export type WebPreviewCommand =
  | {
      readonly action: 'show';
      readonly id: string;
      readonly content: PreviewContent;
      readonly area: PreviewArea;
    }
  | { readonly action: 'layout'; readonly id: string; readonly area: PreviewArea }
  | { readonly action: 'hide' | 'close'; readonly id: string };

export function webPreviewAddress(value: string): URL | undefined {
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) {
      return url;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/** Controls an isolated desktop webpage. The caller owns the view ID and must close it when unmounted. */
export interface IHostWebPreviewService extends BrandedService {
  updateWebPreview(command: WebPreviewCommand): Promise<void>;
}
export const IHostWebPreviewService =
  createServiceId<IHostWebPreviewService>()('hostWebPreviewService');
