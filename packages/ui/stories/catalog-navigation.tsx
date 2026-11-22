import { usePersistCallback } from '@batonai/ui';
import { AttentionDot, Button, Link, Tooltip } from '@batonai/ui/components';
import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  FileText,
  GripVertical,
  Layers,
  LayoutGrid,
  ListChecks,
  LoaderCircle,
  MessageSquare,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightOpen,
  RectangleHorizontal,
  Shapes,
  SwatchBook,
  Table2,
  TriangleAlert,
  Type,
} from '@batonai/ui/icons';
import { type MouseEvent, type ReactNode, useEffect, useId, useState } from 'react';
import { SELECT_STORY, SET_CURRENT_STORY } from 'storybook/internal/core-events';
import { addons } from 'storybook/preview-api';
import { CatalogThemeSwitch, CatalogThemeToggle } from './catalog-theme-switch';

// Item icons appear in the collapsed rail, so every entry needs a distinct one.
const overview = { id: 'components-primitives--overview', label: '总览', icon: BookOpen };
const sections: readonly {
  label: string;
  items: readonly {
    id: string;
    label: string;
    icon: typeof BookOpen;
    needsAttention?: boolean;
  }[];
}[] = [
  {
    label: '基础规范',
    items: [
      { id: 'foundations-theme--tokens', label: '主题变量', icon: SwatchBook },
      { id: 'foundations-theme--visual-language', label: '文字与间距', icon: Type },
      { id: 'foundations-icons--catalog', label: '图标', icon: Shapes },
    ],
  },
  {
    label: '组件预览',
    items: [
      { id: 'components-button--workbench', label: '按钮', icon: RectangleHorizontal },
      { id: 'components-forms--workbench', label: '表单控件', icon: ListChecks },
      {
        id: 'components-message-composer--workbench',
        label: '智能体对话',
        icon: MessageSquare,
      },
      { id: 'components-overlays--workbench', label: '浮层与菜单', icon: Layers },
      { id: 'components-feedback--workbench', label: '状态与反馈', icon: TriangleAlert },
      { id: 'components-lists-and-search--workbench', label: '列表与搜索', icon: Table2 },
      { id: 'components-kanban--workbench', label: '任务看板', icon: LayoutGrid },
      { id: 'components-desktop-layout--workbench', label: '桌面布局', icon: PanelRightOpen },
      { id: 'components-page-compositions--workbench', label: '页面骨架', icon: Monitor },
      { id: 'components-scrollbars--workbench', label: '滚动条', icon: GripVertical },
      { id: 'components-date-and-time--workbench', label: '日期与时间', icon: CalendarDays },
      { id: 'components-data-display--workbench', label: '数据展示', icon: FileText },
      { id: 'components-run-details--workbench', label: '运行详情', icon: LoaderCircle },
    ],
  },
];

const standalone = typeof window !== 'undefined' && window.parent === window;

// Each story change remounts the decorator, so the sidebar state lives in storage
// (design.md「状态记忆」: sidebar open state is remembered).
const navigationKey = 'batonai-storybook:catalog-navigation';
const collapsedSectionsKey = 'batonai-storybook:collapsed-sections';

function readCollapsedSections() {
  if (typeof window === 'undefined') {
    return [];
  }
  const stored = window.localStorage.getItem(collapsedSectionsKey) ?? '';
  return sections.map(({ label }) => label).filter((label) => stored.split('|').includes(label));
}

function readExpanded() {
  if (typeof window === 'undefined') {
    return true;
  }
  const stored = window.localStorage.getItem(navigationKey);
  return stored === null ? window.matchMedia('(min-width: 720px)').matches : stored === 'open';
}

function selectPreviewStory(storyId: string) {
  addons.getChannel().emit(SET_CURRENT_STORY, { storyId, viewMode: 'story' });
}

