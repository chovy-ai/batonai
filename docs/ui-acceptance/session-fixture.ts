import { observable, runInAction } from 'mobx';
import type { IAgentConversationService } from '../../packages/features/agent-conversation/src/agent-conversation/agent-conversation.interface';
import {
  ISessionBaseService,
  type ISessionModel,
  type SessionSlots,
} from '../../packages/session-base/src/session-base/session-base.interface';

export { ISessionBaseService };
/** Connect existing visual fixtures to the common views without changing their content. */
export function sessionFixture(service: IAgentConversationService): ISessionBaseService {
  service.session ??= (id) => service.conversation(id) as unknown as ISessionModel | undefined;
  const configured = new WeakSet<ISessionModel>();
  const slots = observable.map<string, SessionSlots>({}, { deep: false });
  const id = (key: string) => (key.startsWith('conversation:') ? key.slice(13) : key);
  return {
    ...service,
    session: (key: string) => {
      const model = service.session(id(key));
      if (model && !configured.has(model)) {
        configured.add(model);
        runInAction(() =>
          Object.assign(model, {
            capabilities: {
              send: true,
              steer: true,
              queue: true,
              interrupt: true,
              navigation: true,
            },
          }),
        );
      }
      return model;
    },
    slots: (key: string) => slots.get(key) ?? {},
    registerSlots: (key: string, value: SessionSlots) => {
      runInAction(() => slots.set(key, value));
      return { dispose: () => runInAction(() => slots.delete(key)) };
    },
    openResource: (key: string, path: string, kind?: 'path') =>
      kind === 'path'
        ? service.previewWorkspaceFile?.(id(key), path)
        : service.openTranscriptResource?.(id(key), path),
    completionShown: (
      key: string,
      position: Parameters<IAgentConversationService['markCompletionRead']>[1],
    ) => service.markCompletionRead?.(id(key), position),
    editQueued: (key: string, ...args: [string, number]) => service.editQueued?.(id(key), ...args),
    openAttachment: (key: string, ...args: [string, string]) =>
      service.openAttachment?.(id(key), ...args),
  } as ISessionBaseService;
}
