// The product name shown in the interface. The main process keeps its own copy in
// bruno-electron/src/branding.js; keep both in sync.
export const APP_NAME = 'RestLab';

// RestLab's own public places. Every screen that links to one of them hides the link when its value is null,
// so a place that goes away is removed by setting it back to null instead of sending people elsewhere.
// The main process keeps its own copy of REPOSITORY_URL and DOCS_URL in bruno-electron/src/branding.js, and the
// CLI repeats DOCS_URL in its help (bruno-cli/src/constants.js); change all three together.
// See docs/branding.md.
export const REPOSITORY_URL = 'https://github.com/diegobarreramilla/restlab';
export const ISSUES_URL = `${REPOSITORY_URL}/issues`;
export const DOCS_URL = `${REPOSITORY_URL}/tree/main/docs/guide`;
