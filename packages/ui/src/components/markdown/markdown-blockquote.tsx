import {
  Children,
  type ComponentProps,
  cloneElement,
  isValidElement,
  memo,
  type ReactNode,
} from 'react';
import {
  Info,
  Lightbulb,
  type LucideIcon,
  MessageSquareWarning,
  OctagonAlert,
  Star,
  TriangleAlert,
} from '../../icons';
import { cn } from '../../lib/cn';

export type MarkdownBlockquoteProps = ComponentProps<'blockquote'>;

type CalloutKind = 'note' | 'tip' | 'important' | 'warning' | 'caution' | 'insight';

interface CalloutConfig {
  readonly label: string;
  readonly icon: LucideIcon;
  readonly borderClass: string;
  readonly titleClass: string;
}

const CALLOUT_CONFIGS: Readonly<Record<CalloutKind, CalloutConfig>> = {
  note: {
    label: 'Note',
    icon: Info,
    borderClass: 'border-callout-note/70',
    titleClass: 'text-callout-note-foreground',
  },
  tip: {
    label: 'Tip',
    icon: Lightbulb,
    borderClass: 'border-callout-tip/70',
    titleClass: 'text-callout-tip-foreground',
  },
  important: {
    label: 'Important',
    icon: MessageSquareWarning,
    borderClass: 'border-callout-important/70',
    titleClass: 'text-callout-important-foreground',
  },
  warning: {
    label: 'Warning',
    icon: TriangleAlert,
    borderClass: 'border-callout-warning/70',
    titleClass: 'text-callout-warning-foreground',
  },
  caution: {
    label: 'Caution',
    icon: OctagonAlert,
    borderClass: 'border-callout-caution/70',
    titleClass: 'text-callout-caution-foreground',
  },
  insight: {
    label: 'Insight',
    icon: Star,
    borderClass: 'border-info',
    titleClass: 'text-info-foreground',
  },
};

const ALERT_MARKER_PATTERN = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\s*\n|\s+|$)/i;
const INSIGHT_MARKER_PATTERN = /^\s*★\s*Insight(?:\s*[-—–:]\s*|\s*\n|\s+|$)/i;

function extractLeadingText(node: ReactNode): string {
  if (typeof node === 'string') {
    return node;
  }
  if (Array.isArray(node)) {
    return extractLeadingText(node[0]);
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractLeadingText(node.props.children);
  }
  return '';
}

function stripLeadingMarker(node: ReactNode, pattern: RegExp): ReactNode {
  if (typeof node === 'string') {
    return node.replace(pattern, '');
  }
  if (Array.isArray(node)) {
    if (node.length === 0) {
      return node;
    }
    const [first, ...rest] = node;
    const stripped = stripLeadingMarker(first, pattern);
    if (stripped === '' || stripped === null) {
      const nextFirst = rest[0];
      if (isValidElement(nextFirst) && nextFirst.type === 'br') {
        return rest.slice(1);
      }
      return rest;
    }
    return [stripped, ...rest];
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return cloneElement(node, undefined, stripLeadingMarker(node.props.children, pattern));
  }
  return node;
}

function detectCallout(children: ReactNode): { kind: CalloutKind; body: ReactNode[] } | null {
  const nodes = Children.toArray(children).filter(
    (child) => !(typeof child === 'string' && child.trim() === ''),
  );
  const first = nodes[0];
  if (!first) {
    return null;
  }
  const leading = extractLeadingText(first);
  const alertMatch = ALERT_MARKER_PATTERN.exec(leading);
  if (alertMatch?.[1]) {
    const kind = alertMatch[1].toLowerCase() as CalloutKind;
    const strippedFirst = stripLeadingMarker(first, ALERT_MARKER_PATTERN);
    const hasRemaining = extractLeadingText(strippedFirst).trim().length > 0;
    const body = hasRemaining ? [strippedFirst, ...nodes.slice(1)] : nodes.slice(1);
    return { kind, body };
  }
  if (INSIGHT_MARKER_PATTERN.test(leading)) {
    const strippedFirst = stripLeadingMarker(first, INSIGHT_MARKER_PATTERN);
    const hasRemaining = extractLeadingText(strippedFirst).trim().length > 0;
    const body = hasRemaining ? [strippedFirst, ...nodes.slice(1)] : nodes.slice(1);
    return { kind: 'insight', body };
  }
  return null;
}

export const MarkdownBlockquote = memo(function MarkdownBlockquote({
  children,
  className,
  ...props
}: MarkdownBlockquoteProps) {
  const callout = detectCallout(children);
  if (!callout) {
    return (
      <blockquote className={className} {...props}>
        {children}
      </blockquote>
    );
  }

  const config = CALLOUT_CONFIGS[callout.kind];
  const Icon = config.icon;

  return (
    <blockquote
      data-slot="markdown-callout"
      data-markdown-callout={callout.kind}
      className={cn('my-2.5 border-s-2 ps-3', config.borderClass, className)}
      {...props}
    >
      <div
        data-thread-find-ignore="true"
        className={cn('mb-1 flex items-center gap-1.5 text-xs font-semibold', config.titleClass)}
      >
        <Icon className="size-3.5 shrink-0" aria-hidden />
        <span>{config.label}</span>
      </div>
      <div className="space-y-1.5 text-foreground/95">{callout.body}</div>
    </blockquote>
  );
});
