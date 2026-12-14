import { parseSync, Visitor } from 'oxc-parser';
import { isTest, sourceLine } from './typescript-files.mjs';

const componentName = /^[A-Z][\w]*$/;
const constantName = /^[A-Z][A-Z0-9_]*$/;
const arrayFactories = new Set([
  'map',
  'filter',
  'flatMap',
  'flat',
  'toSorted',
  'toReversed',
  'toSpliced',
  'with',
]);
const functionNodes = ['ArrowFunctionExpression', 'FunctionExpression', 'FunctionDeclaration'];

export function checkReactRendering(file, source, reject) {
  const shared = file.startsWith('frontend/packages/ui/src/');
  if (
    !file.endsWith('.tsx') ||
    isTest(file) ||
    !(
      shared ||
      /^frontend\/(?:apps|packages\/features|packages\/session-base|packages\/delegation-base)\//.test(
        file,
      )
    )
  ) {
    return;
  }
  const { program } = parseSync(file, source);
  const report = (rule, node, message) =>
    reject(rule, file, sourceLine(source, node.start), message);
  const root = { bindings: new Map(), render: false };
  let scope = root;
  const props = [];
  const localComponents = [];
  const reactMembers = [];
  const collections = [];
  const elements = [];
  const attributeExpressions = new WeakSet();
  const enter = (render = scope.render) => {
    scope = { parent: scope, bindings: new Map(), render };
  };
  const leave = () => {
    scope = scope.parent;
  };
  const enterFunction = (node) => {
    enter(true);
    bindPattern(scope, node.id);
    for (const param of node.params) {
      bindPattern(scope, param);
    }
  };

  new Visitor({
    ImportDeclaration: (node) => {
      for (const specifier of node.specifiers) {
        const isReact =
          node.source.value === 'react' &&
          node.importKind !== 'type' &&
          specifier.importKind !== 'type';
        const react = isReact && (specifier.imported?.name ?? '*');
        scope.bindings.set(specifier.local.name, { react });
      }
    },
    VariableDeclarator: (node) => {
      bindPattern(scope, node.id, node.init);
    },
    ClassDeclaration: (node) => {
      bindPattern(scope, node.id, node);
    },
    BlockStatement: () => enter(),
    'BlockStatement:exit': leave,
    ForStatement: () => enter(),
    'ForStatement:exit': leave,
    ForInStatement: () => enter(),
    'ForInStatement:exit': leave,
    ForOfStatement: () => enter(),
    'ForOfStatement:exit': leave,
    CatchClause: (node) => {
      enter();
      bindPattern(scope, node.param);
    },
    'CatchClause:exit': leave,
    FunctionDeclaration: (node) => {
      bindPattern(scope, node.id, node);
      enterFunction(node);
    },
    'FunctionDeclaration:exit': leave,
    FunctionExpression: enterFunction,
    'FunctionExpression:exit': leave,
    ArrowFunctionExpression: enterFunction,
    'ArrowFunctionExpression:exit': leave,
    JSXElement: (node) => {
      elements.push(node.openingElement);
    },
    'JSXElement:exit': () => elements.pop(),
    JSXExpressionContainer: (node) => {
      if (shared && !attributeExpressions.has(node) && hasScrollableRows(elements, source)) {
        for (const call of rowMappings(node.expression)) {
          collections.push({ call, scope });
        }
      }
    },
    JSXOpeningElement: (node) => {
      if (shared && node.name.type === 'JSXIdentifier' && isMemoComponentName(node.name.name)) {
        localComponents.push({ tag: node.name, scope });
      }
      for (const attribute of node.attributes) {
        if (attribute.value?.type === 'JSXExpressionContainer') {
          attributeExpressions.add(attribute.value);
        }
        if (shared && scope.render && isCustomTag(node.name)) {
          props.push({ attribute, scope });
        }
      }
    },
    MemberExpression: (node) => {
      if (propertyName(node) === 'useCallback') {
        reactMembers.push({ node, scope });
      }
    },
  }).visit(program);

  for (const { attribute, scope } of props) {
    checkProp(attribute, scope, report);
  }
  for (const { node, scope } of reactMembers) {
    if (reactMember(node, scope) === 'useCallback') {
      report('TS-CMP-07', node, 'Use usePersistCallback for callbacks.');
    }
  }
  for (const { call, scope } of collections) {
    if (!rowSource(call.callee.object, scope)) {
      report(
        'TS-CMP-08',
        call,
        'Render scrollable data collections with VirtualList or useVirtualizer.',
      );
    }
  }
  if (shared) {
    const reported = checkMemoExports(program, root, report);
    for (const { tag, scope } of localComponents) {
      const value = unwrap(binding(tag.name, scope)?.value);
      if (value && functionNodes.includes(value.type) && !reported.has(value)) {
        reported.add(value);
        report('TS-CMP-05', value, `Wrap ${tag.name} in React memo.`);
      }
    }
  }
}

