import fs from 'fs';
import os from 'os';
import path from 'path';
import { readProjectRoutes } from './index';
import { isRelevantPath } from './scan';

describe('the local setup of a project', () => {
  let root;
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'local-setup-'));
  });
  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  const read = async (files) => {
    Object.entries(files).forEach(([name, content]) => {
      const filePath = path.join(root, name);
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
    });
    return (await readProjectRoutes(root)).localSetup;
  };
  const urls = ({ servers }) => servers.map(({ url }) => url);

  it('takes the port of an Express server from its code', async () => {
    const setup = await read({ 'src/app.js': 'const app = express();\n\napp.listen(process.env.PORT || 4100);\n' });
    expect(setup.servers).toEqual([{ url: 'http://localhost:4100', location: 'src/app.js:3' }]);
  });

  it('leaves out the ports that only the tests use', async () => {
    expect(urls(await read({ 'tests/app.js': 'app.listen(9999)', 'app.spec.js': 'app.listen(9998)' }))).toEqual([]);
  });

  it('takes the port of the scripts of package.json', async () => {
    expect(urls(await read({ 'package.json': { scripts: { dev: 'next dev -p 4000', build: 'x --port 1' } } }))).toEqual(['http://localhost:4000']);
  });

  it('puts the plain address of launchSettings.json before the one with a certificate', async () => {
    const setup = await read({
      'Properties/launchSettings.json': '\uFEFF{\n  // the profile of Visual Studio\n  "profiles": { "http": { "applicationUrl": "https://localhost:7001;http://localhost:5001" } }\n}'
    });
    expect(urls(setup)).toEqual(['http://localhost:5001', 'https://localhost:7001']);
  });

  it.each([
    ['application.properties', 'server.port=8090\n'],
    ['application.yml', 'server:\n  port: ${PORT:8090}\n'],
    ['application-dev.yaml', 'spring:\n  x: 1\n---\nserver.port: 8090\n']
  ])('takes the port of %s before the usual one of Spring', async (name, content) => {
    const setup = await read({ 'pom.xml': '<artifactId>spring-boot-starter-web</artifactId>', [`src/main/resources/${name}`]: content });
    expect(urls(setup)).toEqual(['http://localhost:8090', 'http://localhost:8080']);
    expect(setup.servers[1]).toEqual({ url: 'http://localhost:8080', framework: 'Spring Boot' });
  });

  it('does not take the port of production', async () => {
    expect(urls(await read({ 'application-prod.yml': 'server:\n  port: 80\n' }))).toEqual([]);
  });

  it('takes the ports Compose publishes for what the project builds, not for its database', async () => {
    const setup = await read({
      'docker-compose.yml': 'services:\n  api:\n    build: .\n    ports:\n      - "127.0.0.1:3005:80"\n      - "${WEB:-3006}:81"\n      - "9000"\n      - published: 3007\n        target: 82\n  db:\n    image: postgres\n    ports: ["5432:5432"]\n'
    });
    expect(urls(setup)).toEqual(['http://localhost:3005', 'http://localhost:3006', 'http://localhost:3007']);
  });

  it('reads the example of the variables and never the real ones', async () => {
    const setup = await read({
      '.env': 'PORT=1111\nAPI_KEY=real\n',
      '.env.local': 'PORT=2222\n',
      '.env.example': '# server\r\nPORT=3500 # local\r\nexport API_KEY="change me"\r\nEMPTY=\r\n'
    });
    expect(urls(setup)).toEqual(['http://localhost:3500']);
    expect(setup.variables).toEqual([
      { name: 'PORT', value: '3500', location: '.env.example:2' },
      { name: 'API_KEY', value: 'change me', location: '.env.example:3' },
      { name: 'EMPTY', value: '', location: '.env.example:4' }
    ]);
    expect(isRelevantPath('/code/.env.example')).toBe(true);
    expect(isRelevantPath('/code/.env')).toBe(false);
  });

  it('survives files it cannot understand', async () => {
    expect(await read({ 'package.json': '{', 'compose.yaml': 'a: [', 'application.yml': '\t:' })).toEqual({ servers: [], variables: [] });
  });
});
