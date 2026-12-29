import fs from 'fs';
import os from 'os';
import path from 'path';
import { inspectProject, readProjectRoutes } from './index';

describe('what there is to connect in a folder', () => {
  let root;
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'inspect-project-'));
  });
  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  const write = (files) => Object.entries(files).forEach(([name, content]) => {
    const filePath = path.join(root, name);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content);
  });
  const express = (name, port) => ({
    [`${name}/package.json`]: '{"dependencies":{"express":"4"}}',
    [`${name}/app.js`]: `const app = require('express')();\napp.get('/${name}', list);\napp.listen(${port});\n`
  });
  const compose = 'services:\n  orders:\n    build: ./orders\n    ports: ["8081:3001"]\n  users:\n    build:\n      context: .\n      dockerfile: users/Dockerfile\n    ports: ["8082:3002"]\n  db:\n    image: postgres\n    ports: ["5432:5432"]\n';
  const urls = ({ servers }) => servers.map(({ url }) => url);

  it('tells the backends of a repository apart, each with its own addresses', async () => {
    write({ ...express('orders', 3001), ...express('users', 3002), 'web/package.json': '{"dependencies":{"react":"18"}}', 'package.json': '{"workspaces":["*"]}', 'docker-compose.yml': compose });
    const { parts, ...whole } = await inspectProject(root);

    expect(parts.map(({ folder, frameworks, routeCount }) => ({ folder, frameworks, routeCount }))).toEqual([
      { folder: 'orders', frameworks: ['Express'], routeCount: 1 },
      { folder: 'users', frameworks: ['Express'], routeCount: 1 }
    ]);
    expect(parts[0].projectPath).toBe(path.join(root, 'orders'));
    expect(parts.map(urls)).toEqual([['http://localhost:3001', 'http://localhost:8081'], ['http://localhost:3002', 'http://localhost:8082']]);
    expect(urls(whole)).toEqual(expect.arrayContaining(['http://localhost:8081', 'http://localhost:8082']));
  });

  it('has nothing to tell apart in a project with one backend', async () => {
    write({ ...express('api', 3001), 'web/package.json': '{}' });
    expect(await inspectProject(root)).toEqual({ projectPath: root, parts: [], servers: [{ url: 'http://localhost:3001', location: 'api/app.js:3' }] });
  });

  it('does not take the usual port of a framework for an address of the project', async () => {
    write({ 'Gemfile': 'gem "rails"' });
    expect((await inspectProject(root)).servers).toEqual([]);
  });

  it('finds the port published by the Compose file at the root of the repository', async () => {
    write({ ...express('orders', 3001), 'docker-compose.yml': compose, '.git/HEAD': '' });
    const { localSetup } = await readProjectRoutes(path.join(root, 'orders'));
    expect(localSetup.servers).toEqual([
      { url: 'http://localhost:3001', location: 'app.js:3' },
      { url: 'http://localhost:8081', location: '../docker-compose.yml' }
    ]);
  });

  it('reads nothing above the folder when it is in no repository', async () => {
    write({ ...express('orders', 3001), 'docker-compose.yml': compose });
    expect(urls(await inspectProject(path.join(root, 'orders')))).toEqual(['http://localhost:3001']);
  });
});
