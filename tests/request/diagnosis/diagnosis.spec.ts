import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import type { Readable } from 'stream';
import { test, expect } from '../../../playwright';
import { createCollection, createRequest, openCollectionSettings, openRequest, selectResponsePaneTab, sendRequest } from '../../utils/page';

const SERVER = `const http = require('http');
const { findOrder } = require('./orders');
const readOrder = async (req, res) => {
  const order = await findOrder(req.url.split('/').pop());
  if (!order) {
    res.statusCode = 404;
    return res.end('{"message":"none"}');
  }
  res.end(JSON.stringify(order));
};
const server = http.createServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  readOrder(req, res).catch((error) => {
    res.statusCode = 500;
    res.end('{"message":"Internal error"}');
  });
});
server.listen(0, '127.0.0.1', () => console.log('port ' + server.address().port));
`;
const ORDERS = `const rows = { 1: { id: 1, name: 'Lamp' } };
exports.findOrder = async (id) => {
  if (id === '3') {
    throw new Error('no connection');
  }
  return rows[id];
};
`;

const numberIn = (stream: Readable, pattern: RegExp) => new Promise<number>((resolve) => {
  let text = '';
  stream.on('data', (chunk) => {
    text += chunk;
    const found = pattern.exec(text);
    if (found) resolve(Number(found[1]));
  });
});

test('an answer is followed to the line of the server that gave it', async ({ page, electronApp, createTmpDir }) => {
  // Five steps in one window: on a busy computer they go beyond the usual limit.
  test.setTimeout(90_000);
  const root = await createTmpDir('diagnosis');
  const write = (file: string, content: string) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  };
  write('shop-api/server.js', SERVER);
  write('shop-api/orders.js', ORDERS);
  const choose = (folder: string) => electronApp.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chosen] });
  }, path.join(root, folder));

  const server = spawn(process.execPath, ['--inspect=127.0.0.1:0', 'server.js'], { cwd: path.join(root, 'shop-api') });
  try {
    const [port, inspectPort] = await Promise.all([numberIn(server.stdout, /port (\d+)/), numberIn(server.stderr, /ws:\/\/127\.0\.0\.1:(\d+)\//)]);
    await createCollection(page, 'diagnosis', await createTmpDir('diagnosis-collection'));
    for (const [name, id] of [['good order', '1'], ['unknown order', '2'], ['broken order', '3']]) {
      await createRequest(page, name, 'diagnosis', { url: `http://127.0.0.1:${port}/orders/${id}` });
    }
    const summary = page.getByTestId('diagnosis-summary');
    const step = page.getByTestId('diagnosis-server');

    await test.step('Nothing shows until a project is linked', async () => {
      await openRequest(page, 'diagnosis', 'good order', { persist: true });
      await sendRequest(page, 200);
      await expect(page.getByTestId('response-pane').getByRole('tab', { name: 'Diagnosis' })).toHaveCount(0);
    });

    await test.step('Once the project is linked, the server is connected from the answer', async () => {
      await choose('shop-api');
      await openCollectionSettings(page, 'diagnosis');
      await page.getByTestId('project-routes-link').click();
      await openRequest(page, 'diagnosis', 'good order');
      await selectResponsePaneTab(page, 'Diagnosis');
      await page.getByTestId('diagnosis-port').fill(String(port));
      await page.getByTestId('diagnosis-connect').click();
      await expect(page.getByTestId('diagnosis-error')).toContainText(`port ${port}`);
      await page.getByTestId('diagnosis-port').fill(String(inspectPort));
      await page.getByTestId('diagnosis-connect').click();
      await page.getByTestId('diagnosis-send-again').click();
      await expect(step).toContainText('It went through 2 functions of yours:');
      await expect(step.getByTestId('diagnosis-function')).toContainText(['readOrder', 'findOrder']);
      await expect(summary).toContainText('Your server answered from server.js:9');
    });

    await test.step('A rejection points at the line that decided it, and opens its code', async () => {
      await openRequest(page, 'diagnosis', 'unknown order');
      await sendRequest(page, 404);
      await selectResponsePaneTab(page, 'Diagnosis');
      await expect(summary).toContainText('Your server turned it down at server.js:7');
      await step.getByTestId('diagnosis-function-toggle').first().click();
      await expect(step.locator('[data-state="skipped"]')).toHaveText(['9  res.end(JSON.stringify(order));']);
    });

    await test.step('A failure leads from the answer to the line that threw', async () => {
      await openRequest(page, 'diagnosis', 'broken order');
      await sendRequest(page, 500);
      await page.getByTestId('server-error-see-code').click();
      await expect(summary).toContainText('Your server failed at orders.js:4');
      await expect(summary).toContainText('throw new Error(\'no connection\');');
    });

    await test.step('Once stopped, sends are not followed', async () => {
      await page.getByTestId('diagnosis-stop').click();
      await sendRequest(page, 500);
      await selectResponsePaneTab(page, 'Diagnosis');
      await expect(summary).toContainText('The server answered 500.');
    });
  } finally {
    server.kill('SIGKILL');
  }
});
