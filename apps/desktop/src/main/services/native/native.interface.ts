import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { NativeRequest } from '@batonai/proto/daemon/v1/stream';

/** Executes the protocol's allowlisted OS actions and rejects when the OS reports a failure. */
export interface INativeService extends BrandedService {
  execute(request: NativeRequest): Promise<void>;
  dispose(): void;
}
export const INativeService = createServiceId<INativeService>()('nativeService');
