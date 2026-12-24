import { authOf, buildModel, DocsModel, DocsPage, docsText, headersOf, NamedValue, paramsOf, plainValue, trailOf, variablesFor } from './model';
import { fieldsOf } from './fields';
import { readyRequest } from './request';
import { SNIPPET_LANGUAGES } from './snippets';

type Loose = any;

const cell = (text: string): string => String(text ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
const code = (text: string): string => (text ? `\`${cell(text).replace(/`/g, '\'')}\`` : '');
const table = (head: string[], rows: string[][]): string =>
  [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((row) => `| ${row.join(' | ')} |`)].join('\n');

// A body with a fence of its own must not close this one
const fence = (text: string, language = ''): string => {
  const longest = Math.max(2, ...(text.match(/`{3,}/g) ?? []).map((run) => run.length));
  const mark = '`'.repeat(longest + 1);
  return `${mark}${language}\n${text}\n${mark}`;
};

const values = (title: string, entries: NamedValue[]): string[] => entries.length
  ? [`**${title}**`, table(['Name', 'Value', 'Description'], entries.map((entry) => [
      code(entry.name),
      code(entry.value),
      cell([entry.type === 'path' ? 'Path.' : '', entry.disabled ? 'Not sent by default.' : '', entry.description ?? '', entry.from ? `Inherited from ${entry.from}.` : ''].filter(Boolean).join(' '))
    ]))]
  : [];

const bodyText = (body: Loose): { text: string; language: string } => {
  if (body?.query !== undefined) return { text: [body.query, body.variables].filter(Boolean).join('\n\n'), language: 'graphql' };
  return { text: typeof body?.data === 'string' ? body.data : '', language: body?.type === 'text' ? '' : body?.type ?? '' };
};

const messagesOf = (page: DocsPage): { title: string; text: string }[] => {
  const message = page.node[page.protocol ?? 'http']?.message;
  if (!message) return [];
  if (Array.isArray(message)) return message.map((entry) => ({ title: entry.title ?? '', text: typeof entry.message === 'string' ? entry.message : entry.message?.data ?? '' }));
  return [{ title: '', text: typeof message === 'string' ? message : message.data ?? '' }];
};

export { messagesOf };

export const pageToMarkdown = (model: DocsModel, page: DocsPage, environmentName = '', level = 1): string => {
  const mark = '#'.repeat(Math.min(level, 6));
  const parts = [`${mark} ${page.name}`];
  if (page.kind === 'request') parts.push(`\`${page.method} ${cell(page.url)}\``);
  const docs = docsText(page.node.docs);
  if (docs) parts.push(docs);
  if (page.kind === 'folder') return parts.join('\n\n');

  const { auth, from } = authOf(model, page);
  if (auth) parts.push(`**Authentication:** ${auth.type}${from ? ` (inherited from ${from})` : ''}`);
  parts.push(...values('Parameters', paramsOf(page)), ...values('Headers', headersOf(model, page)));

  const body = page.node[page.protocol ?? 'http']?.body;
  if (Array.isArray(body?.data)) parts.push(...values('Body', body.data.map((field: Loose) => ({ ...field, name: field.name ?? field.filePath, value: plainValue(field.value) }))));
  else if (bodyText(body).text) parts.push('**Body**', fence(bodyText(body).text, bodyText(body).language));
  messagesOf(page).forEach(({ title, text }) => parts.push(`**Message${title ? `: ${title}` : ''}**`, fence(text)));

  if (page.protocol === 'http' || page.protocol === 'graphql') {
    parts.push('**cURL**', fence(SNIPPET_LANGUAGES[0].write(readyRequest(model, page, variablesFor(model, page, environmentName))), 'sh'));
  }
  (page.node.examples ?? []).forEach((example: Loose) => {
    const { response } = example;
    parts.push(`**Example: ${example.name}**${response?.status ? ` (${response.status}${response.statusText ? ` ${response.statusText}` : ''})` : ''}`);
    if (example.description) parts.push(docsText(example.description));
    if (response?.body?.data) parts.push(fence(response.body.data, response.body.type === 'text' ? '' : response.body.type));
  });
  const fields = fieldsOf((page.node.examples ?? []).find((example: Loose) => example.response?.status < 300)?.response?.body?.data ?? '');
  if (fields.length) parts.push('**Response fields** (read from the example)', table(['Field', 'Type'], fields.map((field) => [code(field.path), cell(field.type)])));
  return parts.join('\n\n');
};

export const modelToMarkdown = (model: DocsModel): string => {
  const parts = [`# ${model.name}${model.version ? ` ${model.version}` : ''}`];
  if (model.docs) parts.push(model.docs);
  if (model.environments.length) {
    parts.push('## Environments');
    model.environments.forEach((environment) => parts.push(`### ${environment.name}`, table(['Variable', 'Value'], (environment.variables ?? []).map((variable: Loose) => [code(variable.name), variable.secret ? '_secret_' : code(plainValue(variable.value))]))));
  }
  model.pages.forEach((page) => parts.push(pageToMarkdown(model, page, '', trailOf(page).length + 2)));
  return `${parts.join('\n\n')}\n`;
};

export const collectionToMarkdown = (openCollection: Loose): string => modelToMarkdown(buildModel(openCollection));
