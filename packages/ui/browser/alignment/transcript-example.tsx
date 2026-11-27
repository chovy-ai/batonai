import {
  ConversationDelegationCard,
  ConversationMarkdown,
  ConversationMessage,
  ConversationNotice,
  ConversationQuestionChoices,
  ConversationResourceCard,
  ProjectIcon,
} from '@batonai/ui/components';
import {
  ClaudeLogo,
  Eye,
  Folder,
  FolderOpen,
  GitDiff,
  GitPullRequest,
  OpenAIBlossom,
} from '@batonai/ui/icons';
import { noop } from './fixtures';

const reply =
  'Done — the resource overview card now lives in a dedicated 248px right column, so the\nconversation turns, user bubbles, queue tray, and composer all share one aligned column\nwith zero overlap. Clicking Changes, Files, or Preview expands the full inspector.';
const resources = [
  {
    id: 'changes',
    icon: <GitDiff />,
    label: 'Changes',
    meta: (
      <span className="font-mono">
        <span className="text-success-foreground">+124</span>{' '}
        <span className="text-destructive">-75</span>
      </span>
    ),
    onSelect: noop,
  },
  {
    id: 'pr',
    icon: <GitPullRequest />,
    label: 'Pull Requests',
    meta: <span className="font-mono text-success-foreground">{'#64 · Open'}</span>,
    onSelect: noop,
  },
  { id: 'files', icon: <Folder />, label: 'Files', meta: 'workspace', onSelect: noop },
  {
    id: 'preview',
    icon: <Eye />,
    label: 'Preview',
    meta: <span className="font-mono text-link">localhost:5173</span>,
    onSelect: noop,
  },
];
const choices = [
  {
    value: 'collapsed',
    label: 'Collapse to summary',
    description: 'Keep subagents visible; click to expand',
    recommended: true,
  },
  {
    value: 'expanded',
    label: 'Always expand details',
    description: 'Stream every thought and tool log live',
  },
];

export function AlignmentTranscript({ variant }: { variant: string }) {
  if (variant === 'notices') {
    return (
      <div className="grid gap-1">
        <ConversationNotice text="Switched provider · Claude Code / Sonnet 4.6 High" />
        <ConversationNotice
          text={'Subtask "Check dark border contrast" done'}
          actionLabel="View"
          onAction={noop}
        />
      </div>
    );
  }
  if (variant === 'resource') {
    return (
      <ConversationResourceCard
        header={{
          title: 'new-multica',
          icon: <ProjectIcon monogram="NM" colorKey="" />,
          trailing: <FolderOpen size={13.5} />,
          onSelect: noop,
        }}
        items={resources}
      />
    );
  }
  if (variant === 'user-message') {
    return (
      <ConversationMessage label="User message" variant="bubble">
        <p>Make the right resource card occupy its own space.</p>
      </ConversationMessage>
    );
  }
  if (variant === 'reply') {
    return <ConversationMarkdown text={reply.replaceAll('\n', '  \n')} />;
  }
  if (variant === 'questions') {
    return (
      <ConversationQuestionChoices
        label="Default display for agent activity?"
        options={choices}
        selected={['collapsed']}
        onToggle={noop}
      />
    );
  }
  return (
    <div className="grid gap-1">
      <ConversationDelegationCard
        provider="Codex"
        icon={<OpenAIBlossom size={22} />}
        title="Verify dark-mode border contrast across theme tokens"
        summary="Checked 12 light/dark border & overlay pairs, summarizing…"
        status="running"
        timestamp="22:14"
        onOpen={noop}
      />
      <ConversationDelegationCard
        provider="Claude Code"
        icon={<ClaudeLogo size={22} />}
        title="Add Storybook dark visual regression baselines"
        summary="Captured light & dark baselines, waiting to overwrite snapshots…"
        status="pending"
        timestamp="22:13"
        onOpen={noop}
      />
    </div>
  );
}
