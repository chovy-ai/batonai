import { Disposable, type IDisposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import {
  IConversationPresentationDataService,
  type SideLayout,
  type SideTab,
} from '@batonai/data-service';
import { observable, runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import { conversationCoreMessages } from '../../common/i18n';

const maxDocumentTabs = 20;

const initial: SideLayout = {
  open: false,
  active: 'resources',
  tabs: [
    { key: 'resources', kind: 'resources' },
    { key: 'workspace', kind: 'folder', root: '', path: '.' },
    { key: 'sides', kind: 'sides' },
  ],
};

interface PanelHold {
  owners: number;
  readonly conversations: Map<string, IDisposable>;
}

export class ConversationSideLayoutManager extends Disposable {
  static readonly deps = [IConversationPresentationDataService] as const;
  private readonly layouts = observable.map<string, SideLayout>({}, { deep: false });
  private readonly errors = observable.map<string, string>();
  private readonly panels = new Map<string, PanelHold>();

  constructor(
    private readonly openConversation: (id: string) => IDisposable,
    private readonly data: IConversationPresentationDataService,
  ) {
    super();
  }

  get(id: string): SideLayout {
    return this.layouts.get(id) ?? initial;
  }

  error(id: string): string | undefined {
    return this.errors.get(id);
  }

  report(id: string, error: unknown): void {
    runInAction(() => this.errors.set(id, describeError(error).message));
  }

  retain(id: string): IDisposable {
    if (!this.layouts.has(id)) {
      this.update(id, () => this.layouts.set(id, this.data.readSideLayout(id) ?? initial));
    }
    const panel = this.panels.get(id) ?? { owners: 0, conversations: new Map() };
    this.panels.set(id, panel);
    panel.owners++;
    this.syncTabs(id);
    return makeSafeDisposable(() => {
      if (this.panels.get(id) === panel && --panel.owners === 0) {
        this.panels.delete(id);
        for (const hold of panel.conversations.values()) {
          hold.dispose();
        }
      }
    });
  }

  setOpen(id: string, open: boolean): void {
    this.save(id, { ...this.get(id), open });
  }

  setExpanded(id: string, expanded: boolean): void {
    this.save(id, { ...this.get(id), expanded });
  }

  activate(id: string, tab: SideTab): void {
    const { tabs } = this.get(id);
    const index = tabs.findIndex(({ key }) => key === tab.key);
    if (index === -1 && tabs.length - initial.tabs.length >= maxDocumentTabs) {
      this.setOpen(id, true);
      this.report(
        id,
        new Error(conversationCoreMessages.t('sideTabLimitReached', { max: maxDocumentTabs })),
      );
      return;
    }
    const next = [...tabs];
    const previous = next[index];
    next[index === -1 ? next.length : index] =
      tab.kind === 'changes' && previous?.kind === 'changes' && !tab.path ? previous : tab;
    this.save(id, { ...this.get(id), open: true, active: tab.key, tabs: next });
  }

  close(id: string, key: string): void {
    const { active, tabs } = this.get(id);
    const index = tabs.findIndex((tab) => tab.key === key);
    if (index === -1) {
      return;
    }
    const next = tabs.filter((tab) => tab.key !== key);
    this.save(id, {
      ...this.get(id),
      active: active === key ? next[Math.max(index - 1, 0)]?.key : active,
      tabs: next,
    });
  }

  remove(id: string): void {
    this.update(id, () => {
      this.layouts.delete(id);
      this.syncTabs(id);
      this.data.saveSideLayout(id);
    });
  }

  private save(id: string, layout: SideLayout): void {
    this.update(id, () => {
      this.layouts.set(id, layout);
      this.syncTabs(id);
      this.data.saveSideLayout(id, layout);
    });
  }

  private syncTabs(id: string): void {
    const panel = this.panels.get(id);
    if (!panel) {
      return;
    }
    const { open, tabs } = this.get(id);
    const wanted = new Set(
      open
        ? tabs.flatMap((tab) =>
            tab.kind === 'side' && tab.conversationId !== id ? [tab.conversationId] : [],
          )
        : [],
    );
    for (const [child, hold] of panel.conversations) {
      if (!wanted.has(child)) {
        panel.conversations.delete(child);
        hold.dispose();
      }
    }
    for (const child of wanted) {
      if (!panel.conversations.has(child)) {
        panel.conversations.set(child, this.openConversation(child));
      }
    }
  }

  override dispose(): void {
    for (const { conversations } of this.panels.values()) {
      for (const hold of conversations.values()) {
        hold.dispose();
      }
    }
    this.panels.clear();
    super.dispose();
  }

  private update(id: string, write: () => void): void {
    runInAction(() => {
      try {
        write();
        this.errors.delete(id);
      } catch (error) {
        this.errors.set(id, describeError(error).message);
      }
    });
  }
}
