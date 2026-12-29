import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import themes from 'themes/index';
import AgentServer from './index';

jest.mock('react-hot-toast', () => Object.assign(jest.fn(), { error: jest.fn(), success: jest.fn() }));
jest.mock('providers/Theme', () => ({ useTheme: () => ({ theme: { primary: { solid: '#000' } } }) }));
jest.mock('utils/common/ipc', () => ({ callIpc: jest.fn() }));

const { callIpc } = jest.requireMock('utils/common/ipc');
const toast = jest.requireMock('react-hot-toast');

const TOKEN_1 = 'first-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaa1111';
const TOKEN_2 = 'second-token-bbbbbbbbbbbbbbbbbbbbbbbbbbb2222';
const OFF = { enabled: false, port: 47811, running: false, url: 'http://127.0.0.1:47811/mcp', token: TOKEN_1, error: null };
const ON = { ...OFF, enabled: true, running: true };

const renderPane = () => render(
  <ThemeProvider theme={themes.light}>
    <AgentServer />
  </ThemeProvider>
);

describe('AgentServer preferences', () => {
  beforeEach(() => jest.clearAllMocks());

  it('is off by default and shows no connection details until turned on', async () => {
    callIpc.mockImplementation(async (channel) => (channel === 'renderer:agent-server:status' ? OFF : ON));
    renderPane();
    await waitFor(() => expect(screen.getByTestId('agent-server')).toBeInTheDocument());
    expect(screen.queryByTestId('agent-server-connection')).not.toBeInTheDocument();

    fireEvent.click(within(screen.getByTestId('agent-server-enabled')).getByRole('checkbox'));
    await waitFor(() => expect(screen.getByTestId('agent-server-connection')).toBeInTheDocument());
    expect(callIpc).toHaveBeenCalledWith('renderer:agent-server:set-enabled', { enabled: true });
    expect(screen.getByText('Listening on http://127.0.0.1:47811/mcp')).toBeInTheDocument();
    expect(screen.getByTestId('agent-server-claude-code')).toHaveTextContent('--header "Authorization: Bearer ••••••••1111"');
    expect(screen.getByTestId('agent-server')).not.toHaveTextContent(TOKEN_1);
  });

  it('gives the mcp.json entry too, and names the agent that is connected', async () => {
    callIpc.mockResolvedValue({ ...ON, agent: { name: 'codex-mcp-client', lastCallAt: Date.now() } });
    renderPane();
    expect(await screen.findByTestId('agent-server-mcp-json')).toHaveTextContent('"Authorization": "Bearer ••••••••1111"');
    expect(screen.getByTestId('agent-server-agent')).toHaveTextContent('Connected: Codex');
  });

  it('says when the port is taken', async () => {
    callIpc.mockResolvedValue({ ...ON, running: false, error: 'port-in-use' });
    renderPane();
    await waitFor(() => expect(screen.getByTestId('agent-server-error')).toHaveTextContent('Port 47811 is taken'));
  });

  it('saves a new port on blur and puts the old one back when it is refused', async () => {
    callIpc.mockImplementation(async (channel, params) => {
      if (channel === 'renderer:agent-server:set-port') {
        if (params.port === 80) throw new Error('invalid-port');
        return { ...ON, port: params.port, url: `http://127.0.0.1:${params.port}/mcp` };
      }
      return ON;
    });
    renderPane();
    const port = await screen.findByTestId('agent-server-port');
    fireEvent.change(port, { target: { value: '50001' } });
    fireEvent.blur(port);
    await waitFor(() => expect(screen.getByText('Listening on http://127.0.0.1:50001/mcp')).toBeInTheDocument());

    fireEvent.change(port, { target: { value: '80' } });
    fireEvent.blur(port);
    await waitFor(() => expect(port).toHaveValue(50001));
    expect(toast.error).toHaveBeenCalledWith('Choose a port between 1024 and 65535');
  });

  it('replaces the token in the commands when a new one is made', async () => {
    callIpc.mockImplementation(async (channel) => (channel === 'renderer:agent-server:regenerate-token' ? { ...ON, token: TOKEN_2 } : ON));
    renderPane();
    fireEvent.click(await screen.findByTestId('agent-server-regenerate'));
    await waitFor(() => expect(screen.getByTestId('agent-server-codex')).toHaveTextContent('Bearer ••••••••2222'));
  });

  it('copies the command with the whole token', async () => {
    const writeText = jest.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    callIpc.mockResolvedValue(ON);
    renderPane();
    fireEvent.click(await screen.findByTestId('agent-server-claude-code-copy'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`claude mcp add --transport http routejay http://127.0.0.1:47811/mcp --header "Authorization: Bearer ${TOKEN_1}"`));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });

  it('sends one change at a time', async () => {
    let finish;
    callIpc.mockImplementation((channel) => (channel === 'renderer:agent-server:status'
      ? Promise.resolve(OFF)
      : new Promise((resolve) => {
        finish = () => resolve(ON);
      })));
    renderPane();
    const checkbox = within(await screen.findByTestId('agent-server-enabled')).getByRole('checkbox');
    fireEvent.click(checkbox);
    fireEvent.click(checkbox);
    expect(callIpc.mock.calls.filter(([channel]) => channel === 'renderer:agent-server:set-enabled')).toHaveLength(1);
    finish();
    await waitFor(() => expect(screen.getByTestId('agent-server-connection')).toBeInTheDocument());
  });

  it('says so when the settings cannot be read', async () => {
    callIpc.mockRejectedValue(new Error('no main'));
    renderPane();
    expect(await screen.findByText('Could not read the agent server settings')).toBeInTheDocument();
  });
});
