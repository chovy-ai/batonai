import { usePersistCallback } from '@batonai/ui';
import {
  type ComposerTriggerOption,
  type ComposerTriggerState,
  replaceComposerTrigger,
} from '@batonai/ui/components';
import { useEffect, useState } from 'react';
import type { ISessionBaseService } from '../session-base/session-base.interface';

export function useComposerTriggers(
  sessionBase: ISessionBaseService,
  sessionKey: string,
  compactCommandDesc: string,
  clearCommandDesc: string,
) {
  const [trigger, setTrigger] = useState<ComposerTriggerState | undefined>(undefined);
  const [options, setOptions] = useState<readonly ComposerTriggerOption[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!trigger) {
      setOptions([]);
      return;
    }
    let cancelled = false;
    const query = trigger.query.toLowerCase();
    if (trigger.kind === 'command') {
      void sessionBase.listSkills(sessionKey).then((skills) => {
        if (cancelled) {
          return;
        }
        const builtins: ComposerTriggerOption[] = [
          {
            id: 'cmd:compact',
            label: '/compact',
            description: compactCommandDesc,
            kind: 'command',
          },
          { id: 'cmd:clear', label: '/clear', description: clearCommandDesc, kind: 'command' },
        ];
        const skillOptions: ComposerTriggerOption[] = skills.map((skill) => ({
          id: `skill:${skill.name}`,
          label: `/${skill.name}`,
          description: skill.description,
          kind: 'skill',
        }));
        setOptions(
          [...builtins, ...skillOptions].filter((item) => item.label.toLowerCase().includes(query)),
        );
        setActiveIndex(0);
      });
    } else {
      void sessionBase.listWorkspaceDirectory(sessionKey, '').then((entries) => {
        if (cancelled) {
          return;
        }
        setOptions(
          entries
            .filter((entry) => entry.path.toLowerCase().includes(query))
            .slice(0, 12)
            .map((entry) => ({
              id: `path:${entry.path}`,
              label: entry.path,
              kind: entry.kind,
            })),
        );
        setActiveIndex(0);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [clearCommandDesc, compactCommandDesc, sessionBase, sessionKey, trigger]);

  const handleSelectOption = usePersistCallback((option: ComposerTriggerOption) => {
    const model = sessionBase.session(sessionKey);
    if (!model || !trigger) {
      return;
    }
    if (option.id === 'cmd:clear') {
      sessionBase.setDraftText(sessionKey, '');
      setTrigger(undefined);
      return;
    }
    if (option.id === 'cmd:compact') {
      sessionBase.setDraftText(sessionKey, '');
      setTrigger(undefined);
      void sessionBase.runSlashCommand(sessionKey, 'compact');
      return;
    }
    if (option.kind === 'file' || option.kind === 'directory') {
      sessionBase.addPath(sessionKey, { path: option.label, kind: option.kind });
    }
    const nextText = replaceComposerTrigger(model.draftText, trigger, `${option.label} `);
    sessionBase.setDraftText(sessionKey, nextText);
    setTrigger(undefined);
  });

  const handleNavigate = usePersistCallback((dir: 'up' | 'down' | 'accept' | 'close') => {
    if (!trigger || options.length === 0) {
      return false;
    }
    if (dir === 'close') {
      setTrigger(undefined);
      return true;
    }
    if (dir === 'up') {
      setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
      return true;
    }
    if (dir === 'down') {
      setActiveIndex((prev) => (prev + 1) % options.length);
      return true;
    }
    const chosen = options[activeIndex];
    if (chosen) {
      handleSelectOption(chosen);
      return true;
    }
    return false;
  });

  return {
    trigger,
    setTrigger,
    options,
    activeIndex,
    handleSelectOption,
    handleNavigate,
  };
}
