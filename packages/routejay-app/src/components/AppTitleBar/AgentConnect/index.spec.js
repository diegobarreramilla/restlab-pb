import '@testing-library/jest-dom';
import React from 'react';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import themes from 'themes/index';
import AgentConnect from './index';

const mockDispatch = jest.fn();
jest.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: (selector) => selector({ workspaces: { activeWorkspaceUid: 'w', workspaces: [{ uid: 'w', scratchCollectionUid: 'scratch' }] } })
}));
jest.mock('src/selectors/tab', () => ({ selectActiveTab: () => null }));
jest.mock('components/Dropdown', () => ({ icon, children }) => <div>{icon}{children}</div>);
jest.mock('react-hot-toast', () => Object.assign(jest.fn(), { error: jest.fn(), success: jest.fn() }));
jest.mock('providers/Theme', () => ({ useTheme: () => ({ theme: { primary: { solid: '#000' } } }) }));
jest.mock('utils/common/ipc', () => ({ callIpc: jest.fn() }));

const { callIpc } = jest.requireMock('utils/common/ipc');

const TOKEN = 'token-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa9876';
const OFF = { enabled: false, port: 47811, running: false, url: 'http://127.0.0.1:47811/mcp', token: null, error: null, agent: null };
const WAITING = { ...OFF, enabled: true, running: true, token: TOKEN, agentActiveMinutes: 15 };
const CONNECTED = { ...WAITING, agent: { name: 'claude-code', lastCallAt: new Date(2026, 11, 21, 14, 32).getTime() } };

let pushStatus = null;

const renderTrigger = () => render(
  <ThemeProvider theme={themes.light}>
    <AgentConnect />
  </ThemeProvider>
);

describe('AgentConnect', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    pushStatus = null;
    window.ipcRenderer = {
      on: jest.fn((channel, handler) => {
        if (channel === 'main:agent-server:status') pushStatus = handler;
        return jest.fn();
      })
    };
  });
  afterEach(() => {
    delete window.ipcRenderer;
  });

  it('stays a quiet «MCP» while off, and says there is nothing to download', async () => {
    callIpc.mockResolvedValue(OFF);
    renderTrigger();
    const trigger = await screen.findByTestId('agent-connect');
    expect(trigger).toHaveAttribute('data-state', 'off');
    expect(trigger).toHaveTextContent(/^MCP$/);
    expect(screen.getByTestId('agent-connect-state')).toHaveTextContent('Off: no program can call Routejay.');
    expect(screen.getByTestId('agent-connect-panel')).toHaveTextContent('There is nothing to download');
    expect(screen.queryByTestId('agent-connect-command')).not.toBeInTheDocument();
  });

  it('turns the server on from the panel and shows how to add it, with the token masked', async () => {
    callIpc.mockImplementation(async (channel) => (channel === 'renderer:agent-server:status' ? OFF : WAITING));
    renderTrigger();
    fireEvent.click(within(await screen.findByTestId('agent-connect-enabled')).getByRole('checkbox'));
    await waitFor(() => expect(screen.getByTestId('agent-connect')).toHaveAttribute('data-state', 'waiting'));
    expect(callIpc).toHaveBeenCalledWith('renderer:agent-server:set-enabled', { enabled: true });
    expect(screen.getByTestId('agent-connect-detail')).toHaveTextContent('waiting');
    expect(screen.getByTestId('agent-connect')).toHaveAttribute('aria-label', 'MCP: waiting');
    expect(screen.getByTestId('agent-connect-state')).toHaveTextContent('No agent has called in the last 15 minutes.');
    expect(screen.getByTestId('agent-connect-command')).toHaveTextContent('claude mcp add --transport http routejay http://127.0.0.1:47811/mcp');
    expect(screen.getByTestId('agent-connect-command')).toHaveTextContent('Bearer ••••••••9876');
    expect(screen.getByTestId('agent-connect-panel')).not.toHaveTextContent(TOKEN);

    fireEvent.click(screen.getByRole('radio', { name: 'Codex' }));
    expect(screen.getByTestId('agent-connect-command')).toHaveTextContent('[mcp_servers.routejay]');
    fireEvent.click(screen.getByRole('radio', { name: 'Others' }));
    expect(screen.getByTestId('agent-connect-command')).toHaveTextContent('"mcpServers"');
  });

  it('copies the whole token', async () => {
    const writeText = jest.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    callIpc.mockResolvedValue(WAITING);
    renderTrigger();
    fireEvent.click(await screen.findByTestId('agent-connect-command-copy'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining(`Bearer ${TOKEN}`)));
  });

  it('names the agent once it calls, and goes back to waiting when the main process says it left', async () => {
    callIpc.mockResolvedValue(WAITING);
    renderTrigger();
    await screen.findByTestId('agent-connect');
    act(() => pushStatus(CONNECTED));
    expect(screen.getByTestId('agent-connect')).toHaveAttribute('data-state', 'connected');
    expect(screen.getByTestId('agent-connect-detail')).toHaveTextContent('Claude Code');
    expect(screen.getByTestId('agent-connect-state')).toHaveTextContent(/Connected: Claude Code, as the agent names itself\. Last call at .*32/);

    act(() => pushStatus(WAITING));
    expect(screen.getByTestId('agent-connect')).toHaveAttribute('data-state', 'waiting');
  });

  it('keeps a change told before the first read answers', async () => {
    let answer;
    callIpc.mockImplementation(() => new Promise((resolve) => {
      answer = resolve;
    }));
    renderTrigger();
    act(() => pushStatus(CONNECTED));
    await act(async () => answer(OFF));
    expect(screen.getByTestId('agent-connect')).toHaveAttribute('data-state', 'connected');
  });

  it('says why the server is not running', async () => {
    callIpc.mockResolvedValue({ ...WAITING, running: false, error: 'port-in-use' });
    renderTrigger();
    expect(await screen.findByTestId('agent-connect')).toHaveAttribute('data-state', 'error');
    expect(screen.getByTestId('agent-connect-state')).toHaveTextContent('47811');
  });

  it('opens Preferences › Agent for the port and the token', async () => {
    callIpc.mockResolvedValue(WAITING);
    renderTrigger();
    fireEvent.click(await screen.findByTestId('agent-connect-preferences'));
    expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({ payload: { tab: 'agent' } }));
    expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ type: 'preferences', uid: 'scratch-preferences' }) }));
  });
});
