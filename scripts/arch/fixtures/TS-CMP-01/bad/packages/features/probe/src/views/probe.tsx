import { useService } from '@batonai/bedrock/di/react';
export const Probe = () => <div>{useService(Id).model.label}</div>;