function bindPattern(scope, pattern, value) {
  switch (pattern?.type) {
    case 'Identifier':
      scope.bindings.set(pattern.name, { value, scope });
      break;
    case 'AssignmentPattern':
      bindPattern(scope, pattern.left, pattern.right);
      break;
    case 'RestElement':
      bindPattern(scope, pattern.argument, pattern);
      break;
    case 'ObjectPattern':
      for (const property of pattern.properties) {
        bindPattern(scope, property.type === 'RestElement' ? property : property.value);
      }
      break;
    case 'ArrayPattern':
      for (const element of pattern.elements) {
        bindPattern(scope, element);
      }
      break;
  }
}

function binding(name, scope) {
  return scope.bindings.get(name) ?? (scope.parent && binding(name, scope.parent));
}

function unwrap(expression) {
  let node = expression;
  while (
    node &&
    [
      'TSAsExpression',
      'TSSatisfiesExpression',
      'TSNonNullExpression',
      'TSTypeAssertion',
      'TSInstantiationExpression',
      'ChainExpression',
      'ParenthesizedExpression',
    ].includes(node.type)
  ) {
    node = node.expression;
  }
  return node;
}

function propertyName(node) {
  return node.computed ? node.property.value : node.property.name;
}

function reactMember(node, scope) {
  if (node.object.type === 'Identifier' && binding(node.object.name, scope)?.react === '*') {
    return propertyName(node);
  }
}

function isCustomTag(tag) {
  return tag.type === 'JSXMemberExpression' || componentName.test(tag.name ?? '');
}

function allocation(node, scope, seen = new Set()) {
  const value = unwrap(node);
  if (!value) {
    return;
  }
  if (functionNodes.includes(value.type)) {
    return 'callback';
  }
  switch (value.type) {
    case 'ObjectExpression':
    case 'ArrayExpression':
    case 'RestElement':
    case 'NewExpression':
      return 'data';
    case 'Identifier': {
      const local = binding(value.name, scope);
      if (local?.scope?.render && !seen.has(local)) {
        seen.add(local);
        return allocation(local.value, local.scope, seen);
      }
      break;
    }
    case 'ConditionalExpression':
      return allocation(value.consequent, scope, seen) ?? allocation(value.alternate, scope, seen);
    case 'LogicalExpression':
      return allocation(value.left, scope, seen) ?? allocation(value.right, scope, seen);
    case 'SequenceExpression':
      return allocation(value.expressions.at(-1), scope, seen);
    case 'CallExpression':
      return callAllocation(unwrap(value.callee));
  }
}

function callAllocation(callee) {
  if (callee.type !== 'MemberExpression') {
    return;
  }
  const method = propertyName(callee);
  if (method === 'bind') {
    return 'callback';
  }
  if (
    arrayFactories.has(method) ||
    (callee.object.name === 'Array' && ['from', 'fromAsync', 'of'].includes(method)) ||
    (callee.object.name === 'Object' &&
      ['entries', 'keys', 'values', 'fromEntries', 'groupBy'].includes(method))
  ) {
    return 'data';
  }
}

function checkProp(attribute, scope, report) {
  if (attribute.type === 'JSXSpreadAttribute') {
    checkSpread(attribute.argument, scope, report);
    return;
  }
  reportProp(attribute.value?.expression, scope, report);
}

function checkSpread(expression, scope, report, seen = new Set()) {
  const node = unwrap(expression);
  if (node?.type === 'Identifier') {
    const local = binding(node.name, scope);
    if (local?.scope?.render && !seen.has(local)) {
      seen.add(local);
      checkSpread(local.value, local.scope, report, seen);
    }
  } else if (node?.type === 'ObjectExpression') {
    for (const property of node.properties) {
      if (property.type === 'SpreadElement') {
        checkSpread(property.argument, scope, report, seen);
      } else {
        reportProp(property.value, scope, report);
      }
    }
  }
}

function reportProp(value, scope, report) {
  const kind = allocation(value, scope);
  if (kind) {
    report(
      'TS-CMP-02',
      value,
      kind === 'callback'
        ? 'Keep callback props stable with usePersistCallback for events or useMemo for render functions.'
        : 'Keep object and array props stable with useMemo or a module-level constant.',
    );
  }
}

function checkMemoExports(program, root, report) {
  const reported = new Set();
  for (const statement of program.body) {
    if (
      statement.type !== 'ExportNamedDeclaration' ||
      statement.source ||
      statement.exportKind === 'type'
    ) {
      continue;
    }
    const declaration = statement.declaration;
    const declared =
      declaration?.type === 'VariableDeclaration'
        ? declaration.declarations.map(({ id }) => id)
        : declaration?.id && ['FunctionDeclaration', 'ClassDeclaration'].includes(declaration.type)
          ? [declaration.id]
          : [];
    const exports = [
      ...declared.map((node) => ({ local: node, exported: node })),
      ...statement.specifiers.filter((item) => item.exportKind !== 'type'),
    ];
    for (const { local, exported } of exports) {
      const name = exported.name ?? '';
      const value = unwrap(root.bindings.get(local.name)?.value);
      if (value && isMemoComponentName(name) && !isMemoCall(value, root)) {
        report('TS-CMP-05', exported, 'Wrap exported UI components in React memo.');
        reported.add(value);
      }
    }
  }
  return reported;
}

