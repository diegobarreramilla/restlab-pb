import type { T_RunnerRequestExecutionResult } from '../../types';

export const getFilteredRequestResults = (results: T_RunnerRequestExecutionResult[] = [], onlyFailed = false) => {
  const indexedResults = (Array.isArray(results) ? results : []).map((value, index) => ({ value, index }));

  if (!onlyFailed) {
    return indexedResults;
  }

  return indexedResults.filter(
    ({ value }) =>
      value?.status === 'error'
      || (value?.status !== 'skipped' && !!value?.error)
      || !!value?.testResults?.find((t) => t.status !== 'pass')
      || !!value?.assertionResults?.find((t) => t.status !== 'pass')
  );
};

export const formatTotalRunDuration = (runStartTime = '', runCompletionTime = '') => {
  const durationMs = new Date(runCompletionTime).getTime() - new Date(runStartTime).getTime();
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    return '-';
  }
  return durationMs / 1000 + 's';
};

/*
 * The report holds what servers answered, so the page treats it as untrusted: it asks for nothing outside, it writes
 * every value as text, and an HTML body is drawn in a frame that runs no script.
 */
const POLICY = 'default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data:; base-uri \'none\'; form-action \'none\'';

const LETTER = 'M28.9 23H50.04Q55.26 23 59.22 25.05Q63.17 27.09 65.37 30.63Q67.57 34.18 67.57 38.75Q67.57 43.49 65.36 47Q63.15 50.52 59.16 52.48Q56.41 53.83 53.03 54.25L71.1 77H58.39L41.15 54.44H39.36V77H28.9V23ZM39.36 31.53V46.31H49.08Q52.92 46.31 55.03 44.34Q57.14 42.38 57.14 38.92Q57.14 35.75 55.06 33.64Q52.98 31.53 49.14 31.53H39.36Z';

const LOGO = `<svg class="logo" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" aria-hidden="true">
        <mask id="letter"><rect width="100" height="100" fill="white" /><path transform="translate(-2 -2)" d="${LETTER}" fill="black" /></mask>
        <rect x="1.5" y="1.5" width="97" height="97" rx="27" />
        <g mask="url(#letter)"><path class="logo-shadow" transform="translate(4 4)" d="${LETTER}" /></g>
        <path transform="translate(-2 -2)" d="${LETTER}" />
      </svg>`;

