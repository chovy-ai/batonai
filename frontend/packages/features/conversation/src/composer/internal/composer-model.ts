import type { Attachment, ConversationReference } from '@batonai/data-service';
import type { AssistantCitation } from '@batonai/ui/components';
import { makeAutoObservable, observable } from 'mobx';
import type {
  ComposerDraftState,
  IComposerModel,
  PendingFileUpload,
} from '../contract/composer.interface';

export class ComposerModel implements IComposerModel {
  readonly key: string;
  draftText = '';
  quote?: string = undefined;
  citations: AssistantCitation[] = [];
  editingCitationId?: string = undefined;
  attachments: Attachment[] = [];
  pendingUploads: PendingFileUpload[] = [];
  references: ConversationReference[] = [];
  pastedResourceIds: string[] = [];
  pastedTextByResourceId: Record<string, string> = {};
  editingSubmissionId?: string = undefined;
  isSending = false;
  savedBeforeEdit?: ComposerDraftState = undefined;

  constructor(key: string) {
    this.key = key;
    makeAutoObservable(this, {
      citations: observable.shallow,
      attachments: observable.shallow,
      pendingUploads: observable.shallow,
      references: observable.shallow,
      pastedResourceIds: observable.shallow,
      pastedTextByResourceId: observable.ref,
      savedBeforeEdit: observable.ref,
    });
  }

  get canSend(): boolean {
    return (
      this.draftText.trim().length > 0 ||
      this.attachments.length > 0 ||
      this.references.length > 0 ||
      this.citations.length > 0 ||
      Boolean(this.quote)
    );
  }
}

export function snapshotDraft(model: ComposerModel): ComposerDraftState {
  return {
    text: model.draftText,
    attachments: [...model.attachments],
    pastedResourceIds: [...model.pastedResourceIds],
    quote: model.quote,
    references: [...model.references],
  };
}

export function restoreDraft(model: ComposerModel, draft: ComposerDraftState): void {
  model.draftText = draft.text;
  model.attachments = [...draft.attachments];
  model.pastedResourceIds = [...draft.pastedResourceIds];
  model.quote = draft.quote;
  model.references = [...(draft.references ?? [])];
}

export function clearDraft(model: ComposerModel): void {
  model.draftText = '';
  model.attachments = [];
  model.pastedResourceIds = [];
  model.quote = undefined;
  model.references = [];
}
