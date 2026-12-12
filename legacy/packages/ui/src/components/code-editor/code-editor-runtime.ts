import './monaco-markdown-types';
import { conf, language } from 'monaco-editor/esm/vs/basic-languages/markdown/markdown.js';
import 'monaco-editor/esm/vs/basic-languages/yaml/yaml.contribution.js';
import { editor, KeyCode, KeyMod, languages } from 'monaco-editor/esm/vs/editor/editor.api.js';
import 'monaco-editor/esm/vs/editor/editor.all.js';
import { uiMessages } from '../../i18n/ui-messages';
import { frontmatterDiagnostics } from './frontmatter';

const languageId = 'baton-markdown';
const markerOwner = 'baton-yaml-frontmatter';

globalThis.MonacoEnvironment ??= {
  getWorker: () => new Worker(new URL('./editor-worker.ts', import.meta.url), { type: 'module' }),
};

languages.register({ id: languageId });
languages.setLanguageConfiguration(languageId, conf);
languages.setMonarchTokensProvider(languageId, {
  ...language,
  start: 'document',
  tokenizer: {
    ...language.tokenizer,
    document: [
      [/^---$/u, { token: 'metatag', switchTo: '@frontmatter', nextEmbedded: 'yaml' }],
      [/^$/u, { token: '', switchTo: '@root' }],
      [/./u, { token: '@rematch', switchTo: '@root' }],
    ],
    frontmatter: [[/^---$/u, { token: 'metatag', switchTo: '@root', nextEmbedded: '@pop' }]],
  },
});

export interface EditorOptions {
  value: string;
  label: string;
  readOnly: boolean;
}

export interface EditorStatus {
  errors: number;
  warnings: number;
  line: number;
  column: number;
}

export interface EditorHandle {
  update: (options: EditorOptions) => void;
  dispose: () => void;
}

function editorTheme(host: HTMLElement): void {
  const light = getComputedStyle(host).colorScheme !== 'dark';
  const styles = getComputedStyle(host);
  const token = (name: string) => {
    const color = styles.getPropertyValue(`--baton-${name}`).trim();
    // CSS minifiers shorten hex colors, while Monaco's token theme requires full hex colors.
    if (color.startsWith('#') && (color.length === 4 || color.length === 5)) {
      return `#${Array.from(color.slice(1), (digit) => digit.repeat(2)).join('')}`;
    }
    return color;
  };
  const theme = light ? 'baton-light' : 'baton-dark';
  editor.defineTheme(theme, {
    base: light ? 'vs' : 'vs-dark',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: token('link').replace(/^#/u, '') },
      { token: 'string', foreground: token('success-text').replace(/^#/u, '') },
      { token: 'comment', foreground: token('text-muted').replace(/^#/u, '') },
      { token: 'metatag', foreground: token('warning-text').replace(/^#/u, '') },
    ],
    colors: {
      'editor.background': token('surface-panel'),
      'editor.foreground': token('text-default'),
      'editor.selectionBackground': token('selection-fill'),
      'editorLineNumber.foreground': token('text-muted'),
      'editorLineNumber.activeForeground': token('text-default'),
      'editorError.foreground': token('danger'),
      'editorWarning.foreground': token('warning-text'),
    },
  });
  editor.setTheme(theme);
}

export function mountCodeEditor(
  host: HTMLElement,
  options: EditorOptions,
  onChange: (value: string) => void,
  onStatus: (status: EditorStatus) => void,
  onSave: () => void,
): EditorHandle {
  const style = getComputedStyle(host);
  editorTheme(host);
  const model = editor.createModel(options.value, languageId);
  const view = editor.create(host, {
    model,
    ariaLabel: options.label,
    readOnly: options.readOnly,
    automaticLayout: true,
    editContext: false,
    fontFamily: style.getPropertyValue('--baton-font-mono').trim(),
    fontSize: Number.parseFloat(style.getPropertyValue('--baton-code-editor-font-size')),
    lineHeight: Number.parseFloat(style.getPropertyValue('--baton-code-editor-line-height')),
    minimap: { enabled: false },
    folding: false,
    renderLineHighlight: 'none',
    lineNumbersMinChars: 3,
    overviewRulerLanes: 0,
    renderValidationDecorations: 'on',
    scrollBeyondLastLine: false,
    padding: { top: 24, bottom: 32 },
    stickyScroll: { enabled: false },
    scrollbar: { alwaysConsumeMouseWheel: false, horizontalScrollbarSize: 8 },
    tabFocusMode: true,
    wordWrap: 'off',
  });
  let syncing = false;
  let errors = 0;
  let warnings = 0;
  const report = () => {
    const position = view.getPosition();
    onStatus({ errors, warnings, line: position?.lineNumber ?? 1, column: position?.column ?? 1 });
  };
  const validate = () => {
    const markers = frontmatterDiagnostics(model.getValue());
    errors = markers.filter((marker) => marker.severity === 'error').length;
    warnings = markers.length - errors;
    editor.setModelMarkers(
      model,
      markerOwner,
      markers.map((marker) => {
        const start = model.getPositionAt(marker.start);
        const end = model.getPositionAt(marker.end);
        return {
          severity: marker.severity === 'error' ? 8 : 4,
          startLineNumber: start.lineNumber,
          startColumn: start.column,
          endLineNumber: end.lineNumber,
          endColumn: end.column,
          message: marker.message,
          source: 'YAML',
        };
      }),
    );
    report();
  };
  const content = view.onDidChangeModelContent(() => {
    validate();
    if (!syncing) {
      onChange(model.getValue());
    }
  });
  const cursor = view.onDidChangeCursorPosition(report);
  const save = view.addAction({
    id: 'baton-save-document',
    label: uiMessages.t('save'),
    keybindings: [KeyMod.CtrlCmd | KeyCode.KeyS],
    precondition: 'editorWritable',
    run: onSave,
  });
  const theme = new MutationObserver(() => editorTheme(host));
  theme.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'class'],
  });
  validate();

  return {
    update(next) {
      view.updateOptions({ ariaLabel: next.label, readOnly: next.readOnly });
      if (model.getValue() !== next.value) {
        syncing = true;
        try {
          model.setValue(next.value);
        } finally {
          syncing = false;
        }
      }
    },
    dispose() {
      theme.disconnect();
      content.dispose();
      cursor.dispose();
      save.dispose();
      view.dispose();
      model.dispose();
    },
  };
}
