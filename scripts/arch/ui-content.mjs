import { Visitor } from 'oxc-parser';
import { sourceLine } from './typescript-files.mjs';

const copyProperties =
  /^(?:aria-(?:label|description|valuetext)|alt|title|label|placeholder|description|message|content|emptyText|loadingText|successText|errorText)$/;
const arbitraryUtility = /(?:^|:)!?(?:-?[\w@/-]+-\[.+\]|\[[a-z-]+:.+\])!?$/i;
const codeElements = new Set(['code', 'pre', 'kbd', 'samp', 'script', 'style']);
const hanSpacing =
  /(?:\p{Script=Han}[ \t]{2,}[a-z\d]|[a-z\d][ \t]{2,}\p{Script=Han}|\p{Script=Han}[a-z\d]|[a-z\d]\p{Script=Han})/iu;
const hanPunctuation = /(?:\p{Script=Han}[.,:;?]|[.,:;?]\p{Script=Han})/u;

export function checkArbitraryUtilities(report, line, value) {
  for (const utility of value.split(/\s+/)) {
    if (arbitraryUtility.test(utility)) {
      report(
        'UI-ARBITRARY-01',
        line,
        `Use a named utility or semantic token instead of ${utility}.`,
        {
          value: utility,
        },
      );
    }
  }
}

export function checkUiContent(program, source, application, report) {
  // Button forwards native attributes. Other components own the meaning of their title prop.
  const titleTargets = new Set(['Button']);
  let codeDepth = 0;
  const attributeExpressions = new WeakSet();
  const line = (node) => sourceLine(source, node.start);
  const copy = (node) =>
    inspectCopyValue(node, (part, value) => checkCopy(report, line(part), value));
  const arbitrary = (node, value) => {
    if (application && typeof value === 'string') {
      checkArbitraryUtilities(report, line(node), value);
    }
  };

  const handlers = [
    [
      'ImportDeclaration',
      (node) => {
        if (node.source.value !== '@batonai/ui/components') {
          return;
        }
        for (const specifier of node.specifiers) {
          if (specifier.type === 'ImportSpecifier' && specifier.imported.name === 'Button') {
            titleTargets.add(specifier.local.name);
          }
        }
      },
    ],
    [
      'JSXOpeningElement',
      (node) => {
        const element = node.name.name;
        if (element && (/^[a-z]/.test(element) || titleTargets.has(element))) {
          for (const attribute of node.attributes) {
            if (attribute.name?.name === 'title') {
              report(
                'UI-TITLE-01',
                line(attribute),
                'Use Tooltip or TruncatedText for supplemental text.',
                { element },
              );
            }
          }
        }
      },
    ],
    [
      'JSXElement',
      (node) => {
        if (codeElements.has(node.openingElement.name.name)) {
          codeDepth++;
        }
      },
    ],
    [
      'JSXElement:exit',
      (node) => {
        if (codeElements.has(node.openingElement.name.name)) {
          codeDepth--;
        }
      },
    ],
    [
      'JSXText',
      (node) => {
        if (!codeDepth) {
          checkCopy(report, line(node), node.value);
        }
      },
    ],
    [
      'JSXExpressionContainer',
      (node) => {
        if (!codeDepth && !attributeExpressions.has(node)) {
          copy(node.expression);
        }
      },
    ],
    [
      'JSXAttribute',
      (node) => {
        const isExpression = node.value?.type === 'JSXExpressionContainer';
        if (isExpression) {
          attributeExpressions.add(node.value);
        }
        if (copyProperties.test(node.name.name)) {
          copy(isExpression ? node.value.expression : node.value);
        }
      },
    ],
    [
      'Property',
      (node) => {
        if (copyProperties.test(node.key.name ?? node.key.value ?? '')) {
          copy(node.value);
        }
      },
    ],
    [
      'Literal',
      (node) => {
        arbitrary(node, node.value);
      },
    ],
    [
      'TemplateElement',
      (node) => {
        arbitrary(node, node.value.cooked);
      },
    ],
  ];
  new Visitor(Object.fromEntries(handlers)).visit(program);
}

function inspectCopyValue(node, check) {
  if (node?.type === 'Literal' && typeof node.value === 'string') {
    check(node, node.value);
  } else if (node?.type === 'TemplateLiteral') {
    for (const part of node.quasis) {
      check(part, part.value.cooked ?? part.value.raw);
    }
  } else if (node?.type === 'ConditionalExpression') {
    inspectCopyValue(node.consequent, check);
    inspectCopyValue(node.alternate, check);
  } else if (node?.type === 'LogicalExpression') {
    inspectCopyValue(node.right, check);
    if (node.operator !== '&&') {
      inspectCopyValue(node.left, check);
    }
  }
}

function checkCopy(report, line, value) {
  const violations = [
    /\.{3,}/.test(value) && 'use … for an ellipsis',
    /[!！]/.test(value) && 'remove exclamation marks',
    hanPunctuation.test(value) && 'use full-width punctuation next to Chinese text',
    hanSpacing.test(value) && 'use one space between Chinese and Latin letters or numbers',
  ].filter(Boolean);
  if (violations.length) {
    report('UI-COPY-01', line, `Edit the UI copy to ${violations.join(', ')}.`, { value });
  }
}
