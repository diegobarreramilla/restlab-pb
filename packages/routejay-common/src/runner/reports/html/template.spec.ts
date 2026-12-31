import { generateHtmlReport } from './generate-report';
import htmlTemplateString, { formatTotalRunDuration, getFilteredRequestResults } from './template';
import vm from 'vm';

const readEmbeddedReport = (html: string) => {
  const match = html.match(/const rawResults = ([\s\S]*?);\s*\n\s*show\(rawResults\)/);
  if (!match) {
    throw new Error('The report did not embed its results as a JSON payload');
  }
  return JSON.parse(match[1]);
};

const formatTotalRunDurationInVm = (runStartTime?: string, runCompletionTime?: string) => {
  const ctx = vm.createContext({ runStartTime, runCompletionTime });
  vm.runInContext(`var fn = ${formatTotalRunDuration.toString()}`, ctx);
  return vm.runInContext('fn(runStartTime, runCompletionTime)', ctx);
};

describe('getFilteredRequestResults', () => {
  it('preserves original request indexes when filtering failed results', () => {
    const results = [
      {
        path: '01-passing',
        status: 'pass',
        testResults: [{ description: 'status is 200', status: 'pass' }],
        assertionResults: []
      },
      {
        path: '02-failing',
        status: 'pass',
        testResults: [{ description: 'forced failure', status: 'fail' }],
        assertionResults: []
      }
    ];
    const ctx = vm.createContext({ results });
    vm.runInContext(`var fn = ${getFilteredRequestResults.toString()}`, ctx);

    const result = vm.runInContext('fn(results, true)', ctx);

    expect(result).toEqual([
      {
        value: results[1],
        index: 1
      }
    ]);
  });
});

describe('formatTotalRunDuration', () => {
  it('shows the time from the run\'s start to its completion', () => {
    expect(formatTotalRunDurationInVm('2026-03-17T09:41:27.385Z', '2026-03-17T09:43:05.619Z')).toBe('98.234s');
  });

  it('shows a dash when the run has no start time', () => {
    expect(formatTotalRunDurationInVm('', '2026-03-17T09:43:05.619Z')).toBe('-');
  });

  it('shows a dash when the run has no completion time', () => {
    expect(formatTotalRunDurationInVm('2026-03-17T09:41:27.385Z', undefined)).toBe('-');
  });

  it('shows a dash when the run completes before it starts', () => {
    expect(formatTotalRunDurationInVm('2026-03-17T09:43:05.619Z', '2026-03-17T09:41:27.385Z')).toBe('-');
  });

  it('shows a dash when a time is not a valid date', () => {
    expect(formatTotalRunDurationInVm('not-a-date', '2026-03-17T09:43:05.619Z')).toBe('-');
  });
});

describe('htmlTemplateString', () => {
  const template = htmlTemplateString('');

  it('asks for nothing outside the file', () => {
    expect(template).toContain('default-src \'none\'');
    expect(template).not.toMatch(/https?:\/\/|<link|\bsrc=/);
  });

  it('is Routejay\'s own page', () => {
    expect(template).toContain('<title>Routejay run report</title>');
    expect(template).not.toMatch(/bruno/i);
  });

  it('never reads an answer as HTML outside a frame without scripts', () => {
    expect(template).toContain('frame.setAttribute(\'sandbox\', \'\')');
    expect(template).not.toMatch(/innerHTML|insertAdjacentHTML|document\.write/);
  });

  it('names bail as the reason of a skipped request', () => {
    expect(template).toContain('result.skipReason === \'bail\' ? \'Request skipped due to bail\'');
  });
});

describe('generateHtmlReport', () => {
  it('keeps what a server answered out of the page\'s own HTML', () => {
    const attack = '</script><script>alert(1)</script>';
    const html = generateHtmlReport({
      runnerResults: [{
        iterationIndex: 0,
        results: [{ path: attack, request: { url: attack }, response: { data: attack, headers: { 'content-type': 'text/html' } } }],
        summary: {}
      }] as any
    });

    expect(html).not.toContain('<script>alert(1)');
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(readEmbeddedReport(html).results[0].results[0].response).toMatchObject({ data: attack, isHtml: true });
  });

  it('keeps the skip reason, method and url of bail-skipped requests', () => {
    const bailSkippedResult = {
      path: 'Create User.yml',
      status: 'skipped',
      skipped: true,
      skipReason: 'bail',
      request: { method: 'POST', url: 'https://api.example.com/users' },
      response: { status: 'skipped', responseTime: 0 },
      runDuration: 0
    };

    const html = generateHtmlReport({
      runnerResults: [{ iterationIndex: 0, results: [bailSkippedResult], summary: { totalRequests: 1 } }] as any
    });
    const [iteration] = readEmbeddedReport(html).results;

    expect(iteration.results[0]).toMatchObject({
      status: 'skipped',
      skipReason: 'bail',
      request: { method: 'POST', url: 'https://api.example.com/users' },
      response: { status: 'skipped' }
    });
  });

  it('embeds the run\'s start and completion times', () => {
    const html = generateHtmlReport({
      runnerResults: [],
      runStartTime: '2026-03-17T09:41:27.385Z',
      runCompletionTime: '2026-03-17T09:43:05.619Z'
    });

    expect(readEmbeddedReport(html)).toMatchObject({
      runStartTime: '2026-03-17T09:41:27.385Z',
      runCompletionTime: '2026-03-17T09:43:05.619Z'
    });
  });
});
