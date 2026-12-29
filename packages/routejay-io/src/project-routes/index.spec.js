import fs from 'fs';
import os from 'os';
import path from 'path';
import { readProjectRoutes } from './index';
import { isRelevantPath } from './scan';

const write = (root, relativePath, content) => {
  const filePath = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
};

describe('readProjectRoutes', () => {
  let root;
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'project-routes-'));
  });
  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  const expressProject = () => {
    write(root, 'package.json', JSON.stringify({ dependencies: { express: '^4.18.0' } }));
    write(root, 'src/app.js', `const express = require('express');\nconst app = express();\napp.get('/users/:id', one);\napp.post('/users', create);\n`);
    write(root, 'node_modules/lib/index.js', `const express = require('express');\nconst app = express();\napp.get('/from-a-dependency', x);\n`);
    write(root, 'dist/app.js', `const express = require('express');\nconst app = express();\napp.get('/from-build-output', x);\n`);
  };

  it('writes the routes read from the code as an OpenAPI document that says where each one is', async () => {
    expressProject();

    const result = await readProjectRoutes(root);

    expect(result).toMatchObject({ source: 'code', routeCount: 2, incompleteCount: 0, truncated: false });
    expect(result.frameworks).toEqual([{ id: 'express', name: 'Express', completeDescription: null }]);
    expect(Object.keys(result.spec.paths)).toEqual(['/users', '/users/{id}']);
    expect(result.spec.paths['/users/{id}'].get).toMatchObject({
      'parameters': [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      'x-routejay-source': 'src/app.js:3'
    });
    expect(result.spec['x-routejay-generated']).toBe(true);
  });

  it('uses a description already in the project instead of reading the code', async () => {
    expressProject();
    write(root, 'docs/openapi.yaml', 'openapi: 3.0.0\ninfo: { title: Real, version: "1" }\npaths:\n  /real:\n    get: {}\n    post: {}\n');
    write(root, 'docs/swagger-empty.json', '{"swagger":"2.0","paths":{}}');
    write(root, 'tsconfig.openapi.json', '{"compilerOptions":{}}');

    const result = await readProjectRoutes(root);

    expect(result).toMatchObject({ source: 'file', specFile: 'docs/openapi.yaml', routeCount: 2 });
    expect(result.spec.info.title).toBe('Real');
  });

  it('reads the code when the description only points at other files', async () => {
    expressProject();
    write(root, 'docs/openapi.json', '{"openapi":"3.0.0","paths":{"/users":{"$ref":"paths/users.json"}}}');

    await expect(readProjectRoutes(root)).resolves.toMatchObject({ source: 'code', routeCount: 2 });
  });

  it('reads a project of thousands of files to the end', async () => {
    expressProject();
    fs.mkdirSync(path.join(root, 'src/a-lib'));
    for (let index = 0; index < 7000; index += 1) fs.writeFileSync(path.join(root, 'src/a-lib', `part-${index}.js`), 'module.exports = 1;\n');
    write(root, 'src/z/deep/admin.js', `const express = require('express');\nconst app = express();\napp.get('/admin', panel);\n`);

    await expect(readProjectRoutes(root)).resolves.toMatchObject({ routeCount: 3, truncated: false });
  });

  it('says how the framework can publish a complete description of its own', async () => {
    write(root, 'requirements.txt', 'fastapi==0.110\nuvicorn\n');
    write(root, 'main.py', 'from fastapi import FastAPI\napp = FastAPI()\n\n@app.get("/items/{item_id}")\ndef item(item_id: int): ...\n');
    write(root, 'api/Api.csproj', '<Project Sdk="Microsoft.NET.Sdk.Web"></Project>');

    const { frameworks, routeCount } = await readProjectRoutes(root);

    expect(routeCount).toBe(1);
    expect(frameworks).toEqual([
      { id: 'aspnet', name: 'ASP.NET Core', completeDescription: { addPackage: 'Swashbuckle.AspNetCore' } },
      { id: 'fastapi', name: 'FastAPI', completeDescription: { servedAt: '/openapi.json' } }
    ]);
  });

  it('says so when the folder has no routes it can read', async () => {
    write(root, 'README.md', '# nothing here');

    expect(await readProjectRoutes(root)).toMatchObject({ source: 'none', spec: null, routeCount: 0, frameworks: [] });
  });

  it('answers the same for a folder that does not exist', async () => {
    expect(await readProjectRoutes(path.join(root, 'missing'))).toMatchObject({ source: 'none', routeCount: 0 });
  });
});

describe('isRelevantPath', () => {
  it.each([
    ['src/app.js', true],
    ['docs/openapi.yaml', true],
    ['pom.xml', true],
    ['src/app/api/image/route.tsx', true],
    ['src/app/page.tsx', false],
    ['node_modules/express/index.js', false],
    ['dist/app.js', false],
    ['README.md', false],
    ['src/types.d.ts', false]
  ])('%s', (filePath, expected) => {
    expect(isRelevantPath(filePath)).toBe(expected);
  });
});
