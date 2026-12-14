import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable } from '@batonai/bedrock/dispose';
import type { ClientFrameSchema, NativeRequest } from '@batonai/proto/daemon/v1/stream';
import type { MessageInitShape } from '@bufbuild/protobuf';
import { INativeService } from '../../native/contract/native.interface';
import type { IDaemonChannelService } from '../contract/daemon-channel.interface';
import { ConnectionManager } from './connection-manager';

export class DaemonChannelService extends Disposable implements IDaemonChannelService {
  static readonly deps = [INativeService, IInstantiationService] as const;
  declare readonly _serviceBrand: undefined;
  private readonly connection: ConnectionManager;

  constructor(
    private readonly native: INativeService,
    instantiation: IInstantiationService,
  ) {
    super();
    this.connection = this._register(
      instantiation.createInstance(ConnectionManager, (request, seq, send) =>
        this.reply(request, seq, send),
      ),
    );
  }

  start(): void {
    this.connection.start();
  }

  private async reply(
    request: NativeRequest,
    seq: bigint,
    send: (frame: MessageInitShape<typeof ClientFrameSchema>['kind']) => void,
  ): Promise<void> {
    const { requestId } = request;
    let result: { requestId: string; success: boolean; msg?: string };
    try {
      await this.native.execute(request);
      result = { requestId, success: true };
    } catch (error) {
      result = {
        requestId,
        success: false,
        msg: error instanceof Error ? error.message : String(error),
      };
    }
    send({ case: 'nativeResult', value: result });
    send({ case: 'ack', value: { seq } });
  }
}
