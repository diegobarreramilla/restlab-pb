import { execFile } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { promisify } from 'util';
import { expect, test } from '../../../playwright';
import { buildRunnerLocators, closeAllCollections, openCollectionFromPath, openRunnerTab } from '../../utils/page';

const DATA_FILE = path.join(__dirname, 'users.csv');
const CLI = path.resolve(__dirname, '../../../packages/routejay-cli/bin/routejay.js');

// The second row breaks one of its three tests
const EXPECTED = [
  ['nothing of another row is here:pass', 'is ana:pass', 'plan is not blocked:pass'],
  ['nothing of another row is here:pass', 'is luis; hijo:pass', 'plan is not blocked:fail'],
  ['nothing of another row is here:pass', 'is eva:pass', 'plan is not blocked:pass']
];

test.describe('Run a collection once for each row of a file', () => {
  test('the app gives each row its own results', async ({ page, electronApp, createTmpDir }) => {
    const location = path.join(await createTmpDir('run-data'), 'collection');
    await fs.promises.cp(path.join(__dirname, 'collection'), location, { recursive: true });
    const runner = buildRunnerLocators(page);

    await test.step('Choose the data file', async () => {
      await openCollectionFromPath(page, electronApp, location);
      await openRunnerTab(page, 'run-data');
      await electronApp.evaluate(({ dialog }, file) => {
        (dialog as any).originalShowOpenDialog = dialog.showOpenDialog;
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
      }, DATA_FILE);
      await page.getByTestId('runner-data-choose').click();
      await expect(page.getByTestId('runner-data-file')).toContainText('users.csv');
      await expect(page.getByTestId('runner-data-file')).toContainText('{{user}}');
      await electronApp.evaluate(({ dialog }) => {
        dialog.showOpenDialog = (dialog as any).originalShowOpenDialog;
      });
    });

    await test.step('Each row is an iteration, and one does not see the variables of another', async () => {
      await runner.runCollectionButton().click();
      await expect(page.getByTestId('runner-iteration-title')).toHaveText(['Iteration 1 of 3', 'Iteration 2 of 3', 'Iteration 3 of 3']);
      await expect(runner.runAgainButton()).toBeVisible();
      await expect(runner.passedTestRows()).toHaveCount(EXPECTED.flat().filter((row) => row.endsWith(':pass')).length);
      await expect(runner.failedTestRows()).toHaveCount(1);
      await expect(runner.resultItems().nth(1)).toContainText('luis; hijo');
      await expect(runner.resultItems().nth(1).getByTestId('runner-test-row-failed')).toContainText('plan is not blocked');
    });

    await closeAllCollections(page);
  });

  test('the CLI gives the same results', async ({ createTmpDir }) => {
    const report = path.join(await createTmpDir('run-data-cli'), 'report.json');
    const run = promisify(execFile)(process.execPath, [CLI, 'run', '--csv-file-path', DATA_FILE, '--reporter-json', report], { cwd: path.join(__dirname, 'collection') });
    await expect(run).rejects.toMatchObject({ code: 1 });

    const { results } = JSON.parse(await fs.promises.readFile(report, 'utf8'));
    expect(results.map((result: any) => result.iterationIndex)).toEqual([0, 1, 2]);
    expect(results.map((result: any) => result.testResults.map(({ description, status }: any) => `${description}:${status}`).sort())).toEqual(EXPECTED.map((tests) => [...tests].sort()));
  });
});