function isMemoComponentName(name) {
  return componentName.test(name) && !constantName.test(name) && !name.endsWith('Provider');
}

function isMemoCall(value, scope) {
  if (value.type !== 'CallExpression') {
    return false;
  }
  const callee = unwrap(value.callee);
  if (callee.type === 'MemberExpression') {
    return reactMember(callee, scope) === 'memo';
  }
  return callee.type === 'Identifier' && binding(callee.name, scope)?.react === 'memo';
}

function hasVerticalScroll(element, source) {
  return (
    element.name.name === 'ScrollArea' ||
    element.attributes.some((attribute) => {
      const name = attribute.name?.name;
      return (
        (name === 'className' &&
          /(?:^|[\s:"'`])overflow(?:-y)?-(?:auto|scroll)\b/.test(
            source.slice(attribute.start, attribute.end),
          )) ||
        (name === 'scroll' &&
          element.name.name === 'Table' &&
          attribute.value?.value === 'contained')
      );
    })
  );
}

function hasScrollableRows(elements, source) {
  const target = elements.at(-1);
  if (
    !target ||
    !['div', 'section', 'pre', 'code', 'ul', 'ol', 'tbody', 'ScrollArea'].includes(target.name.name)
  ) {
    return false;
  }
  if (
    target.attributes.some(
      (attribute) => attribute.name?.name === 'role' && attribute.value?.value === 'listbox',
    )
  ) {
    return false;
  }
  return (
    hasVerticalScroll(target, source) ||
    elements.some(
      (element) =>
        (['section', 'pre', 'ScrollArea'].includes(element.name.name) ||
          (target.name.name === 'tbody' && element.name.name === 'Table')) &&
        hasVerticalScroll(element, source),
    )
  );
}

function rowMappings(expression) {
  const node = unwrap(expression);
  switch (node?.type) {
    case 'ConditionalExpression':
      return [...rowMappings(node.consequent), ...rowMappings(node.alternate)];
    case 'LogicalExpression':
      return [...rowMappings(node.left), ...rowMappings(node.right)];
    case 'CallExpression': {
      if (
        node.callee.type !== 'MemberExpression' ||
        !['map', 'flatMap'].includes(propertyName(node.callee))
      ) {
        return [];
      }
      return [node];
    }
    default:
      return [];
  }
}

function rowSource(expression, scope, seen = new Set()) {
  const node = unwrap(expression);
  switch (node?.type) {
    case 'ArrayExpression':
      return node.elements.every((element) => element?.type !== 'SpreadElement')
        ? 'bounded'
        : undefined;
    case 'Identifier': {
      const local = binding(node.name, scope);
      if (!local?.value || seen.has(local)) {
        return;
      }
      seen.add(local);
      return rowSource(local.value, local.scope, seen);
    }
    case 'ConditionalExpression':
      return conditionalRowSource(node, scope, seen);
    case 'CallExpression':
      return callRowSource(node, scope, seen);
  }
}

function conditionalRowSource(node, scope, seen) {
  if (node.test.type === 'Literal' && typeof node.test.value === 'boolean') {
    return rowSource(node.test.value ? node.consequent : node.alternate, scope, seen);
  }
  const left = rowSource(node.consequent, scope, new Set(seen));
  const right = rowSource(node.alternate, scope, new Set(seen));
  // Shared lists can switch off the window below their small-list threshold.
  return left === 'windowed' || right === 'windowed' ? 'windowed' : left && right;
}

function callRowSource(node, scope, seen) {
  if (node.callee.type !== 'MemberExpression') {
    return;
  }
  const method = propertyName(node.callee);
  if (method === 'getVirtualItems') {
    return 'windowed';
  }
  if (method === 'from' && node.callee.object.name === 'Array') {
    const length = node.arguments[0]?.properties?.find(
      (property) => property.key?.name === 'length',
    )?.value;
    return typeof length?.value === 'number' || isFixedLength(length) ? 'bounded' : undefined;
  }
  if (arrayFactories.has(method) && !['flat', 'flatMap', 'toSpliced'].includes(method)) {
    return rowSource(node.callee.object, scope, seen);
  }
}

function isFixedLength(node) {
  return (
    node?.type === 'CallExpression' &&
    node.callee.type === 'MemberExpression' &&
    node.callee.object.name === 'Math' &&
    propertyName(node.callee) === 'min' &&
    node.arguments.some((argument) => typeof argument.value === 'number')
  );
}
