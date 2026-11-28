import { useMemo, useState } from 'react';
import { usePersistCallback } from '../src';
import { Button, ConversationComposer, type ConversationComposerProps } from '../src/components';

/** Controlled queue editing example: saving and stopping remain distinct actions. */
export function ComposerQueueEditExample() {
  const original = 'Run typecheck and unit tests after editing';
  const [value, setValue] = useState(original);
  const [editing, setEditing] = useState(true);
  const [saved, setSaved] = useState('');
  const [stops, setStops] = useState(0);
  const cancel = usePersistCallback(() => {
    setEditing(false);
    setValue('Unsent draft');
  });
  const edit = usePersistCallback(() => {
    setEditing(true);
    setValue(original);
  });
  const save = usePersistCallback(() => {
    setSaved(value);
    cancel();
  });
  const stop = usePersistCallback(() => setStops((count) => count + 1));
  const editingState = useMemo<ConversationComposerProps['editing']>(
    () =>
      editing
        ? {
            label: 'Editing #2',
            cancelLabel: 'Cancel',
            onCancel: cancel,
          }
        : undefined,
    [editing],
  );
  const submitAction = useMemo<ConversationComposerProps['submitAction']>(
    () => ({
      label: 'Stop',
      status: 'ready',
      intent: 'stop',
      onActivate: stop,
    }),
    [],
  );
  const secondaryAction = useMemo<ConversationComposerProps['secondaryAction']>(
    () =>
      editing
        ? {
            label: 'Save',
            status: value.trim() ? 'ready' : 'disabled',
            intent: 'save',
            onActivate: save,
          }
        : undefined,
    [editing, value],
  );
  return (
    <div className="mx-auto grid w-full max-w-185 gap-4 p-4">
      <ConversationComposer
        label="Edit queued message"
        value={value}
        onValueChange={setValue}
        editing={editingState}
        submitAction={submitAction}
        secondaryAction={secondaryAction}
      />
      <Button onClick={edit}>Edit queue item</Button>
      <output aria-label="Saved message">{saved}</output>
      <output aria-label="Stop count">{stops}</output>
    </div>
  );
}
