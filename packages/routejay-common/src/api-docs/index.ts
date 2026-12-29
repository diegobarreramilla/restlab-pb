import isRequestTagsIncluded, { getEffectiveTags, getSavedFolderTags } from '../tags';
import { collectionToMarkdown } from './markdown';
import { prepareForSharing } from './prepare';

export interface TaggedItem {
  type?: string;
  tags?: string[];
  items?: TaggedItem[];
  [key: string]: unknown;
}

export interface NamedEnvironment {
  name?: string;
  [key: string]: unknown;
}

export interface DocsCollection {
  name?: string;
  items?: TaggedItem[];
  environments?: NamedEnvironment[];
  [key: string]: unknown;
}

export interface DocsOpenCollection {
  info?: { name?: string; version?: string; [key: string]: unknown };
  extensions?: { routejay?: Record<string, unknown>; [key: string]: unknown };
  [key: string]: unknown;
}

/** The page's script and styles, from `@routejay/common/api-docs-viewer` */
export interface ApiDocsViewer {
  js: string;
  css: string;
}

export interface GenerateApiDocsOptions {
  /** `markdown` writes a text for a repository or an AI agent instead of a page */
  format?: 'html' | 'markdown';
  viewer?: ApiDocsViewer;
  tags?: { include?: string[]; exclude?: string[] };
  /** Names from the collection down to one folder, to document only that part */
  folderPath?: string[];
  environments?: { include?: string[]; exclude?: string[] };
  /** Variables of the workspace's environment */
  globalVariables?: { name?: string; value?: unknown; secret?: boolean; enabled?: boolean }[];
  gitCollectionUrl?: string | null;
  collectionVersion?: string | number | null;
  exportedAt?: string;
  /** Lets the reader send requests from the page. Without it the browser blocks every connection */
  tryIt?: boolean;
  includeScripts?: boolean;
}

export interface GeneratedApiDocs {
  content: string;
  /** Credentials written by hand that were left out */
  hiddenSecrets: number;
}

export interface ApiDocsDependencies {
  routejayToOpenCollection: (collection: DocsCollection) => DocsOpenCollection;
}

/** A request or folder with this tag never reaches the documentation */
export const HIDDEN_FROM_DOCS_TAG = 'no-docs';

const isFolder = (item: TaggedItem): boolean => item.type === 'folder' || Array.isArray(item.items);
const isRequestItem = (item: TaggedItem): boolean =>
  typeof item.type === 'string' && item.type.endsWith('-request');

export const filterRequestItemsByTags = <T extends TaggedItem>(
  items: T[],
  includeTags: string[] = [],
  excludeTags: string[] = [],
  inheritedTags: string[] = []
): T[] => {
  if (includeTags.length === 0 && excludeTags.length === 0) {
    return items;
  }

  const filtered: T[] = [];
  for (const item of items) {
    if (isFolder(item)) {
      const keptChildren = filterRequestItemsByTags(
        (item.items ?? []) as T[],
        includeTags,
        excludeTags,
        getEffectiveTags(getSavedFolderTags(item), inheritedTags)
      );
      if (keptChildren.length > 0) {
        filtered.push({ ...item, items: keptChildren });
      }
    } else if (isRequestItem(item)) {
      if (isRequestTagsIncluded(getEffectiveTags(item.tags, inheritedTags), includeTags, excludeTags)) {
        filtered.push(item);
      }
    } else {
      filtered.push(item);
    }
  }
  return filtered;
};

export const selectEnvironmentsByName = <E extends NamedEnvironment>(
  environments: E[],
  includeNames: string[] = [],
  excludeNames: string[] = []
): E[] => {
  const include = new Set(includeNames);
  const exclude = new Set(excludeNames);
  return environments.filter((env) => env.name != null && include.has(env.name) && !exclude.has(env.name));
};

/** Keeps one folder and the ones it hangs from, which hold the headers and authentication it inherits */
export const keepOnlyFolder = <T extends TaggedItem>(items: T[], folderPath: string[]): T[] => {
  const [name, ...rest] = folderPath;
  const folder = items.find((item) => isFolder(item) && item.name === name);
  if (!folder) throw new Error(`Folder not found: ${name}`);
  return [rest.length ? { ...folder, items: keepOnlyFolder((folder.items ?? []) as T[], rest) } : folder];
};

