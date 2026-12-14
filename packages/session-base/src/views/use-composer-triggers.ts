import { usePersistCallback } from '@batonai/ui';
import {
  type ComposerTriggerOption,
  type ComposerTriggerState,
  replaceComposerTrigger,
} from '@batonai/ui/components';
import { useEffect, useState } from 'react';
import type { ISessionBaseService } from '../session-base/contract/session-base.interface';

export interface ComposerTriggerLabels {
  readonly compactCommandDesc: string;
  readonly clearCommandDesc: string;
  readonly commandBadge: string;
  readonly skillBadge: string;
  readonly folderBadge: string;
}

function splitDirectoryQuery(query: string): {
  readonly dirPrefix: string;
  readonly filterTerm: string;
} {
  const normalized = query.replace(/^\/+/, '');
  const slashIndex = normalized.lastIndexOf('/');
  if (slashIndex < 0) {
    return { dirPrefix: '', filterTerm: normalized.toLowerCase() };
  }
  return {
    dirPrefix: normalized.slice(0, slashIndex),
    filterTerm: normalized.slice(slashIndex + 1).toLowerCase(),
  };
}

export function useComposerTriggers(
  sessionBase: ISessionBaseService,
  sessionKey: string,
  labels: ComposerTriggerLabels,
) {
  const [trigger, setTrigger] = useState<ComposerTriggerState | undefined>(undefined);
  const [options, setOptions] = useState<readonly ComposerTriggerOption[]>([]);
  const [knownSkillNames, setKnownSkillNames] = useState<readonly string[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!trigger) {
      setOptions([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const query = trigger.query.toLowerCase();

    if (trigger.kind === 'command') {
      void sessionBase
        .listSkills(sessionKey)
        .then((skills) => {
          if (cancelled) {
            return;
          }
          setKnownSkillNames(skills.map((skill) => skill.name));
          const builtins: ComposerTriggerOption[] = [
            {
              id: 'cmd:compact',
              label: '/compact',
              description: labels.compactCommandDesc,
              badge: labels.commandBadge,
              kind: 'command',
            },
            {
              id: 'cmd:clear',
              label: '/clear',
              description: labels.clearCommandDesc,
              badge: labels.commandBadge,
              kind: 'command',
            },
          ];
          const skillOptions: ComposerTriggerOption[] = skills.map((skill) => ({
            id: `skill:${skill.name}`,
            label: `/${skill.name}`,
            description: skill.description,
            badge: labels.skillBadge,
            kind: 'skill',
          }));
          setOptions(
            [...builtins, ...skillOptions].filter(
              (item) =>
                item.label.toLowerCase().includes(query) ||
                (item.description?.toLowerCase().includes(query) ?? false),
            ),
          );
          setActiveIndex(0);
        })
        .finally(() => {
          if (!cancelled) {
            setLoading(false);
          }
        });
    } else {
      const { dirPrefix, filterTerm } = splitDirectoryQuery(trigger.query);
      void sessionBase
        .listWorkspaceDirectory(sessionKey, dirPrefix)
        .then((entries) => {
          if (cancelled) {
            return;
          }
          setOptions(
            entries
              .filter((entry) => {
                if (!filterTerm) {
                  return true;
                }
                const leaf = entry.path.split('/').pop() ?? entry.path;
                return (
                  leaf.toLowerCase().includes(filterTerm) ||
                  entry.path.toLowerCase().includes(query)
                );
              })
              .slice(0, 20)
              .map((entry) => {
                const slashIdx = entry.path.lastIndexOf('/');
                const leaf = slashIdx >= 0 ? entry.path.slice(slashIdx + 1) : entry.path;
                const parentDir = slashIdx > 0 ? entry.path.slice(0, slashIdx) : undefined;
                return {
                  id: `path:${entry.path}`,
                  label: leaf,
                  value: entry.path,
                  description: parentDir,
                  badge: entry.kind === 'directory' ? labels.folderBadge : undefined,
                  kind: entry.kind,
                };
              }),
          );
          setActiveIndex(0);
        })
        .finally(() => {
          if (!cancelled) {
            setLoading(false);
          }
        });
    }
    return () => {
      cancelled = true;
    };
  }, [
    labels.clearCommandDesc,
    labels.commandBadge,
    labels.compactCommandDesc,
    labels.folderBadge,
    labels.skillBadge,
    sessionBase,
    sessionKey,
    trigger,
  ]);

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
      const fullPath = option.value ?? option.label;
      sessionBase.addPath(sessionKey, { path: fullPath, kind: option.kind });
      const nextText = replaceComposerTrigger(model.draftText, trigger, `@${fullPath} `);
      sessionBase.setDraftText(sessionKey, nextText);
      setTrigger(undefined);
      return;
    }
    const nextText = replaceComposerTrigger(model.draftText, trigger, `${option.label} `);
    sessionBase.setDraftText(sessionKey, nextText);
    setTrigger(undefined);
  });

  const handleNavigate = usePersistCallback((dir: 'up' | 'down' | 'accept' | 'close') => {
    if (!trigger) {
      return false;
    }
    if (dir === 'close') {
      setTrigger(undefined);
      return true;
    }
    if (options.length === 0) {
      return false;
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
    knownSkillNames,
    loading,
    activeIndex,
    setActiveIndex,
    handleSelectOption,
    handleNavigate,
  };
}
