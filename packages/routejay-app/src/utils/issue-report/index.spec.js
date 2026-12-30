import toast from 'react-hot-toast';
import { ISSUES_URL } from 'utils/branding';
import { buildNewIssueUrl, isIssueUrlTooLong, openIssueReport } from './index';

jest.mock('utils/common/ipc', () => ({ callIpc: jest.fn() }));
const { callIpc } = jest.requireMock('utils/common/ipc');

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() }
}));

const readParams = (url) => new URL(url).searchParams;

describe('issue report', () => {
  let writeText;

  beforeEach(() => {
    jest.clearAllMocks();
    callIpc.mockImplementation((channel, report) => Promise.resolve(report));
    window.open = jest.fn();
    writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  });

  it('builds a new-issue link on Routejay\'s tracker with the title, body and labels', () => {
    const url = buildNewIssueUrl({ title: 'Bug: boom', body: 'Stack & trace', labels: 'bug' });

    expect(url.startsWith(`${ISSUES_URL}/new?`)).toBe(true);
    expect(readParams(url).get('title')).toBe('Bug: boom');
    expect(readParams(url).get('body')).toBe('Stack & trace');
    expect(readParams(url).get('labels')).toBe('bug');
  });

  it('leaves out the body and labels when there are none', () => {
    const params = readParams(buildNewIssueUrl({ title: 'Bug' }));

    expect(params.has('body')).toBe(false);
    expect(params.has('labels')).toBe(false);
  });

  it('opens a report that fits in the URL directly, without touching the clipboard', async () => {
    await openIssueReport({ title: 'Bug', body: 'short' });

    expect(readParams(window.open.mock.calls[0][0]).get('body')).toBe('short');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies a report too long for the URL and opens the issue with the title only', async () => {
    const body = 'x'.repeat(9000);
    expect(isIssueUrlTooLong({ title: 'Bug', body })).toBe(true);

    await openIssueReport({ title: 'Bug', body, labels: 'bug' });

    expect(writeText).toHaveBeenCalledWith(body);
    expect(toast.success).toHaveBeenCalledWith('Issue details copied — paste them into the issue body', { duration: 5000 });
    const params = readParams(window.open.mock.calls[0][0]);
    expect(params.get('title')).toBe('Bug');
    expect(params.get('labels')).toBe('bug');
    expect(params.has('body')).toBe(false);
  });

  it('still opens the issue when the clipboard refuses the long report', async () => {
    writeText.mockRejectedValue(new Error('denied'));

    await openIssueReport({ title: 'Bug', body: 'x'.repeat(9000) });

    expect(toast.error).toHaveBeenCalledWith('Failed to copy to clipboard', { duration: 3000 });
    expect(window.open).toHaveBeenCalledTimes(1);
  });

  it('sends the report through the main process\'s redaction before opening it', async () => {
    callIpc.mockResolvedValue({ title: 'Bug', body: 'token=<redacted>' });
    await openIssueReport({ title: 'Bug', body: 'token=abc123secret' });

    expect(callIpc).toHaveBeenCalledWith('renderer:redact-report-text', { title: 'Bug', body: 'token=abc123secret' });
    expect(readParams(window.open.mock.calls[0][0]).get('body')).toBe('token=<redacted>');
  });

  it('opens nothing when the redaction is not available', async () => {
    callIpc.mockRejectedValue(new Error('no ipc'));
    await openIssueReport({ title: 'Bug', body: 'token=abc123secret' });

    expect(window.open).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
  });
});