const withoutHidden = <T extends TaggedItem>(items: T[]): T[] =>
  items
    .filter((item) => !(isFolder(item) ? getSavedFolderTags(item) : item.tags ?? []).includes(HIDDEN_FROM_DOCS_TAG))
    .map((item) => (item.items ? { ...item, items: withoutHidden(item.items as T[]) } : item));

/** What of a collection goes into its documentation, for the page and for whoever announces how much that is */
export const selectDocsItems = <T extends TaggedItem>(items: T[], { folderPath, tags }: Pick<GenerateApiDocsOptions, 'folderPath' | 'tags'>): T[] =>
  filterRequestItemsByTags(
    withoutHidden(folderPath?.length ? keepOnlyFolder(items, folderPath) : items),
    tags?.include ?? [],
    tags?.exclude ?? []
  );

const escapeHtmlText = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Inside a script element only `<` can end the data early
const embedJson = (value: unknown): string => JSON.stringify(value).replace(/</g, '\\u003c');

export const stripGitCredentials = (url: string): string => {
  try {
    const parsed = new URL(url);
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && (parsed.username || parsed.password)) {
      parsed.username = '';
      parsed.password = '';
      return parsed.toString();
    }
    return url;
  } catch {
    return url;
  }
};

interface PageOptions {
  viewer: ApiDocsViewer;
  tryIt?: boolean;
  gitCollectionUrl?: string | null;
  exportedAt?: string;
}

export const buildApiDocsHtml = (openCollection: DocsOpenCollection, options: PageOptions): string => {
  const { viewer, tryIt, gitCollectionUrl, exportedAt } = options;
  const pageOptions = {
    tryIt: Boolean(tryIt),
    ...(gitCollectionUrl ? { repositoryUrl: stripGitCredentials(gitCollectionUrl) } : {}),
    ...(exportedAt ? { exportedAt } : {})
  };
  // The browser itself enforces it: the page connects to nothing, or only to send what the reader asks for
  const policy = `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: http: https:; media-src data: http: https:; font-src data:; connect-src ${tryIt ? 'http: https:' : '\'none\''}; base-uri 'none'; form-action 'none'`;
  const embed = (code: string): string => code.replace(/<\/(script|style)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Routejay">
<title>${escapeHtmlText(openCollection.info?.name || 'API')}</title>
<style>${embed(viewer.css)}</style>
</head>
<body>
<div id="docs"><noscript>This page needs JavaScript. / Esta página necesita JavaScript.</noscript></div>
<script type="application/json" id="collection-data">${embedJson(openCollection)}</script>
<script type="application/json" id="docs-options">${embedJson(pageOptions)}</script>
<script>${embed(viewer.js)}</script>
</body>
</html>
`;
};

const sanitizeDocsFileName = (name: string): string =>
  name
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/^[.\s-]+/, '')
    .replace(/[.\s]+$/, '');

export const getApiDocsFileName = (collectionName: string | null | undefined, format: 'html' | 'markdown' = 'html'): string =>
  `${sanitizeDocsFileName(collectionName ?? '') || 'collection'}-documentation.${format === 'markdown' ? 'md' : 'html'}`;

export const generateApiDocs = (
  collection: DocsCollection,
  options: GenerateApiDocsOptions,
  deps: ApiDocsDependencies
): GeneratedApiDocs => {
  const { environments, collectionVersion, format = 'html' } = options;
  const scopedCollection: DocsCollection = {
    ...collection,
    items: selectDocsItems(collection.items ?? [], options),
    environments: environments
      ? selectEnvironmentsByName(collection.environments ?? [], environments.include ?? [], environments.exclude ?? [])
      : collection.environments
  };

  const converted = deps.routejayToOpenCollection(scopedCollection);
  const { version, ...info } = converted.info ?? {};
  converted.info = collectionVersion != null && collectionVersion !== '' ? { ...info, version: String(collectionVersion) } : info;

  const { openCollection, hiddenSecrets } = prepareForSharing(converted, {
    includeScripts: options.includeScripts,
    globalVariables: options.globalVariables?.map(({ name, value, secret, enabled }) => ({
      name,
      ...(secret ? { secret: true } : { value }),
      ...(enabled === false ? { disabled: true } : {})
    }))
  });

  if (format === 'markdown') return { content: collectionToMarkdown(openCollection), hiddenSecrets };
  if (!options.viewer) throw new Error('The documentation page needs its viewer: pass the one from @routejay/common/api-docs-viewer.');
  return { content: buildApiDocsHtml(openCollection, { ...options, viewer: options.viewer }), hiddenSecrets };
};
