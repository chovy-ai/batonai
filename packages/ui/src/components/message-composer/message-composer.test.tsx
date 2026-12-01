import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '../button/button';
import { Textarea } from '../textarea/textarea';
import { MessageComposer } from './message-composer';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function getEditor() {
  const editor = container.querySelector('textarea');
  assert(editor, 'Expected a textarea');
  return editor;
}

function getButton(label: string) {
  const button = [...container.querySelectorAll('button')].find(
    (candidate) => (candidate.getAttribute('aria-label') ?? candidate.textContent) === label,
  );
  assert(button, `Expected a button with label ${label}`);
  return button;
}

function pressEnter(target: HTMLElement, options: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', {
    key: 'Enter',
    bubbles: true,
    cancelable: true,
    ...options,
  });
  act(() => target.dispatchEvent(event));
  return event;
}

describe('MessageComposer', () => {
  it('renders a named group and sends one intent from each primary action', () => {
    const submit = vi.fn();
    const stop = vi.fn();
    const submitForm = vi.fn();
    act(() =>
      root.render(
        <form onSubmit={submitForm}>
          <MessageComposer
            label="撰写消息"
            editor={<Textarea aria-label="消息" />}
            attachments={<span>日志附件</span>}
            tools={<Button>更多操作</Button>}
            feedback={<p role="status">草稿已恢复</p>}
            submitAction={{ label: '发送', onActivate: submit, status: 'ready' }}
            secondaryAction={{ label: '停止本轮', onActivate: stop, status: 'ready' }}
          />
        </form>,
      ),
    );

    const group = container.querySelector('fieldset');
    assert(group, 'Expected a composer group');
    expect(group.querySelector('legend')?.textContent).toBe('撰写消息');
    expect(group.textContent).toContain('日志附件');
    expect(group.querySelector('[role="status"]')?.textContent).toBe('草稿已恢复');

    const sendButton = getButton('发送');
    expect(sendButton.type).toBe('button');
    expect(sendButton.getAttribute('aria-keyshortcuts')).toBe('Meta+Enter Control+Enter');
    act(() => sendButton.click());
    expect(submit).toHaveBeenCalledTimes(1);
    expect(pressEnter(getEditor(), { metaKey: true }).defaultPrevented).toBe(true);
    expect(submit).toHaveBeenCalledTimes(2);
    expect(pressEnter(getEditor(), { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(submit).toHaveBeenCalledTimes(3);

    act(() => getButton('停止本轮').click());
    expect(stop).toHaveBeenCalledOnce();
    expect(submit).toHaveBeenCalledTimes(3);
    expect(submitForm).not.toHaveBeenCalled();
  });

  it('keeps Enter and composition in the editor and scopes the shortcut to editing', () => {
    const submit = vi.fn();
    act(() =>
      root.render(
        <MessageComposer
          label="撰写消息"
          editor={<Textarea aria-label="消息" />}
          tools={<Button>更多操作</Button>}
          submitAction={{ label: '发送', onActivate: submit, status: 'ready' }}
        />,
      ),
    );

    const editor = getEditor();
    expect(pressEnter(editor).defaultPrevented).toBe(false);
    expect(pressEnter(editor, { ctrlKey: true, isComposing: true }).defaultPrevented).toBe(false);
    pressEnter(editor, { ctrlKey: true, repeat: true });
    pressEnter(editor, { ctrlKey: true, shiftKey: true });
    pressEnter(editor, { ctrlKey: true, altKey: true });
    pressEnter(getButton('更多操作'), { ctrlKey: true });
    expect(submit).not.toHaveBeenCalled();
  });

  it('defers to an editor which consumes the shortcut', () => {
    const submit = vi.fn();
    act(() =>
      root.render(
        <MessageComposer
          label="撰写消息"
          editor={<Textarea aria-label="消息" onKeyDown={(event) => event.preventDefault()} />}
          submitAction={{ label: '发送', onActivate: submit, status: 'ready' }}
        />,
      ),
    );

    pressEnter(getEditor(), { ctrlKey: true });
    expect(submit).not.toHaveBeenCalled();
  });

  it('ignores the editor shortcut on a read-only textarea', () => {
    const submit = vi.fn();
    act(() =>
      root.render(
        <MessageComposer
          label="撰写消息"
          editor={<Textarea aria-label="消息" readOnly />}
          submitAction={{ label: '发送', onActivate: submit, status: 'ready' }}
        />,
      ),
    );

    expect(pressEnter(getEditor(), { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(submit).not.toHaveBeenCalled();
  });

  it('routes the editing shortcut to queueing while the primary button stops the turn', () => {
    const queue = vi.fn();
    const stop = vi.fn();
    act(() =>
      root.render(
        <MessageComposer
          label="撰写消息"
          editor={<Textarea aria-label="消息" />}
          submitAction={{ label: '停止', onActivate: stop, status: 'ready', intent: 'stop' }}
          secondaryAction={{
            label: '排队发送',
            onActivate: queue,
            status: 'ready',
            intent: 'send',
          }}
        />,
      ),
    );

    const stopButton = getButton('停止');
    expect(stopButton.hasAttribute('aria-keyshortcuts')).toBe(false);
    expect(getButton('排队发送').getAttribute('aria-keyshortcuts')).toBe(
      'Meta+Enter Control+Enter',
    );
    expect(pressEnter(getEditor(), { metaKey: true }).defaultPrevented).toBe(true);
    expect(queue).toHaveBeenCalledOnce();
    expect(stop).not.toHaveBeenCalled();
    act(() => stopButton.click());
    expect(stop).toHaveBeenCalledOnce();
  });

  it('routes the editing shortcut to an override and leaves the queue button click-only', () => {
    const queue = vi.fn();
    const steer = vi.fn();
    act(() =>
      root.render(
        <MessageComposer
          label="撰写消息"
          editor={<Textarea aria-label="消息" />}
          submitAction={{ label: '停止', onActivate: vi.fn(), status: 'ready', intent: 'stop' }}
          secondaryAction={{
            label: '排队发送',
            onActivate: queue,
            status: 'ready',
            intent: 'send',
          }}
          shortcutAction={{ label: '引导', onActivate: steer, status: 'ready', intent: 'send' }}
        />,
      ),
    );

    expect(getButton('排队发送').hasAttribute('aria-keyshortcuts')).toBe(false);
    expect(pressEnter(getEditor(), { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(steer).toHaveBeenCalledOnce();
    expect(queue).not.toHaveBeenCalled();
    act(() => getButton('排队发送').click());
    expect(queue).toHaveBeenCalledOnce();
  });

  it('saves the queue edit with Mod+Enter while retaining a separate stop action', () => {
    const save = vi.fn();
    const stop = vi.fn();
    act(() =>
      root.render(
        <MessageComposer
          label="Edit queued message"
          appearance="dock"
          editor={<Textarea aria-label="Message" />}
          submitAction={{ label: 'Stop', onActivate: stop, status: 'ready', intent: 'stop' }}
          secondaryAction={{ label: 'Save', onActivate: save, status: 'ready', intent: 'save' }}
        />,
      ),
    );
    const saveButton = getButton('Save');
    expect(saveButton.getAttribute('aria-keyshortcuts')).toBe('Meta+Enter Control+Enter');
    expect(saveButton.querySelector('[data-icon="arrow-up"]')).toBeNull();
    pressEnter(getEditor(), { metaKey: true, isComposing: true });
    expect(save).not.toHaveBeenCalled();
    pressEnter(getEditor(), { metaKey: true });
    expect(save).toHaveBeenCalledOnce();
    expect(stop).not.toHaveBeenCalled();
    const stopButton = container.querySelector<HTMLButtonElement>('button[aria-label="Stop"]');
    assert(stopButton);
    act(() => stopButton.click());
    expect(stop).toHaveBeenCalledOnce();
  });

  it.each(['pending', 'disabled'] as const)('blocks a %s submit action', (status) => {
    const submit = vi.fn();
    act(() =>
      root.render(
        <MessageComposer
          label="撰写消息"
          editor={<Textarea aria-label="消息" />}
          submitAction={{ label: '发送', onActivate: submit, status, disabledReason: '暂不可发送' }}
        />,
      ),
    );

    const sendButton = getButton('发送');
    expect(sendButton.disabled).toBe(true);
    expect(sendButton.getAttribute('aria-busy')).toBe(status === 'pending' ? 'true' : null);
    const reasonId = sendButton.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(reasonId)?.textContent).toBe('暂不可发送');

    act(() => sendButton.click());
    pressEnter(getEditor(), { ctrlKey: true });
    expect(submit).not.toHaveBeenCalled();
  });

  it('renders a single-layer card in dock mode without header and a 2-layer tray when header is provided', () => {
    const submit = vi.fn();
    act(() =>
      root.render(
        <MessageComposer
          label="撰写消息"
          appearance="dock"
          editor={<Textarea aria-label="消息" />}
          submitAction={{ label: '发送', onActivate: submit, status: 'ready' }}
        />,
      ),
    );

    expect(container.querySelector('[data-slot="message-composer-tray"]')).toBeNull();
    expect(container.querySelector('[data-slot="message-composer-header"]')).toBeNull();

    act(() =>
      root.render(
        <MessageComposer
          label="撰写消息"
          appearance="dock"
          header={<span>工作目录</span>}
          editor={<Textarea aria-label="消息" />}
          submitAction={{ label: '发送', onActivate: submit, status: 'ready' }}
        />,
      ),
    );

    expect(container.querySelector('[data-slot="message-composer-tray"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="message-composer-header"]')?.textContent).toBe(
      '工作目录',
    );
  });
  it('renders a unified single-layer comment card while preserving editor submit intent', () => {
    const submit = vi.fn();
    act(() =>
      root.render(
        <MessageComposer
          label="Comment"
          appearance="comment"
          editor={<Textarea variant="dock-compact" aria-label="Comment text" />}
          tools={<Button>Add attachment</Button>}
          submitAction={{ label: 'Send comment', status: 'ready', onActivate: submit }}
        />,
      ),
    );
    const surface = container.querySelector('[data-slot="message-composer-surface"]');
    const toolbar = container.querySelector('[data-slot="message-composer-toolbar"]');
    expect(surface?.contains(toolbar)).toBe(true);
    expect(container.querySelector('[data-slot="message-composer-tray"]')).toBeNull();
    pressEnter(getEditor(), { metaKey: true });
    expect(submit).toHaveBeenCalledOnce();
    pressEnter(getButton('Add attachment'), { metaKey: true });
    expect(submit).toHaveBeenCalledOnce();
  });
});