const STYLES = `
      :root {
        --bg: #ffffff; --ink: #111318; --soft: #50545e; --line: rgb(17 19 24 / .13); --tint: rgb(17 19 24 / .04);
        --accent: #4f46e5; --pass: #17683a; --fail: #b3261e; --skip: #94500a;
        --ui: "IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif;
        --mono: "IBM Plex Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace;
        color-scheme: light;
      }
      :root[data-theme="dark"] {
        --bg: #0e0f12; --ink: #f1f2f4; --soft: #a3a8b3; --line: rgb(255 255 255 / .15); --tint: rgb(255 255 255 / .05);
        --accent: #a29dff; --pass: #7fce9b; --fail: #ff9089; --skip: #e5b06f;
        color-scheme: dark;
      }
      * { box-sizing: border-box; }
      body { margin: 0; background: var(--bg); color: var(--ink); font: 400 15px/1.55 var(--ui); -webkit-font-smoothing: antialiased; }
      button, input { font: inherit; color: inherit; }
      h1, h2, h3, th { font-weight: 500; }
      :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
      [hidden] { display: none !important; }
      .page { max-width: 1080px; margin: 0 auto; padding: 0 24px 80px; }
      .top { display: flex; align-items: center; gap: 10px; padding: 20px 0; font-weight: 500; }
      .logo { width: 26px; height: 26px; }
      .logo-shadow { stroke: var(--accent); }
      .theme { margin-left: auto; }
      .button { min-height: 36px; padding: 0 12px; border: 1px solid var(--line); border-radius: 6px; background: none; font-size: 14px; cursor: pointer; }
      .button:hover { border-color: var(--soft); }
      .button[aria-pressed="true"] { background: var(--ink); border-color: var(--ink); color: var(--bg); }
      h1 { margin: 32px 0 20px; font-size: 32px; line-height: 1.2; letter-spacing: -.02em; }
      h2 { margin: 48px 0 12px; font-size: 20px; }
      h3 { margin: 24px 0 8px; font-size: 14px; }
      .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 16px 24px; margin: 0; padding: 16px 0; border-block: 1px solid var(--line); }
      dt { color: var(--soft); font-size: 13px; }
      dd { margin: 0; overflow-wrap: anywhere; }
      .scroll { overflow-x: auto; }
      table { width: 100%; border-collapse: collapse; font-size: 14px; font-variant-numeric: tabular-nums; }
      th, td { padding: 8px 16px 8px 0; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top; overflow-wrap: anywhere; }
      thead th { color: var(--soft); font-size: 13px; }
      .counts th:not(:first-child), .counts td:not(:first-child) { text-align: right; }
      .values td, .values tbody th { font-family: var(--mono); font-size: 13px; }
      .values tbody th { width: 30%; min-width: 150px; font-weight: 400; color: var(--soft); }
      .tools { display: flex; flex-wrap: wrap; gap: 8px; margin: 40px 0 0; }
      .tools input { flex: 1 1 220px; min-height: 36px; padding: 0 12px; border: 1px solid var(--line); border-radius: 6px; background: none; font-size: 14px; }
      .requests { border-top: 1px solid var(--line); }
      details.request { border-bottom: 1px solid var(--line); }
      .request > summary { display: grid; grid-template-columns: 74px minmax(0, 1fr) auto; gap: 4px 16px; align-items: baseline; padding: 12px 8px; cursor: pointer; list-style: none; }
      .request > summary::-webkit-details-marker { display: none; }
      .request > summary:hover, .request[open] > summary { background: var(--tint); }
      .name { overflow-wrap: anywhere; }
      .side { color: var(--soft); font-size: 13px; font-variant-numeric: tabular-nums; text-align: right; }
      .state { font-size: 13px; font-weight: 500; }
      .pass { color: var(--pass); } .fail { color: var(--fail); } .skip { color: var(--skip); }
      .detail { padding: 4px 8px 32px; }
      .address, pre { font-family: var(--mono); font-size: 13px; }
      .address { margin: 12px 0 0; overflow-wrap: anywhere; }
      .problem { margin: 12px 0 0; color: var(--fail); white-space: pre-wrap; overflow-wrap: anywhere; }
      pre { max-height: 480px; margin: 0; padding: 14px; overflow: auto; background: var(--tint); border-radius: 6px; white-space: pre-wrap; overflow-wrap: anywhere; }
      iframe { display: block; width: 100%; height: 400px; margin-bottom: 8px; border: 1px solid var(--line); border-radius: 6px; background: #ffffff; }
      .empty { padding: 24px 8px; color: var(--soft); }
      @media (max-width: 600px) {
        .page { padding: 0 16px 48px; }
        .request > summary { grid-template-columns: 74px minmax(0, 1fr); }
        .side { grid-column: 2; text-align: left; }
      }`;