function StoryLink({
  id,
  activeId,
  globals,
  label,
  needsAttention,
  children,
}: {
  id: string;
  activeId: string;
  globals: string;
  /** Accessible name and tooltip for icon-only links in the collapsed rail. */
  label?: string;
  needsAttention?: boolean;
  children: ReactNode;
}) {
  const href = standalone
    ? `./iframe.html?id=${id}&viewMode=story${globals}`
    : `./?path=/story/${id}${globals}`;

  const selected = activeId === id || id === `${activeId.split('--')[0]}--workbench`;
  const link = (
    <Link
      variant="unstyled"
      className="catalog-story-link"
      href={href}
      aria-label={label}
      aria-description={needsAttention ? '需要关注' : undefined}
      target={standalone ? undefined : '_top'}
      aria-current={selected ? 'page' : undefined}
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
      {needsAttention && <AttentionDot />}
    </Link>
  );
  const tooltip = needsAttention ? (label ? `${label}，需要关注` : '需要关注') : label;
  return tooltip ? (
    <Tooltip side="right" content={tooltip}>
      {link}
    </Tooltip>
  ) : (
    link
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
  const [expanded, setExpanded] = useState(readExpanded);
  const [collapsedSections, setCollapsedSections] = useState(readCollapsedSections);
  const toggleSection = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    event.preventDefault();
    const label = event.currentTarget.dataset.section;
    if (!label) {
      return;
    }
    const next = collapsedSections.includes(label)
      ? collapsedSections.filter((section) => section !== label)
      : [...collapsedSections, label];
    window.localStorage.setItem(collapsedSectionsKey, next.join('|'));
    setCollapsedSections(next);
  });
  const toggleExpanded = () => {
    const next = !expanded;
    window.localStorage.setItem(navigationKey, next ? 'open' : 'closed');
    setExpanded(next);
  };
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
            onClick={toggleExpanded}
          >
            {expanded ? (
              <PanelLeftClose aria-hidden="true" />
            ) : (
              <PanelLeftOpen aria-hidden="true" />
            )}
          </Button>
        </header>
        {!expanded && (
          <nav className="catalog-rail baton-scrollbar" aria-label="设计目录">
            <StoryLink
              id={overview.id}
              activeId={activeId}
              globals={globals}
              label={overview.label}
            >
              <overview.icon size={16} aria-hidden="true" />
            </StoryLink>
            {sections.map(({ label, items }) => (
              <ul key={label} aria-label={label}>
                {items.map((item) => (
                  <li key={item.id}>
                    <StoryLink
                      id={item.id}
                      activeId={activeId}
                      globals={globals}
                      label={item.label}
                      needsAttention={item.needsAttention}
                    >
                      <item.icon size={16} aria-hidden="true" />
                    </StoryLink>
                  </li>
                ))}
              </ul>
            ))}
          </nav>
        )}
        <nav id={navId} hidden={!expanded} aria-label="设计目录" className="baton-scrollbar">
          <StoryLink id={overview.id} activeId={activeId} globals={globals}>
            <BookOpen size={16} aria-hidden="true" />
            {overview.label}
          </StoryLink>
          {sections.map(({ label, items }) => (
            <div key={label} className="catalog-sidebar-section">
              <Button
                variant="ghost"
                size="sm"
                data-section={label}
                aria-expanded={!collapsedSections.includes(label)}
                aria-controls={`${navId}-${items[0]?.id}`}
                onClick={toggleSection}
              >
                <span>{label}</span>
                <ChevronDown size={13} aria-hidden="true" className="catalog-sidebar-chevron" />
              </Button>
              <ul id={`${navId}-${items[0]?.id}`} hidden={collapsedSections.includes(label)}>
                {items.map((item) => (
                  <li key={item.id}>
                    <StoryLink
                      id={item.id}
                      activeId={activeId}
                      globals={globals}
                      needsAttention={item.needsAttention}
                    >
                      <item.icon size={16} aria-hidden="true" />
                      {item.label}
                    </StoryLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <footer className="catalog-sidebar-footer">
          {expanded ? <CatalogThemeSwitch theme={theme} /> : <CatalogThemeToggle theme={theme} />}
        </footer>
      </aside>
      <div className="catalog-content baton-scrollbar">{children}</div>
    </div>
  );
}
