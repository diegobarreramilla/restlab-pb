import { ReadyRequest } from './request';

export interface SnippetLanguage {
  id: string;
  label: string;
  write: (request: ReadyRequest) => string;
}

const shell = (text: string): string => `'${text.replace(/'/g, '\'\\\'\'')}'`;
// A JSON string is also a valid literal in JavaScript, Python and Go once these two are escaped
const quoted = (text: string): string => JSON.stringify(text).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const fileName = (path: string): string => path.split(/[\\/]/).pop() || 'file';

const curl = ({ method, url, headers, basic, pending, body }: ReadyRequest): string => {
  const lines = [`curl ${method === 'GET' ? '' : `-X ${method} `}${shell(url)}`];
  if (basic) lines.push(`-u ${shell(`${basic.username}:${basic.password}`)}`);
  if (pending === 'digest' || pending === 'ntlm') lines.push(`--${pending} -u ${shell('{{username}}:{{password}}')}`);
  headers.forEach(([name, value]) => lines.push(`-H ${shell(`${name}: ${value}`)}`));
  if (body?.kind === 'text') lines.push(`--data-raw ${shell(body.text)}`);
  if (body?.kind === 'urlencoded') body.fields.forEach(([name, value]) => lines.push(`--data-urlencode ${shell(`${name}=${value}`)}`));
  if (body?.kind === 'multipart') body.fields.forEach(({ name, value, isFile }) => lines.push(`-F ${shell(`${name}=${isFile ? '@' : ''}${value}`)}`));
  if (body?.kind === 'file') lines.push(`--data-binary ${shell(`@${body.path}`)}`);
  return lines.join(' \\\n  ');
};

const javascript = ({ method, url, headers, basic, body }: ReadyRequest): string => {
  const before: string[] = [];
  const options = [`method: ${quoted(method)}`];
  const entries = headers.map(([name, value]) => `    ${quoted(name)}: ${quoted(value)}`);
  if (basic) entries.push(`    'Authorization': 'Basic ' + btoa(${quoted(`${basic.username}:${basic.password}`)})`);
  if (entries.length) options.push(`headers: {\n${entries.join(',\n')}\n  }`);
  if (body?.kind === 'text') options.push(`body: ${quoted(body.text)}`);
  if (body?.kind === 'urlencoded') options.push(`body: new URLSearchParams([\n${body.fields.map(([name, value]) => `    [${quoted(name)}, ${quoted(value)}]`).join(',\n')}\n  ])`);
  if (body?.kind === 'multipart') {
    before.push('const form = new FormData();', ...body.fields.map(({ name, value, isFile }) =>
      isFile ? `form.append(${quoted(name)}, fileInput.files[0]); // ${fileName(value)}` : `form.append(${quoted(name)}, ${quoted(value)});`), '');
    options.push('body: form');
  }
  if (body?.kind === 'file') options.push(`body: fileInput.files[0] // ${fileName(body.path)}`);
  return [...before, `const response = await fetch(${quoted(url)}, {`, `  ${options.join(',\n  ')}`, '});', '', 'console.log(response.status, await response.text());'].join('\n');
};

const python = ({ method, url, headers, basic, body }: ReadyRequest): string => {
  const args = [quoted(method), quoted(url)];
  if (headers.length) args.push(`headers={\n${headers.map(([name, value]) => `        ${quoted(name)}: ${quoted(value)}`).join(',\n')}\n    }`);
  if (basic) args.push(`auth=(${quoted(basic.username)}, ${quoted(basic.password)})`);
  if (body?.kind === 'text') args.push(`data=${quoted(body.text)}.encode("utf-8")`);
  if (body?.kind === 'urlencoded') args.push(`data=[${body.fields.map(([name, value]) => `(${quoted(name)}, ${quoted(value)})`).join(', ')}]`);
  if (body?.kind === 'multipart') {
    args.push(`files=[\n${body.fields.map(({ name, value, isFile }) => `        (${quoted(name)}, ${isFile ? `open(${quoted(value)}, "rb")` : `(None, ${quoted(value)})`})`).join(',\n')}\n    ]`);
  }
  if (body?.kind === 'file') args.push(`data=open(${quoted(body.path)}, "rb")`);
  return ['import requests', '', 'response = requests.request(', ...args.map((arg) => `    ${arg},`), ')', '', 'print(response.status_code, response.text)'].join('\n');
};

const go = ({ method, url, headers, basic, body }: ReadyRequest): string => {
  const imports = new Set(['fmt', 'io', 'net/http']);
  const lines: string[] = [];
  let payload = 'nil';
  let formType = '';
  if (body?.kind === 'text') {
    imports.add('strings');
    payload = `strings.NewReader(${quoted(body.text)})`;
  } else if (body?.kind === 'urlencoded') {
    imports.add('strings').add('net/url');
    lines.push('form := url.Values{}', ...body.fields.map(([name, value]) => `form.Add(${quoted(name)}, ${quoted(value)})`));
    payload = 'strings.NewReader(form.Encode())';
  } else if (body?.kind === 'file') {
    imports.add('os');
    lines.push(`file, err := os.Open(${quoted(body.path)})`, 'if err != nil {', '\tpanic(err)', '}', 'defer file.Close()');
    payload = 'file';
  } else if (body?.kind === 'multipart') {
    imports.add('bytes').add('mime/multipart');
    lines.push('var data bytes.Buffer', 'form := multipart.NewWriter(&data)');
    body.fields.forEach(({ name, value, isFile }) => {
      if (isFile) {
        imports.add('os');
        lines.push('{', `\tfile, _ := os.Open(${quoted(value)})`, `\tpart, _ := form.CreateFormFile(${quoted(name)}, ${quoted(fileName(value))})`, '\tio.Copy(part, file)', '}');
      } else lines.push(`form.WriteField(${quoted(name)}, ${quoted(value)})`);
    });
    lines.push('form.Close()');
    payload = '&data';
    formType = 'request.Header.Set("Content-Type", form.FormDataContentType())';
  }
  lines.push(`request, err := http.NewRequest(${quoted(method)}, ${quoted(url)}, ${payload})`, 'if err != nil {', '\tpanic(err)', '}');
  headers.forEach(([name, value]) => lines.push(`request.Header.Set(${quoted(name)}, ${quoted(value)})`));
  if (formType) lines.push(formType);
  if (basic) lines.push(`request.SetBasicAuth(${quoted(basic.username)}, ${quoted(basic.password)})`);
  lines.push('', 'response, err := http.DefaultClient.Do(request)', 'if err != nil {', '\tpanic(err)', '}', 'defer response.Body.Close()', '', 'text, _ := io.ReadAll(response.Body)', 'fmt.Println(response.Status, string(text))');
  return ['package main', '', 'import (', ...[...imports].sort().map((name) => `\t"${name}"`), ')', '', 'func main() {', ...lines.map((line) => (line ? `\t${line}` : '')), '}'].join('\n');
};

export const SNIPPET_LANGUAGES: SnippetLanguage[] = [
  { id: 'curl', label: 'cURL', write: curl },
  { id: 'javascript', label: 'JavaScript', write: javascript },
  { id: 'python', label: 'Python', write: python },
  { id: 'go', label: 'Go', write: go }
];
