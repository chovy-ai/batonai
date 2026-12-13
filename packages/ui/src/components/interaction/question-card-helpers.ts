export interface QuestionOptionItem {
  readonly label: string;
  readonly description?: string;
  readonly preview?: string;
}

export interface QuestionItemView {
  readonly id: string;
  readonly header?: string;
  readonly text: string;
  readonly options: readonly QuestionOptionItem[];
  readonly multiSelect: boolean;
  readonly allowOther: boolean;
  readonly secret: boolean;
}

export interface QuestionCardLabels {
  readonly title: string;
  readonly otherPlaceholder: string;
  readonly secretPlaceholder: string;
  readonly previous: string;
  readonly next: string;
  readonly submit: string;
  readonly cancel: string;
}

const POPUP_SELECTOR =
  '[role="dialog"], [aria-modal="true"], [role="menu"], [role="combobox"], [data-slot$="popup"]';

const COMPOSER_EDITOR_SELECTOR =
  '[data-slot="composer-editor"], .composer-tiptap, [data-composer-input="true"]';

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  return /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
}

export function isComposerEditorElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return Boolean(target.closest(COMPOSER_EDITOR_SELECTOR));
}

export function resolveComposerShortcutDigit(event: globalThis.KeyboardEvent): number {
  const mac = isMacPlatform();
  const hasModifier = mac
    ? (event.altKey || event.ctrlKey) && !event.metaKey
    : event.altKey && !event.ctrlKey && !event.metaKey;
  if (!hasModifier) {
    return Number.NaN;
  }
  const codeMatch = /^Digit([1-9])$/.exec(event.code);
  if (codeMatch?.[1]) {
    return Number.parseInt(codeMatch[1], 10);
  }
  return Number.parseInt(event.key, 10);
}

export function shouldIgnoreDigitShortcut(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
    return true;
  }
  return Boolean(target.closest(POPUP_SELECTOR));
}

export function buildQuestionAnswers(
  questions: readonly QuestionItemView[],
  selectedMap: Readonly<Record<string, readonly string[]>>,
  customMap: Readonly<Record<string, string>>,
): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const question of questions) {
    const picked = [...(selectedMap[question.id] ?? [])];
    const custom = (customMap[question.id] ?? '').trim();
    if (custom) {
      if (question.multiSelect) {
        if (!picked.includes(custom)) {
          picked.push(custom);
        }
      } else {
        result[question.id] = [custom];
        continue;
      }
    }
    result[question.id] = picked;
  }
  return result;
}

export function hasAnswerForQuestion(
  question: QuestionItemView,
  selectedMap: Readonly<Record<string, readonly string[]>>,
  customMap: Readonly<Record<string, string>>,
): boolean {
  const picked = selectedMap[question.id] ?? [];
  const custom = (customMap[question.id] ?? '').trim();
  return picked.length > 0 || custom.length > 0;
}

export function hasAllAnswers(
  questions: readonly QuestionItemView[],
  selectedMap: Readonly<Record<string, readonly string[]>>,
  customMap: Readonly<Record<string, string>>,
): boolean {
  return questions.every((q) => hasAnswerForQuestion(q, selectedMap, customMap));
}
