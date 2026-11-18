import { Button } from '@batonai/ui/components';
import {
  BookOpen,
  ChevronDown,
  LayoutGrid,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
} from '@batonai/ui/icons';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { SELECT_STORY, SET_CURRENT_STORY } from 'storybook/internal/core-events';
import { addons } from 'storybook/preview-api';

const overview = { id: 'components-primitives--overview', label: '总览' };
const sections = [
  {
    label: '基础规范',
    icon: Palette,
    items: [
      { id: 'foundations-theme--tokens', label: '主题变量' },
      { id: 'foundations-theme--visual-language', label: '文字与间距' },
      { id: 'foundations-icons--catalog', label: '图标' },
    ],
  },
  {
    label: '组件预览',
    icon: LayoutGrid,
    items: [{ id: 'components-button--workbench', label: '按钮' }],
  },
];

const standalone = typeof window !== 'undefined' && window.parent === window;

function selectPreviewStory(storyId: string) {
  addons.getChannel().emit(SET_CURRENT_STORY, { storyId, viewMode: 'story' });
}

function StoryLink({
  id,
  activeId,
  globals,
  children,
}: {
  id: string;
  activeId: string;
  globals: string;
  children: ReactNode;
}) {
  const href = standalone
    ? `./iframe.html?id=${id}&viewMode=story${globals}`
    : `./?path=/story/${id}${globals}`;

  return (
    <a
      className="catalog-story-link"
      href={href}
      target={standalone ? undefined : '_top'}
      aria-current={activeId === id ? 'page' : undefined}
      onClick={(event) => {
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        ) {
          return;
        }
        event.preventDefault();
        if (id === activeId) {
          return;
        }

        if (standalone) {
          window.history.pushState(null, '', event.currentTarget.href);
          selectPreviewStory(id);
        } else {
          // The manager handles this event with its React Router navigation.
          addons.getChannel().emit(SELECT_STORY, { storyId: id });
        }
      }}
    >
      {children}
    </a>
  );
}

export function CatalogNavigation({
  activeId,
  theme,
  children,
}: {
  activeId: string;
  theme: 'light' | 'dark' | 'system';
  children: ReactNode;
}) {
  const navId = useId();
  const globals = theme === 'system' ? '' : `&globals=theme:${theme}`;
  const [expanded, setExpanded] = useState(
    () => typeof window === 'undefined' || window.matchMedia('(min-width: 720px)').matches,
  );
  useEffect(() => {
    if (!standalone) {
      return;
    }
    const restoreStory = () => {
      const storyId = new URLSearchParams(window.location.search).get('id');
      if (storyId && storyId !== activeId) {
        selectPreviewStory(storyId);
      }
    };
    window.addEventListener('popstate', restoreStory);
    return () => window.removeEventListener('popstate', restoreStory);
  }, [activeId]);

  return (
    <div className="catalog-shell" data-navigation={expanded ? 'open' : 'closed'}>
      <aside className="catalog-sidebar" aria-label="BatonAI 设计库">
        <header className="catalog-sidebar-header">
          {expanded && (
            <div>
              <strong>设计库</strong>
              <span>BatonAI UI</span>
            </div>
          )}
          <Button
            variant="ghost"
            size="icon"
            aria-expanded={expanded}
            aria-label={expanded ? '收起目录' : '展开目录'}
            aria-controls={navId}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? (
              <PanelLeftClose aria-hidden="true" />
            ) : (
              <PanelLeftOpen aria-hidden="true" />
            )}
          </Button>
        </header>
        <nav id={navId} hidden={!expanded} aria-label="设计目录">
          <StoryLink id={overview.id} activeId={activeId} globals={globals}>
            <BookOpen size={16} aria-hidden="true" />
            {overview.label}
          </StoryLink>
          {sections.map(({ label, icon: Icon, items }) => (
            <details open key={label} className="catalog-sidebar-section">
              <summary>
                <Icon size={16} aria-hidden="true" />
                <span>{label}</span>
                <ChevronDown size={13} aria-hidden="true" className="catalog-sidebar-chevron" />
              </summary>
              <ul>
                {items.map((item) => (
                  <li key={item.id}>
                    <StoryLink id={item.id} activeId={activeId} globals={globals}>
                      {item.label}
                    </StoryLink>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </nav>
      </aside>
      <div className="catalog-content">{children}</div>
    </div>
  );
}
