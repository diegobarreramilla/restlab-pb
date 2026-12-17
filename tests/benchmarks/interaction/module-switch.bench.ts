import { test, waitForReadyPage } from '../../../playwright';
import { type ElectronApplication, type Page } from '@playwright/test';
import { generateCollection } from '../utils/collection-generator';
import { summarize } from '../utils/stats';
import { writeResults, buildResultEntry, type ResultEntry } from '../utils/results';
import { summarizeProfile, SAMPLING_INTERVAL_US, type CpuProfile } from '../utils/cpu-profile';
import * as path from 'path';
import * as fs from 'fs';

const LAUNCHES = 5;
const COLLECTION_NAME = 'module-switch';
const STARTUP_TIMEOUT = 3 * 60_000;

// Each module is opened from the title bar and timed until its screen shows. A fresh app measures the
// first open, which pays for loading the screen's code; the second open shows what is left once it is loaded.
const MODULES = [
  { module: 'git', selector: '[data-testid="collection-settings-tab-git"].active' },
  { module: 'runner', selector: '[data-testid="runner-run-button"]' },
  { module: 'specification', selector: '[data-testid="openapi-connect-button"]' }
];

function writePreferences(userDataPath: string, collectionPath: string) {
  const preferences = {
    maximized: false,
    lastOpenedCollections: [collectionPath],
    preferences: {
      onboarding: { hasLaunchedBefore: true, hasSeenWelcomeModal: true, lastSeenVersion: '2.0.0' }
    }
  };
  fs.writeFileSync(path.join(userDataPath, 'preferences.json'), JSON.stringify(preferences, null, 2));
}

// Timed inside the page, from the click to the moment the screen's element is in the DOM, so Playwright's
// own polling does not count.
async function openModule(page: Page, { module, selector }: (typeof MODULES)[number]) {
  return page.evaluate(({ module, selector }) => new Promise<number>((resolve) => {
    const start = performance.now();
    const check = () => {
      if (document.querySelector(selector)) {
        observer.disconnect();
        resolve(performance.now() - start);
      }
    };
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    (document.querySelector(`[data-testid="module-nav-${module}"]`) as HTMLElement).click();
    check();
  }), { module, selector });
}

// BENCH_PROFILE=1 records a CPU profile of each module's first open and prints where the time goes.
async function openModuleProfiled(page: Page, entry: (typeof MODULES)[number]) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: SAMPLING_INTERVAL_US });
  await cdp.send('Profiler.start');
  const elapsed = await openModule(page, entry);
  const { profile } = (await cdp.send('Profiler.stop')) as { profile: CpuProfile };
  const summary = summarizeProfile(profile);
  console.log(`[PROFILE] ${entry.module} first open: ${Math.round(elapsed)} ms wall, ${summary.busyMs} ms busy`);
  const byKind: Record<string, number> = {};
  const kindOf = new Map(profile.nodes.map((node) => [node.id, node.callFrame.functionName]));
  profile.samples.forEach((id, index) => {
    const name = kindOf.get(id) || '';
    const kind = ['(idle)', '(program)', '(garbage collector)'].includes(name) ? name : 'script';
    byKind[kind] = (byKind[kind] || 0) + (profile.timeDeltas[index] || 0) / 1000;
  });
  console.log(`[PROFILE] ${entry.module} by kind: ${Object.entries(byKind).map(([k, v]) => `${k} ${Math.round(v)} ms`).join(', ')}`);
  console.log(`[PROFILE] ${entry.module} self by file:\n${summary.selfByFile.join('\n')}`);
  console.log(`[PROFILE] ${entry.module} top self by function:\n${summary.selfByFrame.slice(0, 15).join('\n')}`);
  console.log(`[PROFILE] ${entry.module} inclusive:\n${summary.inclusive.slice(0, 15).join('\n')}`);
  return elapsed;
}

async function measureLaunch(
  launchElectronApp: (options: { userDataPath: string }) => Promise<ElectronApplication>,
  userDataPath: string
) {
  const app = await launchElectronApp({ userDataPath });
  try {
    const page = await waitForReadyPage(app, { timeout: STARTUP_TIMEOUT });
    await page.locator('#sidebar-collection-name').filter({ hasText: COLLECTION_NAME }).click();
    await page.getByTestId('module-nav').waitFor({ state: 'visible', timeout: STARTUP_TIMEOUT });

    const first: Record<string, number> = {};
    const second: Record<string, number> = {};
    const openFirst = process.env.BENCH_PROFILE === '1' ? openModuleProfiled : openModule;
    for (const entry of MODULES) first[entry.module] = await openFirst(page, entry);
    for (const entry of MODULES) second[entry.module] = await openModule(page, entry);
    return { first, second };
  } finally {
    await app.close();
  }
}

test.describe('Benchmark: Module Switch', () => {
  test('time to show each module from the title bar', async ({ createTmpDir, launchElectronApp }) => {
    test.setTimeout(15 * 60_000);

    const collectionDir = await createTmpDir('module-switch-collection');
    generateCollection({ dir: collectionDir, name: COLLECTION_NAME, requestCount: 10, format: 'bru' });
    const userDataPath = await createTmpDir('module-switch-userdata');
    writePreferences(userDataPath, collectionDir);

    // Migrates lastOpenedCollections into the default workspace and warms the disk cache; not measured.
    await measureLaunch(launchElectronApp, userDataPath);

    const timings: Record<string, number[]> = {};
    for (let i = 0; i < LAUNCHES; i++) {
      const { first, second } = await measureLaunch(launchElectronApp, userDataPath);
      for (const { module } of MODULES) {
        (timings[`${module}-first-open`] ||= []).push(first[module]);
        (timings[`${module}-second-open`] ||= []).push(second[module]);
      }
    }

    const entries: Record<string, ResultEntry> = {};
    for (const [key, values] of Object.entries(timings)) {
      const stats = summarize(values);
      console.log(`[BENCHMARK] ${key} — median: ${Math.round(stats.median)}ms, p90: ${Math.round(stats.p90)}ms, raw: [${values.map(Math.round).join(', ')}]`);
      entries[key] = buildResultEntry(values, { collection: COLLECTION_NAME });
    }

    const resultsDir = path.join(process.cwd(), 'tests', 'benchmarks', 'results');
    fs.mkdirSync(resultsDir, { recursive: true });
    const outputPath = path.join(resultsDir, 'module-switch.json');
    writeResults(outputPath, { name: 'Module Switch', unit: 'ms', direction: 'smaller' }, entries);
    console.log(`[BENCHMARK] Results written to ${outputPath}`);
  });
});
