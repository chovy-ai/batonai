import { defaultSchema } from 'rehype-sanitize';

type SanitizeSchema = typeof defaultSchema;

const MATH_TAGS = [
  'math',
  'semantics',
  'mrow',
  'mi',
  'mo',
  'mn',
  'msup',
  'msub',
  'msubsup',
  'mfrac',
  'msqrt',
  'mroot',
  'mtable',
  'mtr',
  'mtd',
  'mtext',
  'mspace',
  'mstyle',
  'mover',
  'munder',
  'munderover',
  'annotation',
];

export const MARKDOWN_SANITIZE_SCHEMA: SanitizeSchema = {
  ...defaultSchema,
  clobberPrefix: '',
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    'details',
    'summary',
    'section',
    'mark',
    'kbd',
    ...MATH_TAGS,
  ],
  attributes: {
    ...defaultSchema.attributes,
    '*': [...(defaultSchema.attributes?.['*'] ?? []), 'className', 'dir', 'data*'],
    code: [...(defaultSchema.attributes?.code ?? []), 'className', 'data*'],
    span: [...(defaultSchema.attributes?.span ?? []), 'className', 'style', 'ariaHidden', 'data*'],
    div: [...(defaultSchema.attributes?.div ?? []), 'className', 'dir', 'data*'],
    details: ['open', 'dir', 'className'],
    summary: ['className'],
    section: ['dataFootnotes', 'className'],
    a: [
      ...(defaultSchema.attributes?.a ?? []),
      'dataFootnoteRef',
      'dataFootnoteBackref',
      'ariaDescribedby',
      'ariaLabel',
    ],
    input: ['type', 'checked', 'disabled'],
    annotation: ['encoding'],
  },
};
