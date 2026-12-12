import { type MouseEvent, memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import type { SettingsDialogProps } from './settings-dialog';

interface Props {
  label: string;
  header: ReactNode;
  footer: ReactNode;
  groups: SettingsDialogProps['groups'];
  section: string;
  onSelect: (event: MouseEvent<HTMLButtonElement>) => void;
}

export const SettingsNavigation = memo(function SettingsNavigation({
  label,
  header,
  footer,
  groups,
  section,
  onSelect,
}: Props) {
  return (
    <aside
      aria-label={label}
      data-slot="settings-navigation"
      className="flex shrink-0 flex-col bg-sidebar md:w-52"
    >
      <div className="hidden h-17 shrink-0 px-4 pt-4.5 md:block">{header}</div>
      <div className="mx-4 -mb-px hidden h-px shrink-0 ring-shadow-top md:block" />
      <nav
        aria-label={label}
        className="baton-scrollbar flex min-h-0 flex-1 gap-3 overflow-auto px-3 py-3 md:block md:pt-5"
      >
        {groups.map((group) => (
          <div key={group.id} className="shrink-0 md:mb-4.75">
            <p className="hidden h-5 px-2.5 text-micro leading-3 font-semibold text-faint-foreground md:block">
              {group.label}
            </p>
            <ul className="flex gap-0.75 md:flex-col">
              {group.sections.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    data-section={item.id}
                    onClick={onSelect}
                    aria-current={section === item.id ? 'true' : undefined}
                    className={cn(
                      'relative flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-left text-task-body whitespace-nowrap text-muted-foreground outline-none hover:bg-selection focus-visible:ring-shadow-control [&>svg]:size-3.75 [&>svg]:shrink-0',
                      section === item.id &&
                        "bg-selection font-medium text-foreground before:absolute before:left-0 before:h-4.5 before:w-selection-marker before:rounded-full before:bg-accent before:content-['']",
                    )}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                    {item.count !== undefined && (
                      <span className="ml-auto pl-2 font-mono text-task-chip text-faint-foreground">
                        {item.count}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="hidden shrink-0 px-5 pb-3 text-task-chip text-faint-foreground md:block">
        {footer}
      </div>
    </aside>
  );
});
