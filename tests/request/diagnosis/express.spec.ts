import { spawn } from 'child_process';
import path from 'path';
import { test, expect } from '../../../playwright';
import { createCollection, createRequest, openCollectionSettings, openRequest, selectResponsePaneTab, sendRequest } from '../../utils/page';

const TESTBENCH = path.resolve(__dirname, '../../../packages/routejay-tests');

test('an Express server is told apart from its libraries', async ({ page, electronApp, createTmpDir }) => {
  // The testbench also opens a gRPC port that another one may hold: only its routes are used here.
  const server = spawn(process.execPath, ['--inspect=127.0.0.1:0', '-e', `
    const app = require('express')();
    app.use('/private', require('express-basic-auth')({ users: { me: 'secret' } }));
    app.use(require('./src/utils/xmlParser')());
    app.use('/auth', require('./src/auth/bearer'));
    const server = app.listen(0, '127.0.0.1', () => console.log('port ' + server.address().port));
  `], { cwd: TESTBENCH });
  const numberIn = (stream: NodeJS.ReadableStream, pattern: RegExp) => new Promise<number>((resolve) => {
    let text = '';
    stream.on('data', (chunk) => {
      text += chunk;
      const found = pattern.exec(text);
      if (found) resolve(Number(found[1]));
    });
  });
  try {
    const [port, inspectPort] = await Promise.all([numberIn(server.stdout, /port (\d+)/), numberIn(server.stderr, /ws:\/\/127\.0\.0\.1:(\d+)\//)]);
    await electronApp.evaluate(({ dialog }, chosen) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chosen] });
    }, TESTBENCH);
    await createCollection(page, 'express', await createTmpDir('diagnosis-express'));
    await createRequest(page, 'no token', 'express', { url: `http://127.0.0.1:${port}/auth/protected` });
    await createRequest(page, 'no route', 'express', { url: `http://127.0.0.1:${port}/nothing` });
    await createRequest(page, 'library', 'express', { url: `http://127.0.0.1:${port}/private` });
    const summary = page.getByTestId('diagnosis-summary');

    await test.step('What turned the request down is the line that answered', async () => {
      await openCollectionSettings(page, 'express');
      await page.getByTestId('project-routes-link').click();
      await openRequest(page, 'express', 'no token', { persist: true });
      await sendRequest(page, 401);
      await selectResponsePaneTab(page, 'Diagnosis');
      await page.getByTestId('diagnosis-port').fill(String(inspectPort));
      await page.getByTestId('diagnosis-connect').click();
      await page.getByTestId('diagnosis-send-again').click();
      await expect(summary).toContainText('Your server turned it down at bearer.js:8');
    });

    await test.step('When no route takes it, the code it went by is not blamed', async () => {
      await openRequest(page, 'express', 'no route', { persist: true });
      await sendRequest(page, 404);
      await selectResponsePaneTab(page, 'Diagnosis');
      await expect(summary).toContainText('No route of yours took it. The last code of yours it went through was xmlParser.js:25');
    });

    await test.step('When a library answers first, it says the request did not get to the code', async () => {
      await openRequest(page, 'express', 'library', { persist: true });
      await sendRequest(page, 401);
      await selectResponsePaneTab(page, 'Diagnosis');
      await expect(summary).toHaveText('The server answered 401 before getting to your code.');
    });
  } finally {
    server.kill('SIGKILL');
  }
});
