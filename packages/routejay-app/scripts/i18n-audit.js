#!/usr/bin/env node
/**
 * Finds interface text written straight into routejay-app's source instead of going through i18n:
 * JSX text, text props (title, placeholder, aria-label…), labels in option lists, toast messages
 * form validation messages, and English plurals built in code (pluralizeWord, `n === 1 ? 'x' : 'xs'`). src/i18n/hardcoded-text.spec.js holds the count per file to a
 * baseline that can only go down.
 *
 *   node scripts/i18n-audit.js                   report by folder
 *   node scripts/i18n-audit.js <path-fragment>   list every finding in matching files
 *   node scripts/i18n-audit.js --write-baseline  rewrite the baseline after removing findings
 */
const fs = require('fs');
const path = require('path');
const babel = require('@babel/core');

const SRC = path.join(__dirname, '..', 'src');
const BASELINE = path.join(SRC, 'i18n', 'hardcoded-text-baseline.json');
const UNTRANSLATABLE = path.join(SRC, 'i18n', 'untranslatable.json');

// Props and object keys whose string value is shown to the user
const TEXT_PROPS = new Set([
  'title', 'placeholder', 'aria-label', 'alt', 'label', 'tooltip', 'description', 'emptyText', 'confirmText',
  'cancelText', 'heading', 'subtitle', 'buttonText', 'message', 'text', 'header', 'helperText', 'infotip',
  'tooltipContent', 'confirmLabel', 'cancelLabel'
]);
const OBJECT_TEXT_KEYS = new Set(['label', 'title', 'placeholder', 'description', 'tooltip', 'message', 'heading', 'subtitle', 'emptyText', 'helperText']);
// Any other camelCase name ending in one of these holds text too: allLabel, diffLeftLabel, emptyMessage
const TEXT_NAME_SUFFIX = /[a-z](Label|Text|Title|Message|Msg|Placeholder|Tooltip|Description|Heading|Hint)$/;
// A module constant holding one message: `const FILE_EXISTS_ERROR = 'Name already exists.'`
const TEXT_CONSTANT_NAME = /^[A-Z][A-Z0-9_]*_(ERROR|MESSAGE|LABEL|TITLE|TEXT|PLACEHOLDER|HINT|WARNING|TOOLTIP|DESCRIPTION)$/;
// …except names that hold data: a response's statusText, a protocol tag
// badgeLabel: the script API that sent a timeline entry (sendRequest, runRequest), shown as code
// issueTitle: the title of an issue filed on the project's tracker, written in English like its body
const DATA_NAMES = new Set(['statusText', 'methodText', 'responseText', 'rawText', 'badgeLabel', 'issueTitle']);
const isTextProp = (name) => TEXT_PROPS.has(name) || (TEXT_NAME_SUFFIX.test(name) && !DATA_NAMES.has(name));
// A table column ({ key, name, width, render }): its name is the header shown to the user
const COLUMN_KEYS = new Set(['width', 'render', 'accessor', 'sortable', 'isKeyField', 'minWidth', 'renderHeader']);
const propertyNames = (objectNode) => objectNode.properties.map((property) => property.key && (property.key.name || property.key.value));
const isColumn = (objectNode) => {
  const names = propertyNames(objectNode);
  return names.includes('key') && names.some((name) => COLUMN_KEYS.has(name));
};
const TEXT_MAP_NAME = /(^|_)(LABELS?|TITLES?|MESSAGES?|PLACEHOLDERS?|TOOLTIPS?)(_(BY_\w+|MAP|OVERRIDES))?$/;
const isTextKey = (name) => OBJECT_TEXT_KEYS.has(name) || (TEXT_NAME_SUFFIX.test(name) && !DATA_NAMES.has(name));
// Text inside these elements is a file name, keyword or command, shown as written
const LITERAL_TAGS = new Set(['code', 'kbd', 'pre', 'samp']);
// Helpers whose returned string is shown as a label
const LABEL_HELPER = /^(humanize[A-Z]|get\w*(Label|Title|Text|Message|Description|Error)$|format\w*(Label|Message|Text)$)/;
const VALIDATION_METHODS = new Set(['required', 'min', 'max', 'matches', 'typeError', 'oneOf', 'notOneOf', 'test', 'email', 'url', 'length']);

