import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable } from '@batonai/bedrock/dispose';
import type { ISessionBaseModel, ISessionBaseService } from '../session-base.interface';
import { SessionBaseModel } from './session-base-model';
import { SessionCommandManager } from './session-command-manager';
import { SessionManager } from './session-manager';

export class SessionBaseService extends Disposable implements ISessionBaseService {
  static readonly deps = [IInstantiationService] as const;
  declare readonly _serviceBrand: undefined;
  readonly model: ISessionBaseModel = new SessionBaseModel();

  constructor(instantiation: IInstantiationService) {
    super();
    this._register(instantiation.createInstance(SessionManager));
    this._register(instantiation.createInstance(SessionCommandManager));
  }
}
