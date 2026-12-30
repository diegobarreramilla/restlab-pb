import { DocsModel, DocsPage, docsText, trailOf } from '../model';

interface Entry {
  page: DocsPage;
  name: string;
  url: string;
  rest: string;
}

const MAX_RESULTS = 40;
const plain = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const indexPage = (page: DocsPage): Entry => {
  const details = page.protocol ? page.node[page.protocol] : {};
  const names = [...(details.params ?? []), ...(details.headers ?? [])].map((entry: any) => `${entry.name} ${entry.description ?? ''}`);
  return {
    page,
    name: plain(page.name),
    url: plain(`${page.method} ${page.url}`),
    rest: plain([...trailOf(page).map((folder) => folder.name), ...(page.node.info?.tags ?? []), ...names, docsText(page.node.docs).slice(0, 4000)].join(' '))
  };
};

/** Every word must appear; a page found by its name goes before one found by its address, and by its text last */
export const createSearch = (model: DocsModel): ((query: string) => DocsPage[]) => {
  let index: Entry[] | null = null;
  return (query) => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    index = index ?? model.pages.map(indexPage);
    const found: { page: DocsPage; score: number }[] = [];
    index.forEach(({ page, name, url, rest }) => {
      let score = 0;
      for (const word of words) {
        if (name.startsWith(word)) score += 4;
        else if (name.includes(word)) score += 3;
        else if (url.includes(word)) score += 2;
        else if (rest.includes(word)) score += 1;
        else return;
      }
      found.push({ page, score });
    });
    return found.sort((one, other) => other.score - one.score).slice(0, MAX_RESULTS).map(({ page }) => page);
  };
};