const untranslatable = new Set(JSON.parse(fs.readFileSync(UNTRANSLATABLE, 'utf8')).strings);
// A single token with URL, path, variable or code punctuation (https://…, {{baseUrl}}, x-api-key) is not prose
// …and so is a lowercase kebab-case token (single-file, x-api-key): an identifier, not a word
// …and a CSS color (#fff, #1e1e1e) is a value, not a word, and a key combination (Ctrl+Shift+I) reads the same everywhere
// A plain word ending in a colon (`Size:`) is a field label, not a path or a key
const isFieldLabel = (text) => /^[A-Z][a-z]+:$/.test(text);
const looksTechnical = (text) => !/\s/.test(text) && !isFieldLabel(text)
  && (/[/.:@{}_=<>\\]/.test(text) || /^[a-z0-9]+(-[a-z0-9]+)+$/.test(text) || /^#[0-9a-f]{3,8}$/i.test(text)
    || /^(Ctrl|Alt|Shift|Cmd|Meta)(\+\S+)+$/.test(text));
const isText = (value) => {
  const text = String(value).trim().replace(/\s+/g, ' ');
  // Markup kept as a string (`'<svg …>'`) is an icon, not prose
  return /[A-Za-z]{2,}/.test(text) && !untranslatable.has(text) && !looksTechnical(text) && !/^<[a-z]/i.test(text);
};
const templateText = (node) => node.quasis.map((quasi) => quasi.value.cooked).join('…');
const stringOf = (node) => {
  if (!node) return null;
  if (node.type === 'StringLiteral') return isText(node.value) ? node.value : null;
  if (node.type === 'TemplateLiteral') return node.quasis.some((quasi) => isText(quasi.value.cooked)) ? templateText(node) : null;
  return null;
};

// The literal texts a value can end up as: itself, either branch of `a ? b : c`, the fallback of `a || b`
const textBranches = (node) => {
  if (!node) return [];
  // A label computed per use: `label: ({ name }) => (name ? `Folder (${name})` : 'Folder')`
  if (node.type === 'ArrowFunctionExpression' && node.body.type !== 'BlockStatement') return textBranches(node.body);
  if (node.type === 'ConditionalExpression') return [...textBranches(node.consequent), ...textBranches(node.alternate)];
  if (node.type === 'LogicalExpression' && (node.operator === '||' || node.operator === '??')) return textBranches(node.right);
  // A sentence glued to a value: `'Failed to export: ' + message`
  if (node.type === 'BinaryExpression' && node.operator === '+') return [...textBranches(node.left), ...textBranches(node.right)];
  return stringOf(node) ? [node] : [];
};

const containsJsx = (node) => {
  let found = false;
  babel.traverse(babel.types.file(babel.types.program([babel.types.expressionStatement(babel.types.cloneNode(node))])), {
    JSXElement(path) {
      found = true; path.stop();
    },
    JSXFragment(path) {
      found = true; path.stop();
    }
  });
  return found;
};

// Text no user of the app reads: the design-system page renders only in Storybook, and the theme
// schema's descriptions document the JSON Schema that validates custom themes.
const NOT_IN_APP = [`themes${path.sep}DesignSystem${path.sep}`, `themes${path.sep}schema${path.sep}`];

const isSourceFile = (file) => /\.[jt]sx?$/.test(file)
  && !/\.(spec|test|stories)\.[jt]sx?$/.test(file)
  && !NOT_IN_APP.some((dir) => file.includes(dir))
  && !/(^|[\\/])test-?utils(\.[jt]sx?$|[\\/])/i.test(file)
  && !file.includes('__tests__')
  && !file.includes(`${path.sep}i18n${path.sep}`);

const listFiles = (dir, out = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listFiles(full, out);
    else if (isSourceFile(full)) out.push(full);
  }
  return out;
};

