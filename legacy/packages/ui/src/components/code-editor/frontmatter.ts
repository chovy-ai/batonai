import { parseDocument } from 'yaml';
import { uiMessages } from '../../i18n/ui-messages';

interface FrontmatterDiagnostic {
  start: number;
  end: number;
  severity: 'error' | 'warning';
  message: string;
}

export function frontmatterDiagnostics(value: string): FrontmatterDiagnostic[] {
  const opening = /^---\r?\n/u.exec(value);
  if (!opening) {
    return [];
  }
  const offset = opening[0].length;
  const content = value.slice(offset);
  const closing = /^---(?:\r?\n|$)/mu.exec(content);
  if (!closing) {
    return [
      {
        start: 0,
        end: offset - 1,
        severity: 'error',
        message: uiMessages.t('codeEditorMissingFrontmatterEnd'),
      },
    ];
  }
  const { errors, warnings } = parseDocument(content.slice(0, closing.index), {
    prettyErrors: false,
  });
  return [
    ...errors.map((problem) => ({
      start: problem.pos[0] + offset,
      end: problem.pos[1] + offset,
      severity: 'error' as const,
      message: problem.message,
    })),
    ...warnings.map((problem) => ({
      start: problem.pos[0] + offset,
      end: problem.pos[1] + offset,
      severity: 'warning' as const,
      message: problem.message,
    })),
  ];
}
