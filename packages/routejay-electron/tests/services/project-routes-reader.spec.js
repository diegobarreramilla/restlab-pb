const fs = require('fs');
const os = require('os');
const path = require('path');
const { readProjectRoutes, closeProjectReader } = require('../../src/services/project-routes/reader');

describe('project reader', () => {
  let project;

  beforeAll(() => {
    project = fs.mkdtempSync(path.join(os.tmpdir(), 'project-reader-'));
    fs.writeFileSync(path.join(project, 'package.json'), JSON.stringify({ dependencies: { express: '4' } }));
    fs.writeFileSync(path.join(project, 'app.js'), `const express = require('express');\nconst app = express();\napp.get('/users', list);\n`);
  });

  afterAll(async () => {
    await closeProjectReader();
    fs.rmSync(project, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
  });

  it('reads several projects at once, and again after its threads were closed', async () => {
    const results = await Promise.all([readProjectRoutes(project), readProjectRoutes(project), readProjectRoutes(project)]);
    expect(results.map(({ routeCount }) => routeCount)).toEqual([1, 1, 1]);

    await closeProjectReader();
    await expect(readProjectRoutes(project)).resolves.toMatchObject({ source: 'code', routeCount: 1 });
  });
});