const auditFile = (file) => {
  const code = fs.readFileSync(file, 'utf8');
  const ast = babel.parseSync(code, {
    filename: file,
    babelrc: false,
    configFile: false,
    parserOpts: { sourceType: 'module', plugins: ['jsx', 'typescript'], errorRecovery: true }
  });
  const findings = [];
  const add = (node, kind, text) => findings.push({ line: node.loc.start.line, kind, text: String(text).trim().replace(/\s+/g, ' ').slice(0, 100) });

  // A JSX element as an interpolation value renders as [object Object]: it belongs in `components`
  const reportJsxValues = (objectNode, scope) => {
    for (const property of objectNode.properties) {
      let value = property.value;
      if (value && value.type === 'Identifier') {
        const binding = scope.getBinding(value.name);
        value = binding && binding.path.isVariableDeclarator() ? binding.path.node.init : null;
      }
      if (value && containsJsx(value)) add(property, 'jsx-value', property.key ? property.key.name || property.key.value : '…');
    }
  };

  babel.traverse(ast, {
    JSXText(nodePath) {
      const parent = nodePath.parent.openingElement;
      if (parent && LITERAL_TAGS.has(parent.name.name)) return;
      if (isText(nodePath.node.value)) add(nodePath.node, 'jsx-text', nodePath.node.value);
    },
    JSXExpressionContainer(nodePath) {
      const parentType = nodePath.parent.type;
      if (parentType !== 'JSXElement' && parentType !== 'JSXFragment') return;
      textBranches(nodePath.node.expression).forEach((node) => add(node, 'jsx-text', stringOf(node)));
    },
    JSXAttribute(nodePath) {
      const { name, value } = nodePath.node;
      const isTransValues = name.name === 'values' && nodePath.parent.name.name === 'Trans';
      if (isTransValues && value && value.type === 'JSXExpressionContainer' && value.expression.type === 'ObjectExpression') {
        reportJsxValues(value.expression, nodePath.scope);
        return;
      }
      if (!value || !isTextProp(name.name)) return;
      const nodes = value.type === 'JSXExpressionContainer' ? textBranches(value.expression) : textBranches(value);
      nodes.forEach((node) => add(node, `prop:${name.name}`, stringOf(node)));
    },
    ObjectProperty(nodePath) {
      const { key, value } = nodePath.node;
      const keyName = key.type === 'Identifier' ? key.name : key.type === 'StringLiteral' ? key.value : null;
      if (keyName === 'name' && isColumn(nodePath.parent)) {
        textBranches(value).forEach((node) => add(node, 'column:name', stringOf(node)));
        return;
      }
      // A menu group's name is shown as its heading: `{ name: 'Other', options: [...] }`
      if (keyName === 'name' && nodePath.parent.properties.some((prop) => prop.key?.name === 'options' && prop.value?.type === 'ArrayExpression')) {
        textBranches(value).forEach((node) => add(node, 'group:name', stringOf(node)));
        return;
      }
      if (!isTextKey(keyName)) return;
      textBranches(value).forEach((node) => add(node, `option:${keyName}`, stringOf(node)));
    },
    // Labels built in helpers: `label = 'No Auth'`, or `return 'Password Credentials'` in humanizeX / getXLabel
    AssignmentExpression(nodePath) {
      const { left, right } = nodePath.node;
      if (left.type === 'Identifier' && isTextKey(left.name)) textBranches(right).forEach((node) => add(node, `assign:${left.name}`, stringOf(node)));
    },
    VariableDeclarator(nodePath) {
      const { id, init } = nodePath.node;
      // A lookup of labels by value: `const LABEL_BY_MODE = { asc: 'Sorted A-Z' }`, `CONTENT_TYPE_LABELS`
      if (id.type === 'Identifier' && TEXT_MAP_NAME.test(id.name) && init?.type === 'ObjectExpression') {
        init.properties.forEach((prop) => prop.value && textBranches(prop.value).forEach((node) => add(node, `map:${id.name}`, stringOf(node))));
        return;
      }
      if (id.type === 'Identifier' && (isTextKey(id.name) || TEXT_CONSTANT_NAME.test(id.name))) textBranches(init).forEach((node) => add(node, `assign:${id.name}`, stringOf(node)));
    },
    // Defaults of props and parameters: `({ allLabel = 'All' })`, `(title = 'Untitled') =>`
    AssignmentPattern(nodePath) {
      const { left, right } = nodePath.node;
      if (left.type === 'Identifier' && isTextKey(left.name)) textBranches(right).forEach((node) => add(node, `default:${left.name}`, stringOf(node)));
    },
    ReturnStatement(nodePath) {
      const fn = nodePath.getFunctionParent();
      if (!fn) return;
      const name = fn.node.id ? fn.node.id.name : fn.parentPath.isVariableDeclarator() && fn.parent.id.type === 'Identifier' ? fn.parent.id.name : '';
      if (LABEL_HELPER.test(name)) textBranches(nodePath.node.argument).forEach((node) => add(node, `return:${name}`, stringOf(node)));
    },
    // English plurals built in code (`n === 1 ? 'item' : 'items'`) instead of i18next's _one/_other keys
    ConditionalExpression(nodePath) {
      const { test, consequent, alternate } = nodePath.node;
      const comparesToOne = test.type === 'BinaryExpression' && ['===', '!==', '==', '>'].includes(test.operator)
        && [test.left, test.right].some((side) => side.type === 'NumericLiteral' && side.value === 1);
      // `single` / `multi` in a className is a CSS class, not a word
      const inClassName = nodePath.findParent((parent) => parent.isJSXAttribute() && parent.node.name.name === 'className');
      if (comparesToOne && !inClassName && (stringOf(consequent) || stringOf(alternate))) add(nodePath.node, 'plural', `${stringOf(consequent) || '…'} / ${stringOf(alternate) || '…'}`);
      // A bare suffix (`${n > 1 ? 's' : ''}`) builds the same English plural one letter at a time
      const suffixOf = (node) => (node.type === 'StringLiteral' ? node.value : null);
      const suffixes = [suffixOf(consequent), suffixOf(alternate)];
      if (comparesToOne && !inClassName && suffixes.includes('') && suffixes.some((value) => value === 's' || value === 'es')) {
        add(nodePath.node, 'plural', `…${suffixes.join(' / …')}`);
      }
    },
    // A thrown message usually reaches a toast: `throw new Error('Please fix validation errors')`
    NewExpression(nodePath) {
      const { callee, arguments: args } = nodePath.node;
      if (callee.type === 'Identifier' && /^(Error|RoutejayError|\w+ValidationError)$/.test(callee.name)) {
        // A message naming code (`useApp must be used within an AppProvider`) is for developers, not users
        textBranches(args[0]).filter((node) => !/\b[a-z]+[A-Z]\w*\b/.test(stringOf(node))).forEach((node) => add(node, `error:${callee.name}`, stringOf(node)));
      }
    },
    CallExpression(nodePath) {
      const { callee, arguments: args } = nodePath.node;
      const isTranslate = (callee.type === 'Identifier' && callee.name === 't') || (callee.type === 'MemberExpression' && callee.property.name === 't');
      if (isTranslate && args[1] && args[1].type === 'ObjectExpression') reportJsxValues(args[1], nodePath.scope);
      if (callee.type === 'Identifier' && callee.name === 'pluralizeWord') {
        add(nodePath.node, 'plural', `pluralizeWord(${stringOf(args[0]) || '…'})`);
        return;
      }
      const isToast = (callee.type === 'MemberExpression' && callee.object.name === 'toast') || (callee.type === 'Identifier' && callee.name === 'toast');
      if (isToast) {
        textBranches(args[0]).forEach((node) => add(node, 'toast', stringOf(node)));
        return;
      }
      const isValidation = callee.type === 'MemberExpression' && callee.property && VALIDATION_METHODS.has(callee.property.name);
      if (isValidation) {
        const message = args.map(stringOf).find((text) => text && /\s/.test(text));
        if (message) add(nodePath.node, `validation:${callee.property.name}`, message);
      }
    }
  });
  return findings;
};

