import fs from 'fs';
import path from 'path';
import { Page } from '@playwright/test';
import { test, expect } from '../../../playwright';
import { buildCommonLocators } from '../../utils/page/locators';
import { buildPreferencesLocators } from '../../utils/page/preferences';

const TRANSLATIONS = path.join(__dirname, '../../../packages/routejay-app/src/i18n/translation');

const readTexts = (language: string): Map<string, string> => {
  const texts = new Map<string, string>();
  const collect = (value: unknown, key: string) => {
    if (typeof value === 'string') texts.set(key, value.trim());
    else if (value && typeof value === 'object') Object.entries(value).forEach(([name, child]) => collect(child, `${key}.${name}`));
  };
  const folder = path.join(TRANSLATIONS, language);
  fs.readdirSync(folder).filter((file) => file.endsWith('.json')).forEach((file) => {
    collect(JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8')), '');
  });
  return texts;
};

const english = readTexts('en');
const spanish = readTexts('es');
const spanishTexts = new Set(spanish.values());
// What the app says in English and never in Spanish: seeing one of these means a text was left untranslated
const onlyEnglish = new Set([...english.values()].filter((text) => text.length > 2 && !spanishTexts.has(text)));

const spanishFor = (englishText: string) => {
  const key = [...english].find(([, text]) => text === englishText)?.[0];
  return spanish.get(key ?? '') ?? englishText;
};

// Themes keep their own name in every language (one of them is called Dark)
const visibleTexts = (page: Page) => page.evaluate(() => {
  const texts = new Set<string>();
  document.querySelectorAll<HTMLElement>('body *').forEach((element) => {
    if (!element.checkVisibility({ visibilityProperty: true }) || element.closest('.CodeMirror, .theme-variant-name')) return;
    ['title', 'aria-label', 'placeholder'].forEach((name) => texts.add(element.getAttribute(name) ?? ''));
    element.childNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) texts.add(node.textContent ?? '');
    });
  });
  return [...texts].map((text) => text.trim()).filter(Boolean);
});

const expectNoEnglish = async (page: Page, screen: string) => {
  await expect
    .poll(async () => (await visibleTexts(page)).filter((text) => onlyEnglish.has(text)), { message: `English texts in: ${screen}` })
    .toEqual([]);
};

test('Routejay started in Spanish shows no English text of its own', async ({ pageWithUserData: page }) => {
  test.slow();
  const { sidebar } = buildCommonLocators(page);

  await test.step('The first screen', async () => {
    await expect(sidebar.collection('tienda')).toBeVisible();
    await expectNoEnglish(page, 'first screen');
  });

  await test.step('What is new, shown after an update', async () => {
    await expect(page.getByRole('heading', { name: 'Novedades de Routejay' })).toBeVisible();
  });

  await test.step('A collection and one of its requests', async () => {
    await sidebar.collection('tienda').click();
    await expect(sidebar.request('ping')).toBeVisible();
    await expectNoEnglish(page, 'collection');
    await sidebar.request('ping').click();
    await expect(page.getByTestId('request-pane')).toBeVisible();
    await expectNoEnglish(page, 'request');
  });

  await test.step('Every tab of Preferences', async () => {
    await page.getByRole('button', { name: spanishFor('Open Preferences') }).click();
    const tabs = page.locator('[role="tab"][id$="-tab"]');
    await expect(buildPreferencesLocators(page).tabByKey('general')).toBeVisible();
    const ids = await tabs.evaluateAll((nodes) => nodes.map((node) => node.id));
    for (const id of ids) {
      await page.locator(`#${id}`).click();
      await expect(page.locator(`#${id}`)).toHaveAttribute('aria-selected', 'true');
      await expectNoEnglish(page, id);
    }
  });
});