const SCRIPT = `
      const getFilteredRequestResults = ${getFilteredRequestResults.toString()};
      const formatTotalRunDuration = ${formatTotalRunDuration.toString()};

      const root = document.documentElement;
      const byId = (id) => document.getElementById(id);

      // Every value goes in as text: nothing that a server answered is read as HTML
      const el = (tag, className, ...children) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        children.flat().forEach((child) => {
          if (child !== null && child !== undefined && child !== '') node.append(child instanceof Node ? child : String(child));
        });
        return node;
      };
      const textOf = (value) => (typeof value === 'string' ? value : value === undefined || value === null ? '' : JSON.stringify(value, null, 2));
      const plural = (count, word) => count + ' ' + word + (count === 1 ? '' : 's');
      const count = (value) => Number(value) || 0;

      const table = (className, headings, rows) => el('div', 'scroll', el('table', className,
        el('thead', '', el('tr', '', headings.map((heading) => el('th', '', heading)))),
        el('tbody', '', rows)
      ));

      const withAllTests = (iteration) => {
        const summary = iteration.summary || {};
        const total = (kind) => count(summary[kind + 'Tests']) + count(summary[kind + 'PreRequestTests']) + count(summary[kind + 'PostResponseTests']);
        return {
          index: iteration.iterationIndex,
          summary: { ...summary, totalTests: total('total'), passedTests: total('passed'), failedTests: total('failed') },
          results: (iteration.results || []).map((result) => ({
            ...result,
            request: result.request || {},
            response: result.response || {},
            assertionResults: result.assertionResults || [],
            testResults: [...(result.preRequestTestResults || []), ...(result.postResponseTestResults || []), ...(result.testResults || [])]
          }))
        };
      };

      const sizeOf = (iterations) => {
        const bytes = iterations.flatMap(({ results }) => results).reduce((sum, { response }) => sum + new Blob([textOf(response.data)]).size, 0);
        if (!bytes) return '-';
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
      };

      const averageTime = (iterations) => {
        const times = iterations.flatMap(({ results }) => results).map(({ response }) => count(response.responseTime)).filter(Boolean);
        return times.length ? Math.round(times.reduce((sum, time) => sum + time, 0) / times.length) + ' ms' : '-';
      };

      const countsTable = ({ summary }) => {
        const row = (name, ...cells) => el('tr', '', el('th', '', name), cells.map((cell) => el('td', '', String(cell))));
        return table('counts', ['', 'Total', 'Passed', 'Failed', 'Skipped', 'Error'], [
          row('Requests', count(summary.totalRequests), count(summary.passedRequests), count(summary.failedRequests), count(summary.skippedRequests), count(summary.errorRequests)),
          row('Assertions', count(summary.totalAssertions), count(summary.passedAssertions), count(summary.failedAssertions), '-', '-'),
          row('Tests', count(summary.totalTests), count(summary.passedTests), count(summary.failedTests), '-', '-')
        ]);
      };

      const headersTable = (headers) => {
        const names = Object.keys(headers || {});
        return names.length ? table('values', ['Name', 'Value'], names.map((name) => el('tr', '', el('th', '', name), el('td', '', textOf(headers[name]))))) : null;
      };

      const checksTable = (heading, checks, describe) => (checks.length
        ? table('checks', [heading, 'Status', 'Error'], checks.map((check) => el('tr', '',
            el('td', '', describe(check)),
            el('td', check.status === 'pass' ? 'pass' : check.status === 'skipped' ? 'skip' : 'fail', check.status),
            el('td', '', textOf(check.error))
          )))
        : null);

      const body = ({ data, isHtml }) => {
        if (!data) return null;
        const source = el('pre', '', textOf(data));
        if (!isHtml) return source;
        const frame = el('iframe');
        frame.setAttribute('sandbox', '');
        frame.title = 'Preview of the HTML body';
        frame.srcdoc = textOf(data);
        return [frame, source];
      };

      const section = (title, content) => (content ? [el('h3', '', title), content].flat() : []);

      const skipText = (result) => (result.skipReason === 'bail' ? 'Request skipped due to bail' : 'Request skipped');

      const details = (result) => el('div', 'detail',
        el('p', 'address', [result.request.method, result.request.url].filter(Boolean).join(' ')),
        result.error ? el('p', 'problem', textOf(result.error)) : null,
        section('Assertions', checksTable('Expression', result.assertionResults, (check) => [check.lhsExpr, check.operator, check.rhsOperand].filter((part) => part !== undefined && part !== null).join(' '))),
        section('Tests', checksTable('Description', result.testResults, (check) => check.description)),
        section('Response body', body(result.response)),
        section('Response headers', headersTable(result.response.headers)),
        section('Request body', body(result.request)),
        section('Request headers', headersTable(result.request.headers))
      );

      const requestRow = (result, state) => {
        const checks = [...result.testResults, ...result.assertionResults];
        const passed = checks.filter(({ status }) => status === 'pass').length;
        const skipped = state === 'skip';
        const side = skipped ? [skipText(result)] : [
          checks.length ? passed + '/' + checks.length + ' checks' : '',
          [result.response.status, result.response.statusText].filter(Boolean).join(' '),
          count(result.response.responseTime) + ' ms'
        ];
        const row = el('details', 'request',
          el('summary', '',
            el('span', 'state ' + state, skipped ? 'Skipped' : state === 'fail' ? 'Failed' : 'Passed'),
            el('span', 'name', result.path || result.name),
            el('span', 'side', side.filter(Boolean).join(' · '))
          )
        );
        // A run can hold thousands of answers: each one is drawn when it is opened
        row.addEventListener('toggle', () => {
          if (row.open && row.children.length === 1) row.append(details(result));
        });
        return row;
      };

      const decodeBase64 = (base64) => new TextDecoder().decode(Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)));

      const show = (report) => {
        const iterations = (report.results || []).map(withAllTests);
        const rows = [];
        iterations.forEach((iteration) => {
          const failed = new Set(getFilteredRequestResults(iteration.results, true).map(({ index }) => index));
          iteration.rows = iteration.results.map((result, index) => {
            const state = result.status === 'skipped' || result.response.status === 'skipped' ? 'skip' : failed.has(index) ? 'fail' : 'pass';
            const row = { state, node: requestRow(result, state), text: [result.path, result.request.method, result.request.url].join(' ').toLowerCase() };
            rows.push(row);
            return row;
          });
        });

        const amount = (state) => rows.filter((row) => row.state === state).length;
        const failures = amount('fail');
        byId('verdict').textContent = !rows.length ? 'No requests were run'
          : failures ? failures + ' of ' + plural(rows.length, 'request') + ' failed'
            : amount('pass') ? plural(amount('pass'), 'request') + ' passed' : 'Every request was skipped';
        document.title = byId('verdict').textContent + ' · Routejay';

        const finished = report.runCompletionTime ? new Date(report.runCompletionTime).toLocaleString() : '-';
        byId('facts').append(...[
          ['Finished', finished],
          ['Environment', report.environment || '-'],
          ['Duration', formatTotalRunDuration(report.runStartTime, report.runCompletionTime)],
          ['Average response', averageTime(iterations)],
          ['Data received', sizeOf(iterations)],
          ['Routejay', report.version || '-']
        ].map(([name, value]) => el('div', '', el('dt', '', name), el('dd', '', value))));

        iterations.forEach((iteration) => {
          const list = el('div', 'requests', iteration.rows.map(({ node }) => node));
          iteration.empty = el('p', 'empty', 'No request matches this filter.');
          byId('summary').append(...(iterations.length > 1 ? [el('h2', '', 'Iteration ' + (count(iteration.index) + 1))] : []), countsTable(iteration));
          byId('results').append(el('h2', '', iterations.length > 1 ? 'Requests of iteration ' + (count(iteration.index) + 1) : 'Requests'), list, iteration.empty);
        });

        let wanted = 'all';
        const filter = () => {
          const text = byId('search').value.trim().toLowerCase();
          iterations.forEach((iteration) => {
            iteration.rows.forEach((row) => {
              row.node.hidden = (wanted !== 'all' && row.state !== wanted) || !row.text.includes(text);
            });
            iteration.empty.hidden = iteration.rows.some(({ node }) => !node.hidden);
          });
          document.querySelectorAll('[data-show]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.show === wanted)));
        };
        document.querySelectorAll('[data-show]').forEach((button) => {
          const total = button.dataset.show === 'all' ? rows.length : amount(button.dataset.show);
          button.append(' ' + total);
          button.addEventListener('click', () => {
            wanted = button.dataset.show;
            filter();
          });
        });
        byId('search').addEventListener('input', filter);
        filter();
      };

      const setTheme = (theme) => {
        root.dataset.theme = theme;
        byId('theme').textContent = theme === 'dark' ? 'Light' : 'Dark';
      };
      const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
      setTheme(systemTheme.matches ? 'dark' : 'light');
      systemTheme.addEventListener('change', ({ matches }) => setTheme(matches ? 'dark' : 'light'));
      byId('theme').addEventListener('click', () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark'));
`;

export const htmlTemplateString = (resutsJsonString: string) => `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="Content-Security-Policy" content="${POLICY}" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Routejay run report</title>
    <style>${STYLES}
    </style>
  </head>
  <body>
    <div class="page">
      <header class="top">${LOGO}Routejay<button class="button theme" id="theme" type="button" aria-label="Change between light and dark">Dark</button></header>
      <main>
        <h1 id="verdict">Routejay run report</h1>
        <dl class="facts" id="facts"></dl>
        <div id="summary"></div>
        <div class="tools">
          <button class="button" type="button" data-show="all">All</button>
          <button class="button" type="button" data-show="fail">Failed</button>
          <button class="button" type="button" data-show="pass">Passed</button>
          <button class="button" type="button" data-show="skip">Skipped</button>
          <input id="search" type="search" placeholder="Filter by name or URL" aria-label="Filter requests by name or URL" />
        </div>
        <div id="results"></div>
      </main>
    </div>
    <script>${SCRIPT}
      show(JSON.parse(decodeBase64('${resutsJsonString}')));
    </script>
  </body>
</html>
`;

export default htmlTemplateString;
