import type { DescMessage, DescService, Message, MessageInitShape } from '@bufbuild/protobuf';
import {
  type CallOptions,
  Code,
  ConnectError,
  createClient,
  makeAnyClient,
  type Transport,
} from '@connectrpc/connect';
import { type DaemonClient, DaemonRequestError } from '../contract/daemon-transport.interface';
import { StatusCode } from '../contract/status-codes.interface';

interface Envelope {
  code: number;
  msg: string;
  traceId: string;
  data?: Message;
}

type EnvelopeCall = (
  request: MessageInitShape<DescMessage>,
  options?: CallOptions,
) => Promise<Envelope>;

export function createDaemonClient<Service extends DescService>(
  service: Service,
  transport: Transport,
): DaemonClient<Service> {
  // All daemon method outputs share the envelope fields. The service descriptor
  // supplies the concrete input and data types in DaemonClient.
  const raw = createClient(service, transport);
  const unwrapped = makeAnyClient(service, (method) => {
    const invoke: unknown = Reflect.get(raw, method.localName);
    if (method.methodKind !== 'unary' || typeof invoke !== 'function') {
      return null;
    }
    return async (request: MessageInitShape<DescMessage>, options?: CallOptions) => {
      try {
        const response = await (invoke as EnvelopeCall)(request, options);
        if (response.code !== 0) {
          throw new DaemonRequestError(response.code, response.msg, response.traceId);
        }
        return response.data?.$typeName === 'google.protobuf.Empty' ? undefined : response.data;
      } catch (cause) {
        throw toDaemonRequestError(cause);
      }
    };
  });
  return unwrapped as DaemonClient<Service>;
}

export function toDaemonRequestError(cause: unknown): DaemonRequestError {
  if (cause instanceof DaemonRequestError) {
    return cause;
  }
  const error = ConnectError.from(cause);
  return new DaemonRequestError(
    statusCode(error.code),
    error.rawMessage,
    error.metadata.get('X-Trace-Id') ?? '',
    { cause },
  );
}

function statusCode(code: Code): number {
  switch (code) {
    case Code.Unauthenticated:
      return StatusCode.unauthenticated;
    case Code.PermissionDenied:
      return StatusCode.forbidden;
    case Code.Unimplemented:
      return StatusCode.methodNotFound;
    case Code.InvalidArgument:
      return StatusCode.invalidArgument;
    case Code.DeadlineExceeded:
      return StatusCode.timeout;
    case Code.Canceled:
      return StatusCode.cancelled;
    case Code.Unavailable:
      return StatusCode.unavailable;
    default:
      return StatusCode.internal;
  }
}