const auditSource = () => {
  const result = {};
  for (const file of listFiles(SRC)) {
    const findings = auditFile(file);
    if (findings.length) result[path.relative(SRC, file).split(path.sep).join('/')] = findings;
  }
  return result;
};

// A sentence anywhere else in the code: returned by a helper, the fallback of `err.message || '…'`, a value in a
// map. The names say nothing there, so the text itself decides: a capital and two words or more.
const PHRASE = /^[A-Z][a-z']+[ ,]+[A-Za-z'"]/;
// Files whose phrases are not interface text, and phrases that are matched or sent, never shown
const PHRASE_FREE_FILES = [
  /(^|\/)get-(grpc-)?status-code-phrase\.js$/, // the protocols' own names
  /^providers\/Hotkeys\/keyMappings\.js$/, // shown through nameKey
  /^utils\/codemirror\/autocomplete\.js$/,
  /^utils\/(agent-|importers\/import-report\.js|server-logs\/)/, // text for an agent, a saved file or a pattern
  /^utils\/common\/regex\.js$/,
  /^components\/Devtools\/Console\/ErrorDetailsPanel\//, // body of a report on the project's tracker
  /^providers\/ReduxStore\/slices\/collections\/actions\.js$/, // answers to the user's agent
  /^themes\//
];
const PHRASES_NOT_SHOWN = new Set(['Collection settings', 'Expected to find a valid target', 'Untitled Workspace', 'Postman Collection', 'Insomnia Collection', 'Routejay Collection', 'Azure DevOps', 'Mock Response', 'Import environment']);

const auditPhrases = () => {
  const found = [];
  for (const file of listFiles(SRC)) {
    const name = path.relative(SRC, file).split(path.sep).join('/');
    if (PHRASE_FREE_FILES.some((pattern) => pattern.test(name))) continue;
    const ast = babel.parseSync(fs.readFileSync(file, 'utf8'), {
      filename: file,
      babelrc: false,
      configFile: false,
      parserOpts: { sourceType: 'module', plugins: ['jsx', 'typescript'], errorRecovery: true }
    });
    const isInternal = (parent) => parent.isImportDeclaration() || parent.isThrowStatement() || parent.isTaggedTemplateExpression()
      || (parent.isNewExpression() && /Error$/.test(parent.node.callee.name || ''))
      || (parent.isCallExpression() && /(^|\.)console\.|^((i18n\.)?t|addLog)$/.test(parent.get('callee').toString()));
    babel.traverse(ast, {
      'StringLiteral|TemplateElement'(nodePath) {
        const text = nodePath.isStringLiteral() ? nodePath.node.value : nodePath.node.value.cooked;
        if (!text || !PHRASE.test(text) || PHRASES_NOT_SHOWN.has(text) || untranslatable.has(text)) return;
        if (/monospace|Error invoking remote method/.test(text) || nodePath.findParent(isInternal)) return;
        found.push(`${name}:${nodePath.node.loc.start.line}  ${text.slice(0, 100)}`);
      }
    });
  }
  return found;
};

const countsOf = (result) => Object.fromEntries(Object.entries(result).map(([file, findings]) => [file, findings.length]).sort(([a], [b]) => a.localeCompare(b)));

module.exports = { auditSource, auditPhrases, countsOf, BASELINE };

if (require.main === module) {
  const result = auditSource();
  const arg = process.argv[2];
  if (arg === '--write-baseline') {
    fs.writeFileSync(BASELINE, `${JSON.stringify(countsOf(result), null, 2)}\n`);
    console.log(`Baseline written: ${Object.values(result).flat().length} findings in ${Object.keys(result).length} files`);
  } else if (arg) {
    for (const [file, findings] of Object.entries(result).filter(([file]) => file.includes(arg))) {
      findings.forEach((finding) => console.log(`${file}:${finding.line}  ${finding.kind}  ${finding.text}`));
    }
  } else {
    const byFolder = {};
    for (const [file, findings] of Object.entries(result)) {
      const folder = file.split('/').slice(0, 2).join('/');
      byFolder[folder] = (byFolder[folder] || 0) + findings.length;
    }
    Object.entries(byFolder).sort((a, b) => b[1] - a[1]).forEach(([folder, count]) => console.log(`${String(count).padStart(5)}  ${folder}`));
    console.log(`${Object.values(result).flat().length} findings in ${Object.keys(result).length} files`);
  }
}
