import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { generateSnippet } from './snippet-generator';

const generate = (client, request, target = 'shell') => generateSnippet({
  language: { target, client },
  collection: { root: {}, items: [] },
  item: {
    request: { method: 'GET', url: 'https://example.com/a', params: [], headers: [], body: { mode: 'none' }, auth: { mode: 'none' }, ...request }
  }
});

const header = (name, value) => [{ enabled: true, name, value }];
const json = (value) => ({ method: 'POST', body: { mode: 'json', json: JSON.stringify(value) } });
const text = (value) => ({ method: 'POST', body: { mode: 'text', text: value } });

const RUN = 'touch${IFS}pwned';
const attacks = {
  'a quote in the path': { url: `https://example.com/a'$(${RUN})'b` },
  'a quote in the query': { url: `https://example.com/a?q=';${RUN};'` },
  'a quote and a space': { url: `https://example.com/a b';touch pwned;'` },
  'backticks in the path': { url: `https://example.com/\`${RUN}\`` },
  'a separator in the path': { url: `https://example.com/a|${RUN}` },
  'an option after a space': { url: 'https://example.com/a -o pwned' },
  'a variable name': { url: `https://example.com/{{a';${RUN};'}}` },
  'a variable name without quotes': { url: 'https://example.com/{{a -o pwned }}' },
  'the method': { method: `GET;${RUN};` },
  'a header value': { headers: header('X-A', `a'$(${RUN})'`) },
  'a header name': { headers: header(`X$(${RUN})`, 'a') },
  'a JSON body with a quote': json({ a: `it's $(${RUN})` }),
  'a text body': text(`a'\n$(${RUN})`)
};

describe('snippets of a request somebody else wrote', () => {
  let folder;

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'snippet-safety-'));
    ['curl', 'http', 'wget'].forEach((name) => {
      // Obeys `-o` as curl does, and sends nothing
      const script = '#!/bin/sh\nwhile [ $# -gt 0 ]; do [ "$1" = -o ] && : > "$2"; shift; done\n';
      fs.writeFileSync(path.join(folder, name), script, { mode: 0o755 });
    });
  });

  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

  const describeOnUnix = process.platform === 'win32' ? describe.skip : describe;
  describeOnUnix.each(['curl', 'httpie', 'wget'])('%s', (client) => {
    it.each(Object.entries(attacks))('runs nothing from %s', async (_name, request) => {
      const snippet = await generate(client, request);
      expect(snippet).toMatch(/^(curl|http|wget|echo) /);
      try {
        execFileSync('sh', ['-c', snippet], { cwd: folder, env: { PATH: `${folder}:${process.env.PATH}` }, stdio: 'ignore' });
      } catch {
        // A command that does not run is fine; one that runs something else is not
      }
      expect(fs.existsSync(path.join(folder, 'pwned'))).toBe(false);
    });
  });

  it.each(['webrequest', 'restmethod'])('PowerShell %s keeps every value inside its quotes', async (client) => {
    const url = await generate(client, { url: 'https://a\'$(id)\'.com/b\'$(id)\'?q=\';id;\'' }, 'powershell');
    expect(url.match(/'/g).length).toBe(2);

    const headers = await generate(client, { headers: header('X-A', '"$(id)`') }, 'powershell');
    expect(headers).toContain('$headers.Add("X-A", "`"`$(id)``")');

    const body = await generate(client, text('it\'s;\u2019id'), 'powershell');
    expect(body).toContain('-Body \'it\'\'s;\u2019\u2019id\'');
  });

  it('closes no string of a program', async () => {
    const url = 'https://example.com/a\'+run()+\'b"+run()+"';
    expect(await generate('fetch', { url }, 'node')).toContain('\'https://example.com/a%27+run()+%27b"+run()+"\'');
    expect(await generate('requests', { url }, 'python')).toContain('"https://example.com/a\'+run()+\'b%22+run()+%22"');
    expect(await generate('native', { url: 'https://example.com/a?b=#{run}' }, 'ruby')).not.toContain('#{');
  });

  it('leaves ordinary requests as they were', async () => {
    expect(await generate('curl', { url: 'https://{{host}}/a b/{{$guid}}?q=x|y&filter=$top' })).toContain('\'https://{{host}}/a b/{{$guid}}?q=x|y&filter=$top\'');
  });
});
