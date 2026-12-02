import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';

interface MarkdownNode {
  readonly type: string;
  readonly value?: string;
  readonly children?: readonly MarkdownNode[];
}

const parser = unified().use(remarkParse).use(remarkGfm).freeze();
const inlineContainers = new Set([
  'paragraph',
  'heading',
  'link',
  'linkReference',
  'emphasis',
  'strong',
  'delete',
  'tableCell',
]);
const omittedNodes = new Set([
  'definition',
  'footnoteDefinition',
  'html',
  'image',
  'imageReference',
]);

function nodeText(node: MarkdownNode): string {
  if (omittedNodes.has(node.type)) {
    return '';
  }
  if (node.type === 'break') {
    return '\n';
  }
  return (
    node.value ??
    node.children?.map(nodeText).join(inlineContainers.has(node.type) ? '' : '\n') ??
    ''
  );
}

/** Projects the message text shown by ConversationMarkdown, excluding destinations and markup. */
export function conversationSearchText(text: string): string {
  return nodeText(parser.parse(text));
}
