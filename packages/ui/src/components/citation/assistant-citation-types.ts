export const ASSISTANT_CITATION_CONTEXT_LENGTH = 32;
export const ASSISTANT_CITATION_MAX_TEXT_LENGTH = 8000;
export const ASSISTANT_CITATION_MAX_COMMENT_LENGTH = 8000;

export interface AssistantCitation {
  readonly id: string;
  readonly messageId: string;
  readonly text: string;
  readonly start: number;
  readonly end: number;
  readonly prefix: string;
  readonly suffix: string;
  readonly comment?: string;
}

export interface AssistantCitationSourceAnchor {
  readonly source: HTMLElement;
  readonly range: Range;
  readonly viewport: HTMLElement;
}

export interface ResponseContextRecord {
  readonly id: string;
  readonly label: string;
  readonly citation: AssistantCitation;
  readonly subagents?: readonly { readonly id: string; readonly title: string }[];
}

export function assistantCitationLabel(citation: Pick<AssistantCitation, 'text'>): string {
  const flat = citation.text.replace(/\s+/g, ' ').trim();
  if (flat.length <= 48) {
    return flat;
  }
  return `${flat.slice(0, 47).trimEnd()}…`;
}

/**
 * Formats citations as clean, human-readable Markdown blockquotes for the LLM prompt
 * so no internal citation URIs ever leak to the model.
 */
export function formatCitationsForPrompt(
  citations: readonly AssistantCitation[],
  draftText: string,
): string {
  const sections: string[] = [];
  for (const citation of citations) {
    const quotedLines = citation.text
      .trim()
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n');
    if (citation.comment?.trim()) {
      sections.push(`${quotedLines}\n\n${citation.comment.trim()}`);
    } else {
      sections.push(quotedLines);
    }
  }
  const trimmedDraft = draftText.trim();
  if (trimmedDraft) {
    sections.push(trimmedDraft);
  }
  return sections.join('\n\n');
}
